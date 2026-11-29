import pg from 'pg'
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
export const db = drizzle(pool)

// Tabelas criadas na subida (sem ferramenta de migração, para ficar enxuto).
await pool.query(`
CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY, ref TEXT NOT NULL UNIQUE, slug TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', purpose TEXT NOT NULL DEFAULT 'venda', type TEXT NOT NULL DEFAULT 'casa',
  city TEXT, neighborhood TEXT, price DOUBLE PRECISION, bedrooms INTEGER, suites INTEGER, bathrooms INTEGER, parking INTEGER,
  area_built DOUBLE PRECISION, area_land DOUBLE PRECISION, featured BOOLEAN NOT NULL DEFAULT FALSE, launch BOOLEAN NOT NULL DEFAULT FALSE,
  published BOOLEAN NOT NULL DEFAULT FALSE, photos JSONB NOT NULL DEFAULT '[]', features JSONB NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prop_city ON properties(city);
CREATE INDEX IF NOT EXISTS idx_prop_pub ON properties(published);
CREATE TABLE IF NOT EXISTS pages (
  id SERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
  seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT NOT NULL DEFAULT '', blocks JSONB NOT NULL DEFAULT '[]',
  published BOOLEAN NOT NULL DEFAULT TRUE, menu_group TEXT, menu_label TEXT, sort_order INTEGER NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', email TEXT, phone TEXT,
  message TEXT, data JSONB NOT NULL DEFAULT '{}', property_id INTEGER, status TEXT NOT NULL DEFAULT 'novo',
  notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crm_clients (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
  lead_id INTEGER UNIQUE REFERENCES leads(id) ON DELETE SET NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crm_brokers (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', creci TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS crm_owners (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS crm_interactions (
  id SERIAL PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES crm_clients(id),
  broker_id INTEGER REFERENCES crm_brokers(id), description TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crm_tasks (
  id SERIAL PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES crm_clients(id),
  broker_id INTEGER REFERENCES crm_brokers(id), title TEXT NOT NULL, due_date TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crm_deals (
  id SERIAL PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES crm_clients(id),
  broker_id INTEGER REFERENCES crm_brokers(id), property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
  title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'aberta', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE crm_brokers ADD COLUMN IF NOT EXISTS user_id INTEGER UNIQUE REFERENCES users(id);
ALTER TABLE crm_clients ADD COLUMN IF NOT EXISTS broker_id INTEGER REFERENCES crm_brokers(id);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS availability TEXT NOT NULL DEFAULT 'disponivel';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES crm_owners(id) ON DELETE SET NULL;
ALTER TABLE crm_tasks ADD COLUMN IF NOT EXISTS due_time TEXT NOT NULL DEFAULT '';
ALTER TABLE crm_tasks ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'tarefa';
`)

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
