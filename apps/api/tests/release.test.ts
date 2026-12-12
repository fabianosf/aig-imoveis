import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import bcrypt from 'bcryptjs'
import pg from 'pg'

test('atualiza banco legado e opera o CRM pela API completa', async () => {
  const database = process.env.PGDATABASE ?? ''
  assert.match(database, /^aig_crm_test_[a-z0-9_]+$/)
  assert.ok(!process.env.DATABASE_URL, 'Use PGDATABASE para um banco de teste dedicado')
  const previous = new pg.Client()
  await previous.connect()
  try {
    await previous.query(await readFile(new URL('../migrations/001-base.sql', import.meta.url), 'utf8'))
    await previous.query(`
      INSERT INTO properties(ref, slug, title, published, created_at, updated_at)
      VALUES ('LEGADO', 'casa-legada', 'Casa legada', true, now()::text, now()::text);
      INSERT INTO pages(slug, title, updated_at) VALUES ('home', 'Site público legado', now()::text);
    `)
  } finally {
    await previous.end()
  }

  const { db, pool, users, brokers } = await import('../src/db.js')
  const { app } = await import('../src/index.js')
  const { migrate } = await import('../src/migrations.js')
  const stamp = new Date().toISOString()
  const password = 'integration-temporary-password'
  try {
    await migrate(pool)
    const migrations = await pool.query('SELECT name FROM aig_migrations ORDER BY name')
    assert.equal(migrations.rowCount, 6)
    const passwordHash = await bcrypt.hash(password, 4)
    const [admin, agent] = await db.insert(users).values([
      { name: 'Admin', email: 'release-admin@example.test', passwordHash, mustChangePassword: false },
      { name: 'Corretora', email: 'release-broker@example.test', passwordHash, role: 'corretor', mustChangePassword: false },
    ]).returning()
    const [broker] = await db.insert(brokers).values({ name: 'Corretora', userId: agent.id }).returning()
    const login = async (email: string) => {
      const response = await app.request('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
      })
      assert.equal(response.status, 200, await response.clone().text())
      return response.headers.get('set-cookie')!.split(';')[0]
    }
    const adminCookie = await login(admin.email)
    const brokerCookie = await login(agent.email)
    const request = async (path: string, method = 'GET', body?: object, cookie = adminCookie, headers: Record<string, string> = {}) => {
      const init: RequestInit = { method, headers: { Cookie: cookie, ...headers } }
      if (body instanceof FormData) init.body = body
      else if (body) {
        init.headers = { ...init.headers, 'Content-Type': 'application/json' }
        init.body = JSON.stringify(body)
      }
      return app.request(`http://localhost${path}`, init)
    }
    const response = async <T>(path: string, status: number, method = 'GET', body?: object, cookie = adminCookie) => {
      const result = await request(path, method, body, cookie)
      assert.equal(result.status, status, `${method} ${path}: ${await result.clone().text()}`)
      return result.json() as Promise<T>
    }
    const crm = '/api/admin/crm'
    await response('/api/health', 200)
    const home = await response<{ title: string }>('/api/pages/home', 200)
    assert.equal(home.title, 'Site público legado')
    await response('/api/properties/LEGADO', 200)
    const created = await response<{id:number;ref:string}>('/api/admin/properties', 201, 'POST', { title: 'Casa teste feedback', ref: 'AIG-TESTE', published: true, brokerId: broker.id, address: 'Endereço privado', keyCode: 'CHAVE-TESTE', internalNotes: 'Nota privada' })
    assert.equal(created.ref, 'AIG-TESTE')
    await response('/api/admin/properties', 409, 'POST', { title: 'Duplicado', ref: 'AIG-TESTE' })
    const publicData = await response<Record<string,unknown>>('/api/properties/AIG-TESTE', 200)
    for (const key of ['address','keyCode','internalNotes','brokerId']) assert.equal(key in publicData, false)
    const filtered = await response<{items:{id:number}[]}>('/api/admin/properties?brokerId=' + broker.id, 200)
    assert.ok(filtered.items.some(p => p.id === created.id))
    const contracts = '/api/admin/properties/' + created.id + '/contracts'
    const pdf = new FormData()
    pdf.append('file', new Blob(['%PDF-1.4\n%%EOF'], {type:'application/pdf'}), 'teste.pdf')
    await response(contracts, 201, 'POST', pdf)
    await response(contracts, 403, 'GET', undefined, brokerCookie)
    const files = await response<{id:number}[]>(contracts, 200)
    assert.equal(files.length, 1)
    assert.equal((await request(contracts + '/' + files[0].id)).status, 200)
    await response(contracts + '/' + files[0].id, 200, 'DELETE')
    await response('/api/admin/properties/' + created.id, 200, 'DELETE')
    await response('/api/leads', 200, 'POST', { type: 'contato', name: 'Lead público', email: 'public@example.test' }, '')
    await response('/api/admin/leads', 201, 'POST', { type: 'contato', name: 'Lead manual', phone: '21987654321' })

    const team = await response<{ id: number }>(`${crm}/teams`, 201, 'POST', { name: 'Vendas', description: '', brokerIds: [broker.id, broker.id] })
    const teams = await response<{ id: number; brokerIds: number[] }[]>(`${crm}/teams`, 200)
    assert.deepEqual(teams[0].brokerIds, [broker.id])
    await response(`${crm}/teams/${team.id}`, 200, 'PUT', { name: 'Vendas RJ', description: '', brokerIds: [broker.id] })
    await response(`${crm}/teams`, 403, 'GET', undefined, brokerCookie)
    await response(`${crm}/teams/${team.id}`, 403, 'PUT', { name: 'Inválida', description: '', brokerIds: [] }, brokerCookie)
    await response(`${crm}/teams`, 409, 'POST', { name: 'Falha transacional', description: '', brokerIds: [2147483647] })
    assert.equal((await response<unknown[]>(`${crm}/teams`, 200)).length, 1)

    const imported = {
      resource: 'contatos',
      items: [
        { name: 'Cliente Ana', email: 'ana@example.test', phone: '(21) 99999-1234', brokerId: broker.id },
        { name: 'Ana duplicada', email: 'ANA@example.test', phone: '' },
        { name: 'Privado', email: 'private@example.test', phone: '' },
      ],
    }
    assert.deepEqual(await response('/api/admin/import', 201, 'POST', imported), { imported: 2, skipped: 1 })
    assert.deepEqual(await response('/api/admin/import', 201, 'POST', imported), { imported: 0, skipped: 3 })
    await response('/api/admin/import', 400, 'POST', { resource: 'contatos', items: [{ name: '' }] })
    await response('/api/admin/import', 403, 'POST', imported, brokerCookie)
    const contacts = await response<{ items: { id: number; name: string }[] }>('/api/admin/export/contatos', 200)
    await response('/api/admin/export/contatos', 403, 'GET', undefined, brokerCookie)
    const client = contacts.items.find(row => row.name === 'Cliente Ana')!
    const privateClient = contacts.items.find(row => row.name === 'Privado')!
    await response('/api/admin/import', 201, 'POST', { resource: 'imoveis', items: [{ ref: 'NOVO', title: 'Novo imóvel', published: true }] })
    await response('/api/properties/NOVO', 404)

    const deal = await response<{ id: number }>(`${crm}/deals`, 201, 'POST', {
      clientId: client.id, brokerId: broker.id, title: 'Venda teste', propertyRef: 'LEGADO', status: 'aberta', notes: 'Preservar',
    }, brokerCookie)
    await response(`${crm}/deals/${deal.id}/stage`, 200, 'PATCH', { status: 'ganha' }, brokerCookie)
    const opportunity = (await response<{ notes: string; status: string }[]>(`${crm}/deals`, 200))[0]
    assert.deepEqual([opportunity.notes, opportunity.status], ['Preservar', 'ganha'])
    const commission = await response<{ id: number }>(`${crm}/commissions`, 201, 'POST', { dealId: deal.id, rateBps: 250, baseCents: 40000000 })
    assert.equal((await response<{ amountCents: number }[]>(`${crm}/commissions`, 200))[0].amountCents, 1000000)
    await response(`${crm}/commissions`, 409, 'POST', { dealId: deal.id, rateBps: 250, baseCents: 40000000 })
    await response(`${crm}/commissions/${commission.id}`, 200, 'PATCH', { paid: true })
    await response(`${crm}/commissions/${commission.id}`, 409, 'DELETE')
    const entry = await response<{ id: number }>(`${crm}/finance`, 201, 'POST', {
      title: 'Sinal', kind: 'receita', amountCents: 500000, dueDate: stamp.slice(0, 10), dealId: deal.id, paid: false,
    })
    await response(`${crm}/finance/${entry.id}`, 200, 'PUT', {
      title: 'Sinal pago', kind: 'receita', amountCents: 500000, dueDate: stamp.slice(0, 10), dealId: deal.id, paid: true,
    })
    await response(`${crm}/finance`, 403, 'GET', undefined, brokerCookie)

    await response(`${crm}/tasks`, 201, 'POST', {
      clientId: client.id, brokerId: broker.id, title: 'Visita agendada', dueDate: '2026-12-10', dueTime: '15:30', kind: 'visita', done: false, location: 'AIG', propertyRef: 'LEGADO',
    }, brokerCookie)
    const visits = await response<{ propertyRef: string; location: string }[]>(`${crm}/tasks`, 200, 'GET', undefined, brokerCookie)
    assert.deepEqual([visits[0].propertyRef, visits[0].location], ['LEGADO', 'AIG'])
    const pdfBytes = '%PDF-1.4\n%%EOF'
    const document = (clientId: number) => {
      const form = new FormData()
      form.set('clientId', String(clientId))
      form.set('title', 'Contrato')
      form.set('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'contrato.pdf')
      return form
    }
    await response(`${crm}/documents`, 404, 'POST', document(privateClient.id), brokerCookie)
    const doc = await response<{ id: number }>(`${crm}/documents`, 201, 'POST', document(client.id), brokerCookie)
    const download = await request(`${crm}/documents/${doc.id}`, 'GET', undefined, brokerCookie)
    assert.equal(download.status, 200)
    assert.match(download.headers.get('content-disposition')!, /^attachment/)
    assert.equal(await download.text(), pdfBytes)
    await response(`${crm}/documents/${doc.id}`, 401, 'GET', undefined, '')
    await response(`${crm}/documents/${doc.id}`, 403, 'DELETE', undefined, brokerCookie)
    const confidential = await response<{ id: number }>(`${crm}/documents`, 201, 'POST', document(privateClient.id))
    await response(`${crm}/documents/${confidential.id}`, 404, 'GET', undefined, brokerCookie)

    const cloud = await response<{ configured: boolean }>(`${crm}/whatsapp`, 200)
    assert.equal(cloud.configured, false)
    await response(`${crm}/whatsapp/send`, 503, 'POST', { clientId: client.id, consentConfirmed: true })
    await response(`${crm}/whatsapp`, 403, 'GET', undefined, brokerCookie)
    const audit = await response<{ actor: string | null; entity: string; operation: string }[]>(`${crm}/audit`, 200)
    assert.ok(audit.some(row => row.actor === admin.email && row.entity === 'crm_teams' && row.operation === 'INSERT'))
    assert.ok(audit.some(row => row.actor === agent.email && row.entity === 'crm_documents' && row.operation === 'INSERT'))
    assert.equal(audit.filter(row => row.entity === 'crm_teams' && row.operation === 'INSERT').length, 1)
    await response(`${crm}/audit`, 403, 'GET', undefined, brokerCookie)
    const csrf = await request(`${crm}/teams`, 'POST', { name: 'CSRF', description: '', brokerIds: [] }, adminCookie, { Origin: 'https://foreign.example' })
    assert.equal(csrf.status, 403)
  } finally {
    await pool.end()
  }
})
