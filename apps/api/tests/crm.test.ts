import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Hono } from 'hono'
import { sign } from 'hono/jwt'
import { eq } from 'drizzle-orm'

test('CRM protege os dados e registra o fluxo de atendimento', async () => {
  assert.match(process.env.PGDATABASE || '', /^aig_crm_test_[a-z0-9_]+$/, 'Use um banco de teste dedicado')
  assert.ok(!process.env.DATABASE_URL, 'Não use DATABASE_URL para este teste')
  const { db, pool, leads, properties, users, brokers } = await import('../src/db.js')
  const { crm } = await import('../src/crm.js')
  const { requireAuth } = await import('../src/auth.js')
  const app = new Hono()
  app.use('/crm/*', requireAuth)
  app.route('/crm', crm)
  const [admin] = await db.insert(users).values({ name: 'Admin teste', email: 'admin@example.test', passwordHash: 'unused', mustChangePassword: false }).returning()
  const makeToken = (userId: number) => sign({ sub: userId, ver: 0, exp: Math.floor(Date.now() / 1000) + 600 }, 'dev-secret-change-me')
  const token = await makeToken(admin.id)
  const request = (path: string, method = 'GET', body?: object, authenticated: string | false = token) => app.request(path, {
    method, headers: { ...(authenticated ? { cookie: `aig_session=${authenticated}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  try {
    assert.equal((await request('/crm/clients', 'GET', undefined, false)).status, 401)
    const [lead] = await db.insert(leads).values({ type: 'interesse', name: 'Cliente teste', email: 'cliente@example.test', createdAt: new Date().toISOString() }).returning()
    const first = await request(`/crm/clients/from-lead/${lead.id}`, 'POST')
    assert.equal(first.status, 201)
    const client = await first.json() as { id: number }
    const repeat = await request(`/crm/clients/from-lead/${lead.id}`, 'POST')
    assert.equal(repeat.status, 200)
    assert.equal((await repeat.json() as { id: number }).id, client.id)
    assert.equal((await request('/crm/clients/from-lead/999999', 'POST')).status, 404)
    assert.equal((await request(`/crm/clients/${client.id}`, 'PUT', { name: 'Cliente editado', email: 'cliente@example.test', phone: '' })).status, 200)
    assert.equal((await request('/crm/clients/999999', 'PUT', { name: 'Inexistente', email: '', phone: '' })).status, 404)

    const brokerResponse = await request('/crm/brokers', 'POST', { name: 'Corretor teste', email: '', phone: '', creci: '123' })
    assert.equal(brokerResponse.status, 201)
    const broker = await brokerResponse.json() as { id: number }
    assert.equal((await request(`/crm/brokers/${broker.id}`, 'PUT', { name: 'Corretor editado', email: '', phone: '', creci: '123' })).status, 200)
    assert.equal((await request(`/crm/clients/${client.id}`, 'PUT', { name: 'Cliente editado', email: 'cliente@example.test', phone: '', brokerId: broker.id })).status, 200)
    assert.equal((await request('/crm/clients', 'POST', { name: 'Duplicado', email: 'CLIENTE@example.test', phone: '' })).status, 409)
    assert.equal((await request(`/crm/brokers/${broker.id}/account`, 'POST', { email: 'broker@example.test', password: 'password-for-testing' })).status, 201)
    const brokerUser = await db.select().from(brokers).where(eq(brokers.id, broker.id))
    const brokerToken = await makeToken(brokerUser[0].userId!)
    assert.equal((await request('/crm/clients', 'GET', undefined, brokerToken)).status, 403)
    await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, brokerUser[0].userId!))
    const otherBroker = await request('/crm/brokers', 'POST', { name: 'Outro corretor', email: '', phone: '', creci: '' }).then((r) => r.json()) as { id: number }
    const otherClient = await request('/crm/clients', 'POST', { name: 'Outro cliente', email: '', phone: '222', brokerId: otherBroker.id }).then((r) => r.json()) as { id: number }
    assert.equal((await request('/crm/clients', 'POST', { name: 'Telefone duplicado', email: '', phone: '(222)' })).status, 409)
    const unassigned = await request('/crm/clients', 'POST', { name: 'Sem corretor', email: '', phone: '333' }).then((r) => r.json()) as { id: number }
    const visible = await request('/crm/clients', 'GET', undefined, brokerToken).then((r) => r.json()) as { id: number }[]
    assert.deepEqual(visible.map((v) => v.id), [client.id])
    assert.equal((await request(`/crm/clients/${otherClient.id}`, 'PUT', { name: 'Acesso indevido', email: '', phone: '', brokerId: broker.id }, brokerToken)).status, 404)
    assert.equal((await request(`/crm/clients/${unassigned.id}`, 'PUT', { name: 'Acesso indevido', email: '', phone: '', brokerId: broker.id }, brokerToken)).status, 404)
    assert.equal((await request(`/crm/clients/${client.id}`, 'PUT', { name: 'Transferência indevida', email: '', phone: '', brokerId: otherBroker.id }, brokerToken)).status, 403)
    assert.equal((await request('/crm/owners', 'GET', undefined, brokerToken)).status, 403)
    assert.equal((await request('/crm/brokers', 'POST', { name: 'Inválido', email: '', phone: '', creci: '' }, brokerToken)).status, 403)
    const relation = { clientId: client.id, brokerId: broker.id }
    assert.equal((await request('/crm/interactions', 'POST', { ...relation, description: 'Primeiro contato' })).status, 201)
    assert.equal((await request('/crm/interactions').then((r) => r.json()) as { description: string }[])[0].description, 'Primeiro contato')
    assert.equal((await request('/crm/interactions', 'POST', { ...relation, clientId: 999999, description: 'Inválido' })).status, 400)
    assert.equal((await request('/crm/tasks', 'POST', { ...relation, title: 'Retornar', dueDate: '2026-02-30', done: false })).status, 400)
    const task = await request('/crm/tasks', 'POST', { ...relation, title: 'Retornar', dueDate: '2026-12-01', done: false })
    assert.equal(task.status, 201)
    const taskId = (await task.json() as { id: number }).id
    assert.equal((await request(`/crm/tasks/${taskId}`, 'PUT', { ...relation, title: 'Retornar', dueDate: '2026-12-01', done: true })).status, 200)
    assert.equal((await request('/crm/tasks').then((r) => r.json()) as { done: boolean }[])[0].done, true)

    const stamp = new Date().toISOString()
    const [property] = await db.insert(properties).values({ ref: 'TESTE-1', slug: 'teste', title: 'Imóvel teste', createdAt: stamp, updatedAt: stamp }).returning()
    const deal = { ...relation, title: 'Venda', propertyRef: 'TESTE-1', status: 'aberta', notes: '' }
    assert.equal((await request('/crm/deals', 'POST', { ...deal, propertyRef: 'inexistente' })).status, 400)
    const createdDeal = await request('/crm/deals', 'POST', deal)
    assert.equal(createdDeal.status, 201)
    const dealId = (await createdDeal.json() as { id: number }).id
    const otherDeal = await request('/crm/deals', 'POST', { ...deal, clientId: otherClient.id, brokerId: otherBroker.id }).then((r) => r.json()) as { id: number }
    assert.equal((await request(`/crm/deals/${otherDeal.id}`, 'PUT', deal, brokerToken)).status, 404)
    assert.deepEqual((await request('/crm/deals', 'GET', undefined, brokerToken).then((r) => r.json()) as { id: number }[]).map((d) => d.id), [dealId])
    assert.equal((await request(`/crm/deals/${dealId}`, 'PUT', { ...deal, status: 'ganha' })).status, 200)
    const list = await request('/crm/deals').then((r) => r.json()) as { id: number; propertyRef: string; status: string }[]
    assert.equal(list.find((d) => d.id === dealId)?.propertyRef, 'TESTE-1')
    assert.equal(list.find((d) => d.id === dealId)?.status, 'ganha')
    assert.equal((await request('/crm/deals', 'POST', { ...deal, clientId: otherClient.id }, brokerToken)).status, 400)
    assert.equal((await request(`/crm/deals/${dealId}`, 'PUT', { ...deal, brokerId: otherBroker.id }, brokerToken)).status, 400)
    assert.equal((await request('/crm/reports', 'GET', undefined, brokerToken).then((r) => r.json()) as { leads: number | null }).leads, null)
    assert.equal((await request(`/crm/clients/${client.id}`, 'PUT', { name: 'Cliente editado', email: 'cliente@example.test', phone: '', brokerId: otherBroker.id })).status, 200)
    assert.equal((await request('/crm/deals', 'GET', undefined, brokerToken).then((r) => r.json()) as { id: number }[]).length, 0)
    assert.equal((await request(`/crm/deals/${dealId}`, 'PUT', deal, brokerToken)).status, 400)
    assert.equal((await request(`/crm/brokers/${broker.id}/password`, 'PUT', { password: 'a-new-test-password' })).status, 200)
    assert.equal((await request('/crm/clients', 'GET', undefined, brokerToken)).status, 401)
    const resetToken = await sign({ sub: brokerUser[0].userId!, ver: 1, exp: Math.floor(Date.now() / 1000) + 600 }, 'dev-secret-change-me')
    assert.equal((await request('/crm/clients', 'GET', undefined, resetToken)).status, 403)
    await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, brokerUser[0].userId!))
    assert.equal((await request(`/crm/brokers/${broker.id}/account`, 'PATCH', { active: false })).status, 200)
    assert.equal((await request('/crm/clients', 'GET', undefined, resetToken)).status, 401)
    await db.delete(properties).where(eq(properties.id, property.id))
    assert.equal((await request('/crm/deals').then((r) => r.json()) as { propertyRef: string }[])[0].propertyRef, '')
  } finally {
    await pool.end()
  }
})
