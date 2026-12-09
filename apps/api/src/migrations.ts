import { readdir, readFile } from 'node:fs/promises'
import type { Pool } from 'pg'

export async function migrate(pool: Pool) {
  const directory = new URL('../migrations/', import.meta.url)
  const files = (await readdir(directory)).filter(file => /^\d{3}-[\w-]+\.sql$/.test(file)).sort()
  const connection = await pool.connect()
  try {
    await connection.query('BEGIN')
    await connection.query('SELECT pg_advisory_xact_lock(174594103)')
    await connection.query('CREATE TABLE IF NOT EXISTS aig_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const { rows } = await connection.query<{ name: string }>('SELECT name FROM aig_migrations')
    const applied = new Set(rows.map(row => row.name))
    for (const file of files) {
      if (applied.has(file)) continue
      await connection.query(await readFile(new URL(file, directory), 'utf8'))
      await connection.query('INSERT INTO aig_migrations (name) VALUES ($1)', [file])
    }
    await connection.query('COMMIT')
  } catch (error) {
    await connection.query('ROLLBACK')
    throw error
  } finally {
    connection.release()
  }
}
