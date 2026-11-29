import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { asc, desc, eq } from 'drizzle-orm'
import { brokers, clients, db, deals, first, interactions, leads, now, properties, tasks } from './db.js'

export const crm = new Hono()

const contact = {
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160).or(z.literal('')),
  phone: z.string().trim().max(40),
}
const clientSchema = z.object(contact)
const brokerSchema = z.object({ ...contact, creci: z.string().trim().max(80) })
const relations = { clientId: z.number().int().positive(), brokerId: z.number().int().positive().nullable() }
const interactionSchema = z.object({ ...relations, description: z.string().trim().min(1).max(4000) })
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
})
const taskSchema = z.object({ ...relations, title: z.string().trim().min(1).max(200), dueDate: date, done: z.boolean() })
const dealSchema = z.object({
  ...relations, title: z.string().trim().min(1).max(200), propertyRef: z.string().trim().max(100),
  status: z.enum(['aberta', 'proposta', 'ganha', 'perdida']), notes: z.string().trim().max(4000),
})

const id = (value: string) => {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}

async function validRelations(clientId: number, brokerId: number | null) {
  if (!await first(db.select({ id: clients.id }).from(clients).where(eq(clients.id, clientId)))) return false
  return brokerId === null || !!await first(db.select({ id: brokers.id }).from(brokers).where(eq(brokers.id, brokerId)))
}

crm.get('/clients', async (c) => c.json(await db.select().from(clients).orderBy(asc(clients.name), asc(clients.id))))
crm.post('/clients', zValidator('json', clientSchema), async (c) =>
  c.json(await first(db.insert(clients).values({ ...c.req.valid('json'), createdAt: now() }).returning()), 201))
crm.put('/clients/:id', zValidator('json', clientSchema), async (c) => {
  const row = await first(db.update(clients).set(c.req.valid('json')).where(eq(clients.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Cliente não encontrado' }, 404)
})
crm.post('/clients/from-lead/:id', async (c) => {
  const lead = await first(db.select().from(leads).where(eq(leads.id, id(c.req.param('id')))))
  if (!lead) return c.json({ error: 'Contato não encontrado' }, 404)
  const created = await first(db.insert(clients).values({
    name: lead.name || lead.email || lead.phone || 'Contato', email: lead.email || '', phone: lead.phone || '',
    leadId: lead.id, createdAt: now(),
  }).onConflictDoNothing({ target: clients.leadId }).returning())
  const client = created || await first(db.select().from(clients).where(eq(clients.leadId, lead.id)))
  if (!client) return c.json({ error: 'Não foi possível vincular o contato' }, 500)
  return c.json(client, created ? 201 : 200)
})

crm.get('/brokers', async (c) => c.json(await db.select().from(brokers).orderBy(asc(brokers.name), asc(brokers.id))))
crm.post('/brokers', zValidator('json', brokerSchema), async (c) =>
  c.json(await first(db.insert(brokers).values(c.req.valid('json')).returning()), 201))
crm.put('/brokers/:id', zValidator('json', brokerSchema), async (c) => {
  const row = await first(db.update(brokers).set(c.req.valid('json')).where(eq(brokers.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Corretor não encontrado' }, 404)
})

crm.get('/interactions', async (c) => c.json(await db.select().from(interactions).orderBy(desc(interactions.createdAt), desc(interactions.id))))
crm.post('/interactions', zValidator('json', interactionSchema), async (c) => {
  const body = c.req.valid('json')
  if (!await validRelations(body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor não encontrado' }, 400)
  return c.json(await first(db.insert(interactions).values({ ...body, createdAt: now() }).returning()), 201)
})

crm.get('/tasks', async (c) => c.json(await db.select().from(tasks).orderBy(asc(tasks.done), asc(tasks.dueDate), desc(tasks.id))))
crm.post('/tasks', zValidator('json', taskSchema), async (c) => {
  const body = c.req.valid('json')
  if (!await validRelations(body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor não encontrado' }, 400)
  return c.json(await first(db.insert(tasks).values({ ...body, createdAt: now() }).returning()), 201)
})
crm.put('/tasks/:id', zValidator('json', taskSchema), async (c) => {
  const body = c.req.valid('json')
  if (!await validRelations(body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor não encontrado' }, 400)
  const row = await first(db.update(tasks).set(body).where(eq(tasks.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Tarefa não encontrada' }, 404)
})

crm.get('/deals', async (c) => {
  const rows = await db.select({ deal: deals, propertyRef: properties.ref }).from(deals)
    .leftJoin(properties, eq(deals.propertyId, properties.id)).orderBy(desc(deals.createdAt), desc(deals.id))
  return c.json(rows.map(({ deal, propertyRef }) => ({ ...deal, propertyRef: propertyRef || '' })))
})

async function dealValues(body: z.infer<typeof dealSchema>) {
  if (!await validRelations(body.clientId, body.brokerId)) return { error: 'Cliente ou corretor não encontrado' } as const
  const { propertyRef, ...rest } = body
  const property = propertyRef ? await first(db.select({ id: properties.id }).from(properties).where(eq(properties.ref, propertyRef))) : null
  if (propertyRef && !property) return { error: 'Código de imóvel não encontrado' } as const
  return { values: { ...rest, propertyId: property?.id ?? null } } as const
}
crm.post('/deals', zValidator('json', dealSchema), async (c) => {
  const result = await dealValues(c.req.valid('json'))
  if ('error' in result) return c.json({ error: result.error }, 400)
  return c.json(await first(db.insert(deals).values({ ...result.values, createdAt: now() }).returning()), 201)
})
crm.put('/deals/:id', zValidator('json', dealSchema), async (c) => {
  const result = await dealValues(c.req.valid('json'))
  if ('error' in result) return c.json({ error: result.error }, 400)
  const row = await first(db.update(deals).set(result.values).where(eq(deals.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Negociação não encontrada' }, 404)
})
