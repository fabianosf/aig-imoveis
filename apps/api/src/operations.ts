import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from './db.js'
import type { CrmEnvironment } from './crm.js'

const id = z.number().int().positive().max(2147483647)
const pathId = zValidator('param', z.object({ id: z.coerce.number().pipe(id) }))
const cents = z.number().int().positive().max(2147483647)
const title = z.string().trim().min(1).max(200)
const teamInput = z.object({ name: title, description: z.string().trim().max(2000), brokerIds: z.array(id).max(100).transform(ids => [...new Set(ids)]) })
const financeInput = z.object({
  title, kind: z.enum(['receita', 'despesa']), amountCents: cents, dueDate: z.string().date(),
  dealId: id.nullable(), paid: z.boolean(),
})
const commissionInput = z.object({ dealId: id, baseCents: cents, rateBps: z.number().int().min(1).max(10000) })
const paidInput = z.object({ paid: z.boolean() })
const adminMessage = { error: 'Acesso restrito a administradores' }

export const operations = new Hono<CrmEnvironment>()

for (const route of ['/teams', '/finance', '/commissions', '/audit']) {
  operations.use(route, async (c, next) => {
    if (c.get('user').role !== 'admin') return c.json(adminMessage, 403)
    await next()
  })
  operations.use(`${route}/*`, async (c, next) => {
    if (c.get('user').role !== 'admin') return c.json(adminMessage, 403)
    await next()
  })
}

operations.get('/teams', async c => c.json((await db.execute(sql`
  SELECT t.*, ARRAY(SELECT broker_id FROM crm_team_members WHERE team_id = t.id ORDER BY broker_id) AS "brokerIds"
  FROM crm_teams t ORDER BY name
`)).rows))

async function saveTeam(values: z.infer<typeof teamInput>, teamId?: number) {
  return db.transaction(async tx => {
    const result = teamId === undefined
      ? await tx.execute<{ id: number }>(sql`INSERT INTO crm_teams (name, description) VALUES (${values.name}, ${values.description}) RETURNING id`)
      : await tx.execute<{ id: number }>(sql`UPDATE crm_teams SET name = ${values.name}, description = ${values.description} WHERE id = ${teamId} RETURNING id`)
    const row = result.rows[0]
    if (!row) return null
    await tx.execute(sql`DELETE FROM crm_team_members WHERE team_id = ${row.id}`)
    if (values.brokerIds.length) {
      const members = values.brokerIds.map(brokerId => sql`(${row.id}, ${brokerId})`)
      await tx.execute(sql`INSERT INTO crm_team_members (team_id, broker_id) VALUES ${sql.join(members, sql`, `)}`)
    }
    return row
  })
}

operations.post('/teams', zValidator('json', teamInput), async c => c.json(await saveTeam(c.req.valid('json')), 201))
operations.put('/teams/:id', pathId, zValidator('json', teamInput), async c => {
  const row = await saveTeam(c.req.valid('json'), c.req.valid('param').id)
  return row ? c.json(row) : c.json({ error: 'Equipe não encontrada' }, 404)
})
operations.delete('/teams/:id', pathId, async c => {
  const result = await db.execute(sql`DELETE FROM crm_teams WHERE id = ${c.req.valid('param').id}`)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Equipe não encontrada' }, 404)
})

operations.get('/finance', async c => c.json((await db.execute(sql`
  SELECT id, title, kind, amount_cents AS "amountCents", due_date::text AS "dueDate", deal_id AS "dealId", paid
  FROM crm_finance ORDER BY due_date DESC, id DESC
`)).rows))
operations.post('/finance', zValidator('json', financeInput), async c => {
  const row = c.req.valid('json')
  const result = await db.execute(sql`
    INSERT INTO crm_finance (title, kind, amount_cents, due_date, deal_id, paid)
    VALUES (${row.title}, ${row.kind}, ${row.amountCents}, ${row.dueDate}, ${row.dealId}, ${row.paid}) RETURNING id
  `)
  return c.json(result.rows[0], 201)
})
operations.put('/finance/:id', pathId, zValidator('json', financeInput), async c => {
  const row = c.req.valid('json')
  const result = await db.execute(sql`
    UPDATE crm_finance SET title = ${row.title}, kind = ${row.kind}, amount_cents = ${row.amountCents},
      due_date = ${row.dueDate}, deal_id = ${row.dealId}, paid = ${row.paid}
    WHERE id = ${c.req.valid('param').id}
  `)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Lançamento não encontrado' }, 404)
})
operations.delete('/finance/:id', pathId, async c => {
  const result = await db.execute(sql`DELETE FROM crm_finance WHERE id = ${c.req.valid('param').id} AND NOT paid`)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Lançamento indisponível para exclusão' }, 409)
})

operations.get('/commissions', async c => c.json((await db.execute(sql`
  SELECT c.id, c.deal_id AS "dealId", d.title AS "dealTitle", b.name AS "brokerName", c.paid,
    c.base_cents AS "baseCents", c.rate_bps AS "rateBps", c.amount_cents AS "amountCents"
  FROM crm_commissions c JOIN crm_brokers b ON b.id = c.broker_id JOIN crm_deals d ON d.id = c.deal_id
  ORDER BY c.id DESC
`)).rows))
operations.post('/commissions', zValidator('json', commissionInput), async c => {
  const row = c.req.valid('json')
  const result = await db.execute(sql`
    INSERT INTO crm_commissions (deal_id, broker_id, base_cents, rate_bps)
    SELECT id, broker_id, ${row.baseCents}, ${row.rateBps} FROM crm_deals
    WHERE id = ${row.dealId} AND status = 'ganha' AND broker_id IS NOT NULL FOR UPDATE
    RETURNING id
  `)
  return result.rowCount ? c.json(result.rows[0], 201) : c.json({ error: 'Selecione uma oportunidade ganha com corretor atribuído' }, 400)
})
operations.patch('/commissions/:id', pathId, zValidator('json', paidInput), async c => {
  const result = await db.execute(sql`UPDATE crm_commissions SET paid = ${c.req.valid('json').paid} WHERE id = ${c.req.valid('param').id}`)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Comissão não encontrada' }, 404)
})
operations.delete('/commissions/:id', pathId, async c => {
  const result = await db.execute(sql`DELETE FROM crm_commissions WHERE id = ${c.req.valid('param').id} AND NOT paid`)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Comissão indisponível para exclusão' }, 409)
})

const clientAccess = (user: CrmEnvironment['Variables']['user']) =>
  user.role === 'admin' ? sql`TRUE` : sql`c.broker_id = ${user.brokerId}`

operations.get('/documents', async c => c.json((await db.execute(sql`
  SELECT d.id, d.title, d.client_id AS "clientId", c.name AS "clientName", d.created_at AS "createdAt"
  FROM crm_documents d JOIN crm_clients c ON c.id = d.client_id
  WHERE ${clientAccess(c.get('user'))} ORDER BY d.id DESC
`)).rows))
operations.post('/documents', async c => {
  const form = await c.req.parseBody()
  const fields = z.object({ title, clientId: z.coerce.number().pipe(id) }).safeParse(form)
  const file = form.file
  if (!fields.success || !(file instanceof File) || file.type !== 'application/pdf' || file.size > 5 * 1024 * 1024) {
    return c.json({ error: 'Informe título, contato e um PDF de até 5 MB' }, 400)
  }
  const content = Buffer.from(await file.arrayBuffer())
  if (content.subarray(0, 5).toString('ascii') !== '%PDF-') return c.json({ error: 'Arquivo PDF inválido' }, 400)
  const result = await db.execute(sql`
    INSERT INTO crm_documents (title, client_id, content)
    SELECT ${fields.data.title}, c.id, ${content} FROM crm_clients c
    WHERE c.id = ${fields.data.clientId} AND ${clientAccess(c.get('user'))} FOR UPDATE
    RETURNING id
  `)
  return result.rowCount ? c.json(result.rows[0], 201) : c.json({ error: 'Contato não encontrado' }, 404)
})
operations.get('/documents/:id', pathId, async c => {
  const result = await db.execute<{ content: Buffer }>(sql`
    SELECT d.content FROM crm_documents d JOIN crm_clients c ON c.id = d.client_id
    WHERE d.id = ${c.req.valid('param').id} AND ${clientAccess(c.get('user'))}
  `)
  const row = result.rows[0]
  if (!row) return c.json({ error: 'Documento não encontrado' }, 404)
  return new Response(new Uint8Array(row.content), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="documento-${c.req.valid('param').id}.pdf"`, 'Cache-Control': 'no-store' },
  })
})
operations.delete('/documents/:id', pathId, async c => {
  if (c.get('user').role !== 'admin') return c.json(adminMessage, 403)
  const result = await db.execute(sql`DELETE FROM crm_documents WHERE id = ${c.req.valid('param').id}`)
  return result.rowCount ? c.json({ ok: true }) : c.json({ error: 'Documento não encontrado' }, 404)
})
operations.get('/audit', async c => {
  const after = z.string().regex(/^\d{1,18}$/).optional().safeParse(c.req.query('before'))
  if (!after.success) return c.json({ error: 'Cursor inválido' }, 400)
  const filter = after.data ? sql`WHERE a.id < ${after.data}::bigint` : sql``
  const result = await db.execute(sql`
    SELECT a.id::text, u.email AS actor, a.entity, a.record_key AS "recordKey", a.operation, a.created_at AS "createdAt"
    FROM crm_audit a LEFT JOIN users u ON u.id = a.actor_id ${filter} ORDER BY a.id DESC LIMIT 100
  `)
  return c.json(result.rows)
})
