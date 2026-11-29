// Copia os dados do antigo SQLite (data/aig.db) para o PostgreSQL, preservando ids.
// Uso: npm run migrate-sqlite -w apps/api   (SQLITE_FILE=caminho opcional)
import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
import { pool } from './db.js'

const file = process.env.SQLITE_FILE ?? './data/aig.db'
if (!existsSync(file)) { console.error(`SQLite não encontrado: ${file}`); process.exit(1) }
const lite = new Database(file, { readonly: true })
const existingCrm = await pool.query(`
  SELECT EXISTS (
    SELECT 1 FROM crm_clients UNION ALL SELECT 1 FROM crm_brokers UNION ALL
    SELECT 1 FROM crm_owners UNION ALL SELECT 1 FROM crm_interactions UNION ALL
    SELECT 1 FROM crm_tasks UNION ALL SELECT 1 FROM crm_deals
  ) AS present
`)
if (existingCrm.rows[0].present) {
  lite.close()
  await pool.end()
  throw new Error('Migração cancelada: o banco já contém dados de CRM que seriam removidos')
}

const TABLES: Record<string, { json?: string[]; bool?: string[] }> = {
  users: {},
  properties: { json: ['photos', 'features'], bool: ['featured', 'launch', 'published'] },
  pages: { json: ['blocks'], bool: ['published'] },
  leads: { json: ['data'] },
  settings: { json: ['value'] },
}

for (const [table, o] of Object.entries(TABLES)) {
  const rows = lite.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]
  await pool.query(`TRUNCATE ${table} RESTART IDENTITY CASCADE`)
  for (const r of rows) {
    for (const k of o.json ?? []) r[k] = JSON.stringify(JSON.parse(String(r[k])))
    for (const k of o.bool ?? []) r[k] = !!r[k]
    const cols = Object.keys(r)
    await pool.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')})`, cols.map((c) => r[c]))
  }
  if (table !== 'settings') await pool.query(`SELECT setval(pg_get_serial_sequence('${table}','id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`)
  console.log(`${table}: ${rows.length}`)
}
await pool.end()
