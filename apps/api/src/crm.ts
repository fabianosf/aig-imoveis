import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { and, asc, desc, eq, ne, or, sql } from 'drizzle-orm'
import { whatsappCloud } from './whatsapp-cloud.js'
import { operations } from './operations.js'
import { currentUser } from './auth.js'
import { brokers, clients, db, deals, first, interactions, leads, now, owners, properties, tasks, users } from './db.js'

type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>
export type CrmEnvironment = { Variables: { user: User } }
export const crm = new Hono<CrmEnvironment>()
crm.use('*', async (c, next) => {
  const user = await currentUser(c)
  if (!user) return c.json({ error: 'Não autenticado' }, 401)
  if (user.mustChangePassword) return c.json({ error: 'Troque sua senha antes de acessar o painel' }, 403)
  c.set('user', user)
  await next()
})

const contact = {
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(160).or(z.literal('')),
  phone: z.string().trim().max(40),
}
const nullableId = z.number().int().positive().nullable()
export const clientSchema = z.object({ ...contact, brokerId: nullableId.default(null) })
const brokerSchema = z.object({ ...contact, creci: z.string().trim().max(80) })
const ownerSchema = z.object({ ...contact, notes: z.string().trim().max(4000) })
const relations = { clientId: z.number().int().positive(), brokerId: nullableId }
const interactionSchema = z.object({ ...relations, description: z.string().trim().min(1).max(4000) })
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
})
const taskSchema = z.object({
  ...relations, title: z.string().trim().min(1).max(200), dueDate: date, done: z.boolean(),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).default(''),
  kind: z.enum(['tarefa', 'visita']).default('tarefa'),
  propertyRef: z.string().trim().max(100).optional(),
  location: z.string().trim().max(240).default(''),
})
const dealStatus = z.enum(['aberta', 'visita', 'proposta', 'ganha', 'perdida'])
const dealSchema = z.object({
  ...relations, title: z.string().trim().min(1).max(200), propertyRef: z.string().trim().max(100),
  status: dealStatus, notes: z.string().trim().max(4000),
})
const password = z.string().min(12).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'A senha deve ter no máximo 72 bytes')
const accountSchema = z.object({ email: z.string().trim().toLowerCase().email().max(160), password })
const id = (value: string) => {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}
const adminOnly = (user: User) => user.role === 'admin'
const visibleClient = (user: User) => adminOnly(user) ? undefined : eq(clients.brokerId, user.brokerId!)

async function validRelations(user: User, clientId: number, brokerId: number | null) {
  const client = await first(db.select().from(clients).where(and(eq(clients.id, clientId), visibleClient(user))))
  if (!client) return false
  if (!adminOnly(user) && brokerId !== user.brokerId) return false
  if (brokerId !== null && brokerId !== client.brokerId) return false
  return true
}

crm.get('/clients', async (c) => c.json(await db.select().from(clients).where(visibleClient(c.get('user'))).orderBy(asc(clients.name), asc(clients.id))))
crm.post('/clients', zValidator('json', clientSchema), async (c) => {
  const user = c.get('user'), body = c.req.valid('json')
  const brokerId = adminOnly(user) ? body.brokerId : user.brokerId
  if (brokerId && !await first(db.select({ id: brokers.id }).from(brokers).where(eq(brokers.id, brokerId)))) return c.json({ error: 'Corretor não encontrado' }, 400)
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(174594102)`)
    const phone = body.phone.replace(/\D/g, '')
    const duplicate = await first(tx.select({ id: clients.id }).from(clients).where(or(
      body.email ? sql`lower(${clients.email}) = ${body.email}` : sql`false`,
      phone ? sql`regexp_replace(${clients.phone}, '[^0-9]', '', 'g') = ${phone}` : sql`false`,
    )))
    if (duplicate) return null
    return first(tx.insert(clients).values({ ...body, brokerId, createdAt: now() }).returning())
  })
  return result ? c.json(result, 201) : c.json({ error: 'Já existe um cliente com este e-mail ou telefone' }, 409)
})
crm.put('/clients/:id', zValidator('json', clientSchema), async (c) => {
  const user = c.get('user'), body = c.req.valid('json'), clientId = id(c.req.param('id'))
  const current = await first(db.select().from(clients).where(and(eq(clients.id, clientId), visibleClient(user))))
  if (!current) return c.json({ error: 'Cliente não encontrado' }, 404)
  if (!adminOnly(user) && body.brokerId !== current.brokerId) return c.json({ error: 'Somente administradores podem atribuir clientes' }, 403)
  if (body.brokerId && !await first(db.select({ id: brokers.id }).from(brokers).where(eq(brokers.id, body.brokerId)))) return c.json({ error: 'Corretor não encontrado' }, 400)
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(174594102)`)
    const phone = body.phone.replace(/\D/g, '')
    const duplicate = await first(tx.select({ id: clients.id }).from(clients).where(and(ne(clients.id, clientId), or(
      body.email ? sql`lower(${clients.email}) = ${body.email}` : sql`false`,
      phone ? sql`regexp_replace(${clients.phone}, '[^0-9]', '', 'g') = ${phone}` : sql`false`,
    ))))
    if (duplicate) return null
    return first(tx.update(clients).set(body).where(and(eq(clients.id, clientId), visibleClient(user))).returning())
  })
  return result ? c.json(result) : c.json({ error: 'Não foi possível salvar: verifique duplicidades ou atribuição' }, 409)
})
crm.post('/clients/from-lead/:id', async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const lead = await first(db.select().from(leads).where(eq(leads.id, id(c.req.param('id')))))
  if (!lead) return c.json({ error: 'Contato não encontrado' }, 404)
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(174594102)`)
    const existing = await first(tx.select().from(clients).where(eq(clients.leadId, lead.id)))
    if (existing) return { client: existing, created: false }
    const email = (lead.email || '').trim().toLowerCase(), phone = (lead.phone || '').replace(/\D/g, '')
    const duplicate = await first(tx.select({ id: clients.id }).from(clients).where(or(
      email ? sql`lower(${clients.email}) = ${email}` : sql`false`,
      phone ? sql`regexp_replace(${clients.phone}, '[^0-9]', '', 'g') = ${phone}` : sql`false`,
    )))
    if (duplicate) return null
    const client = await first(tx.insert(clients).values({
      name: lead.name || lead.email || lead.phone || 'Contato', email, phone: lead.phone || '', leadId: lead.id, createdAt: now(),
    }).returning())
    return { client, created: true }
  })
  if (!result?.client) return c.json({ error: 'Já existe um cliente com este e-mail ou telefone; revise o cadastro no CRM' }, 409)
  return c.json(result.client, result.created ? 201 : 200)
})

crm.get('/brokers', async (c) => {
  const user = c.get('user')
  return c.json(await db.select({ id: brokers.id, name: brokers.name, email: brokers.email, phone: brokers.phone, creci: brokers.creci, userId: brokers.userId })
    .from(brokers).where(adminOnly(user) ? undefined : eq(brokers.id, user.brokerId!)).orderBy(asc(brokers.name), asc(brokers.id)))
})
crm.post('/brokers', zValidator('json', brokerSchema), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  return c.json(await first(db.insert(brokers).values(c.req.valid('json')).returning()), 201)
})
crm.put('/brokers/:id', zValidator('json', brokerSchema), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const row = await first(db.update(brokers).set(c.req.valid('json')).where(eq(brokers.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Corretor não encontrado' }, 404)
})
crm.post('/brokers/:id/account', zValidator('json', accountSchema), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const body = c.req.valid('json'), brokerId = id(c.req.param('id'))
  const hash = await bcrypt.hash(body.password, 12)
  const result = await db.transaction(async (tx) => {
    const broker = await first(tx.select().from(brokers).where(eq(brokers.id, brokerId)).for('update'))
    if (!broker) return 'missing' as const
    if (broker.userId) return 'exists' as const
    const user = await first(tx.insert(users).values({ email: body.email, name: broker.name, passwordHash: hash, role: 'corretor' }).onConflictDoNothing({ target: users.email }).returning())
    if (!user) return 'email' as const
    await tx.update(brokers).set({ userId: user.id }).where(eq(brokers.id, brokerId))
    return 'created' as const
  })
  if (result === 'missing') return c.json({ error: 'Corretor não encontrado' }, 404)
  if (result !== 'created') return c.json({ error: result === 'email' ? 'E-mail de acesso já cadastrado' : 'Este corretor já possui acesso' }, 409)
  return c.json({ ok: true }, 201)
})
crm.patch('/brokers/:id/account', zValidator('json', z.object({ active: z.boolean() })), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const broker = await first(db.select().from(brokers).where(eq(brokers.id, id(c.req.param('id')))))
  if (!broker?.userId) return c.json({ error: 'Acesso não encontrado' }, 404)
  const user = await first(db.update(users).set({ active: c.req.valid('json').active, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, broker.userId)).returning({ id: users.id }))
  return user ? c.json({ ok: true }) : c.json({ error: 'Acesso não encontrado' }, 404)
})
crm.put('/brokers/:id/password', zValidator('json', z.object({ password })), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const broker = await first(db.select().from(brokers).where(eq(brokers.id, id(c.req.param('id')))))
  if (!broker?.userId) return c.json({ error: 'Acesso não encontrado' }, 404)
  await db.update(users).set({ passwordHash: await bcrypt.hash(c.req.valid('json').password, 12), sessionVersion: sql`${users.sessionVersion} + 1`, mustChangePassword: true }).where(eq(users.id, broker.userId))
  return c.json({ ok: true })
})
crm.get('/accounts', async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  return c.json(await db.select({ brokerId: brokers.id, email: users.email, active: users.active }).from(brokers).innerJoin(users, eq(brokers.userId, users.id)))
})

crm.get('/owners', async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  return c.json(await db.select().from(owners).orderBy(asc(owners.name)))
})
crm.post('/owners', zValidator('json', ownerSchema), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  return c.json(await first(db.insert(owners).values(c.req.valid('json')).returning()), 201)
})
crm.put('/owners/:id', zValidator('json', ownerSchema), async (c) => {
  if (!adminOnly(c.get('user'))) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  const row = await first(db.update(owners).set(c.req.valid('json')).where(eq(owners.id, id(c.req.param('id')))).returning())
  return row ? c.json(row) : c.json({ error: 'Proprietário não encontrado' }, 404)
})

crm.get('/interactions', async (c) => {
  const user = c.get('user')
  const rows = await db.select({ interaction: interactions }).from(interactions).innerJoin(clients, eq(interactions.clientId, clients.id))
    .where(visibleClient(user)).orderBy(desc(interactions.createdAt), desc(interactions.id))
  return c.json(rows.map((r) => r.interaction))
})
crm.post('/interactions', zValidator('json', interactionSchema), async (c) => {
  const user = c.get('user'), body = c.req.valid('json')
  if (!await validRelations(user, body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor inválido' }, 400)
  return c.json(await first(db.insert(interactions).values({ ...body, createdAt: now() }).returning()), 201)
})

crm.get('/tasks', async (c) => {
  const user = c.get('user')
  const rows = await db.select({ task: tasks, propertyRef: properties.ref }).from(tasks).innerJoin(clients, eq(tasks.clientId, clients.id)).leftJoin(properties, eq(tasks.propertyId, properties.id))
    .where(and(visibleClient(user), adminOnly(user) ? undefined : eq(tasks.brokerId, user.brokerId!)))
    .orderBy(asc(tasks.done), asc(tasks.dueDate), asc(tasks.dueTime), desc(tasks.id))
  return c.json(rows.map(({ task, propertyRef }) => ({ ...task, propertyRef: propertyRef ?? '' })))
})
async function taskValues(body: z.infer<typeof taskSchema>) {
  const { propertyRef, ...values } = body
  if (propertyRef === undefined) return values
  if (propertyRef === '') return { ...values, propertyId: null }
  const property = await first(db.select({ id: properties.id }).from(properties).where(eq(properties.ref, propertyRef)))
  return property ? { ...values, propertyId: property.id } : null
}

crm.post('/tasks', zValidator('json', taskSchema), async (c) => {
  const user = c.get('user'), body = c.req.valid('json')
  if (!await validRelations(user, body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor inválido' }, 400)
  const values = await taskValues(body)
  if (!values) return c.json({ error: 'Código de imóvel não encontrado' }, 400)
  return c.json(await first(db.insert(tasks).values({ ...values, createdAt: now() }).returning()), 201)
})
crm.put('/tasks/:id', zValidator('json', taskSchema), async (c) => {
  const user = c.get('user'), body = c.req.valid('json')
  if (!await validRelations(user, body.clientId, body.brokerId)) return c.json({ error: 'Cliente ou corretor inválido' }, 400)
  const where = and(eq(tasks.id, id(c.req.param('id'))), adminOnly(user) ? undefined : and(
    eq(tasks.brokerId, user.brokerId!),
    sql`exists (select 1 from crm_clients where id = ${tasks.clientId} and broker_id = ${user.brokerId})`,
    sql`exists (select 1 from crm_clients where id = ${body.clientId} and broker_id = ${user.brokerId})`,
  ))
  const old = await first(db.select().from(tasks).where(where))
  if (!old || (!adminOnly(user) && !await validRelations(user, old.clientId, old.brokerId))) return c.json({ error: 'Tarefa não encontrada' }, 404)
  const values = await taskValues(body)
  if (!values) return c.json({ error: 'Código de imóvel não encontrado' }, 400)
  const row = await first(db.update(tasks).set(values).where(where).returning())
  return row ? c.json(row) : c.json({ error: 'Tarefa não encontrada' }, 404)
})

crm.get('/deals', async (c) => {
  const user = c.get('user')
  const rows = await db.select({ deal: deals, propertyRef: properties.ref }).from(deals)
    .innerJoin(clients, eq(deals.clientId, clients.id)).leftJoin(properties, eq(deals.propertyId, properties.id))
    .where(and(visibleClient(user), adminOnly(user) ? undefined : eq(deals.brokerId, user.brokerId!)))
    .orderBy(desc(deals.createdAt), desc(deals.id))
  return c.json(rows.map(({ deal, propertyRef }) => ({ ...deal, propertyRef: propertyRef || '' })))
})
async function dealValues(user: User, body: z.infer<typeof dealSchema>) {
  if (!await validRelations(user, body.clientId, body.brokerId)) return { error: 'Cliente ou corretor inválido' } as const
  const { propertyRef, ...rest } = body
  const property = propertyRef ? await first(db.select({ id: properties.id }).from(properties).where(eq(properties.ref, propertyRef))) : null
  if (propertyRef && !property) return { error: 'Código de imóvel não encontrado' } as const
  return { values: { ...rest, propertyId: property?.id ?? null } } as const
}
crm.post('/deals', zValidator('json', dealSchema), async (c) => {
  const result = await dealValues(c.get('user'), c.req.valid('json'))
  if ('error' in result) return c.json({ error: result.error }, 400)
  return c.json(await first(db.insert(deals).values({ ...result.values, createdAt: now() }).returning()), 201)
})
crm.put('/deals/:id', zValidator('json', dealSchema), async (c) => {
  const user = c.get('user'), result = await dealValues(user, c.req.valid('json'))
  if ('error' in result) return c.json({ error: result.error }, 400)
  const where = and(eq(deals.id, id(c.req.param('id'))), adminOnly(user) ? undefined : and(
    eq(deals.brokerId, user.brokerId!),
    sql`exists (select 1 from crm_clients where id = ${deals.clientId} and broker_id = ${user.brokerId})`,
    sql`exists (select 1 from crm_clients where id = ${result.values.clientId} and broker_id = ${user.brokerId})`,
  ))
  const old = await first(db.select().from(deals).where(where))
  if (!old || (!adminOnly(user) && !await validRelations(user, old.clientId, old.brokerId))) return c.json({ error: 'Negociação não encontrada' }, 404)
  const row = await first(db.update(deals).set(result.values).where(where).returning())
  return row ? c.json(row) : c.json({ error: 'Negociação não encontrada' }, 404)
})

crm.patch('/deals/:id/stage', zValidator('json', z.object({ status: dealStatus })), async c => {
  const user = c.get('user')
  const scope = adminOnly(user) ? undefined : and(
    eq(deals.brokerId, user.brokerId!),
    sql`exists (select 1 from crm_clients where id = ${deals.clientId} and broker_id = ${user.brokerId})`,
  )
  const row = await first(db.update(deals).set(c.req.valid('json'))
    .where(and(eq(deals.id, id(c.req.param('id'))), scope)).returning({ id: deals.id }))
  return row ? c.json(row) : c.json({ error: 'Negociação não encontrada' }, 404)
})

crm.get('/reports', async (c) => {
  const user = c.get('user')
  const stages = await db.select({ status: deals.status, count: sql<number>`count(*)::int` }).from(deals)
    .innerJoin(clients, eq(deals.clientId, clients.id))
    .where(and(visibleClient(user), adminOnly(user) ? undefined : eq(deals.brokerId, user.brokerId!))).groupBy(deals.status)
  if (!adminOnly(user)) return c.json({ stages, leads: null, popular: [], byBroker: [] })
  const totalLeads = await first(db.select({ count: sql<number>`count(*)::int` }).from(leads))
  const popular = await db.select({ ref: properties.ref, title: properties.title, count: sql<number>`count(*)::int` })
    .from(leads).innerJoin(properties, eq(leads.propertyId, properties.id))
    .where(eq(leads.type, 'interesse')).groupBy(properties.id).orderBy(desc(sql`count(*)`)).limit(5)
  const byBroker = await db.select({ name: brokers.name, status: deals.status, count: sql<number>`count(*)::int` })
    .from(deals).innerJoin(brokers, eq(deals.brokerId, brokers.id)).groupBy(brokers.id, deals.status).orderBy(asc(brokers.name))
  return c.json({ stages, leads: totalLeads?.count ?? 0, popular, byBroker })
})

crm.route('/', operations)
crm.route('/whatsapp', whatsappCloud)
