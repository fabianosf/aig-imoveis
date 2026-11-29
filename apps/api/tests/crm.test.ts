import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Hono } from 'hono'
import { sign } from 'hono/jwt'
import { eq } from 'drizzle-orm'

test('CRM protege os dados e registra o fluxo de atendimento', async () => {
  assert.match(process.env.PGDATABASE || '', /^aig_crm_test_[a-z0-9_]+$/, 'Use um banco de teste dedicado')
  assert.ok(!process.env.DATABASE_URL, 'Não use DATABASE_URL para este teste')
  const { db, pool, leads, properties } = await import('../src/db.js')
  const { crm } = await import('../src/crm.js')
  const { requireAuth } = await import('../src/auth.js')
  const app = new Hono()
  app.use('/crm/*', requireAuth)
  app.route('/crm', crm)
  const token = await sign({ sub: 1, email: 'admin@example.test', name: 'Admin', exp: Math.floor(Date.now() / 1000) + 60 }, 'dev-secret-change-me')
  const request = (path: string, method = 'GET', body?: object, authenticated = true) => app.request(path, {
    method, headers: { ...(authenticated ? { cookie: `aig_session=${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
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
    assert.equal((await request(`/crm/deals/${dealId}`, 'PUT', { ...deal, status: 'ganha' })).status, 200)
    const list = await request('/crm/deals').then((r) => r.json()) as { propertyRef: string; status: string }[]
    assert.equal(list[0].propertyRef, 'TESTE-1')
    assert.equal(list[0].status, 'ganha')
    await db.delete(properties).where(eq(properties.id, property.id))
    assert.equal((await request('/crm/deals').then((r) => r.json()) as { propertyRef: string }[])[0].propertyRef, '')
  } finally {
    await pool.end()
  }
})
