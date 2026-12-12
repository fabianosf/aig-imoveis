import pg from 'pg'
import { AsyncLocalStorage } from 'node:async_hooks'
import { migrate } from './migrations.js'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { pgTable, serial, text, integer, doublePrecision, boolean, jsonb } from 'drizzle-orm/pg-core'

export type Block = { id: string; type: string; [k: string]: unknown }

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('admin'),
  active: boolean('active').notNull().default(true),
  sessionVersion: integer('session_version').notNull().default(0),
  mustChangePassword: boolean('must_change_password').notNull().default(true),
})

export const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  ref: text('ref').notNull().unique(), // código público (id do Ego nos importados)
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  purpose: text('purpose').notNull().default('venda'), // venda | aluguel
  type: text('type').notNull().default('casa'),
  city: text('city'),
  neighborhood: text('neighborhood'),
  price: doublePrecision('price'),
  bedrooms: integer('bedrooms'),
  suites: integer('suites'),
  bathrooms: integer('bathrooms'),
  parking: integer('parking'),
  areaBuilt: doublePrecision('area_built'),
  areaLand: doublePrecision('area_land'),
  featured: boolean('featured').notNull().default(false),
  launch: boolean('launch').notNull().default(false),
  published: boolean('published').notNull().default(false),
  availability: text('availability').notNull().default('disponivel'),
  ownerId: integer('owner_id'),
  brokerId: integer('broker_id'),
  address: text('address'),
  keyCode: text('key_code'),
  internalNotes: text('internal_notes'),
  photos: jsonb('photos').$type<string[]>().notNull().default([]),
  features: jsonb('features').$type<string[]>().notNull().default([]),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // "home" = página inicial
  title: text('title').notNull(),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  blocks: jsonb('blocks').$type<Block[]>().notNull().default([]),
  published: boolean('published').notNull().default(true),
  menuGroup: text('menu_group'), // ex.: "Cidades Atendidas"; vazio = fora do menu
  menuLabel: text('menu_label'),
  sortOrder: integer('sort_order').notNull().default(100),
  updatedAt: text('updated_at').notNull(),
})

export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),
  type: text('type').notNull(), // contato | busco | captacao | recrutamento | newsletter | interesse
  name: text('name').notNull().default(''),
  email: text('email'),
  phone: text('phone'),
  message: text('message'),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  propertyId: integer('property_id'),
  status: text('status').notNull().default('novo'), // novo | em_atendimento | fechado | descartado
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
})

export const clients = pgTable('crm_clients', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  leadId: integer('lead_id').unique().references(() => leads.id, { onDelete: 'set null' }),
  brokerId: integer('broker_id'),
  createdAt: text('created_at').notNull(),
})

export const brokers = pgTable('crm_brokers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  creci: text('creci').notNull().default(''),
  userId: integer('user_id').unique().references(() => users.id),
})

export const owners = pgTable('crm_owners', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  notes: text('notes').notNull().default(''),
})

export const interactions = pgTable('crm_interactions', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id').notNull().references(() => clients.id),
  brokerId: integer('broker_id').references(() => brokers.id),
  description: text('description').notNull(),
  createdAt: text('created_at').notNull(),
})

export const tasks = pgTable('crm_tasks', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id').notNull().references(() => clients.id),
  brokerId: integer('broker_id').references(() => brokers.id),
  title: text('title').notNull(),
  dueDate: text('due_date').notNull(),
  dueTime: text('due_time').notNull().default(''),
  kind: text('kind').notNull().default('tarefa'),
  propertyId: integer('property_id').references(() => properties.id, { onDelete: 'set null' }),
  location: text('location').notNull().default(''),
  done: boolean('done').notNull().default(false),
  createdAt: text('created_at').notNull(),
})

export const deals = pgTable('crm_deals', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id').notNull().references(() => clients.id),
  brokerId: integer('broker_id').references(() => brokers.id),
  propertyId: integer('property_id').references(() => properties.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  status: text('status').notNull().default('aberta'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
})

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
})

// Conexão: DATABASE_URL ou variáveis PG* (PGHOST, PGUSER, PGPASSWORD, PGDATABASE)
export const pool = new pg.Pool(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {})
await migrate(pool)
const connection = drizzle(pool)
type Transaction = Parameters<Parameters<typeof connection.transaction>[0]>[0]
const transactionContext = new AsyncLocalStorage<Transaction>()
export const db = new Proxy(connection, {
  get(target, property) {
    const active = transactionContext.getStore() ?? target
    const value = Reflect.get(active, property)
    return typeof value === 'function' ? value.bind(active) : value
  },
})

export function withAuditActor<T>(userId: number, work: () => Promise<T>) {
  return connection.transaction(async tx => {
    await tx.execute(sql`select set_config('aig.actor_id', ${String(userId)}, true)`)
    return transactionContext.run(tx, work)
  })
}

export const now = () => new Date().toISOString()
export const first = async <T>(q: PromiseLike<T[]>) => (await q)[0]

export const DEFAULT_SITE = {
  name: 'AIG Imóveis',
  creci: 'CRECI RJ-8282/0',
  phone: '(22) 2624-9904',
  whatsapp: '5521996963337',
  whatsappLabel: '(21) 99696-3337',
  email: '',
  address: 'R. Paulino Rodrigues de Souza, 2181 - Loja 07 - Centro, Iguaba Grande - RJ, 28960-000',
  hours: '08:00h às 17:00h (segunda a sexta) e das 08:00h às 16:00h (sábados)',
  mapsEmbedUrl: '',
  instagram: '',
  facebook: '',
  footerText: 'Especialistas em compra e venda de imóveis na Região dos Lagos.',
}
