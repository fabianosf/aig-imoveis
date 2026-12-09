import type { Context, Next } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { sign, verify } from 'hono/jwt'
import { eq } from 'drizzle-orm'
import { brokers, db, first, users } from './db.js'

const prod = process.env.NODE_ENV === 'production'
const secret = process.env.JWT_SECRET ?? (prod ? '' : 'dev-secret-change-me')
if (!secret || secret.length < 16) throw new Error('Defina JWT_SECRET (mín. 16 caracteres)')
if (prod && /troque/i.test(secret)) throw new Error('Troque o JWT_SECRET de exemplo antes de rodar em produção')

const COOKIE = 'aig_session'
const MAX_AGE = 60 * 60 * 24 * 7

export async function startSession(c: Context, user: { id: number; sessionVersion: number }) {
  const token = await sign({ sub: user.id, ver: user.sessionVersion, exp: Math.floor(Date.now() / 1000) + MAX_AGE }, secret)
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: prod, path: '/', maxAge: MAX_AGE })
}
export const endSession = (c: Context) => deleteCookie(c, COOKIE, { path: '/' })

export async function currentUser(c: Context) {
  const token = getCookie(c, COOKIE)
  if (!token) return null
  let payload: Awaited<ReturnType<typeof verify>>
  try {
    payload = await verify(token, secret, 'HS256')
  } catch { return null }
  const id = Number(payload.sub)
  if (!Number.isSafeInteger(id) || id < 1 || typeof payload.ver !== 'number') return null
  const row = await first(db.select({
    id: users.id, email: users.email, name: users.name, role: users.role, active: users.active,
    sessionVersion: users.sessionVersion, mustChangePassword: users.mustChangePassword, brokerId: brokers.id,
  }).from(users).leftJoin(brokers, eq(brokers.userId, users.id)).where(eq(users.id, id)))
  if (!row?.active || row.sessionVersion !== payload.ver || (row.role !== 'admin' && row.role !== 'corretor')) return null
  if (row.role === 'corretor' && !row.brokerId) return null
  return { id: row.id, email: row.email, name: row.name, role: row.role, brokerId: row.brokerId, mustChangePassword: row.mustChangePassword }
}

export async function requireAuth(c: Context, next: Next) {
  const user = await currentUser(c)
  if (!user) return c.json({ error: 'Não autenticado' }, 401)
  await next()
}

// limitador simples de tentativas de login (em memória)
const attempts = new Map<string, { n: number; reset: number }>()
export function loginAllowed(key: string) {
  const t = Date.now()
  if (attempts.size >= 10000) {
    for (const [identity, attempt] of attempts) if (attempt.reset <= t) attempts.delete(identity)
    if (attempts.size >= 10000 && !attempts.has(key)) return false
  }
  const a = attempts.get(key)
  if (!a || a.reset < t) { attempts.set(key, { n: 0, reset: t + 15 * 60_000 }); return true }
  return a.n < 8
}
export const loginFailed = (key: string) => { const a = attempts.get(key); if (a) a.n++ }

export const loginSucceeded = (key: string) => attempts.delete(key)
