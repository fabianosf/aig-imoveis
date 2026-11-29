import type { Context, Next } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { sign, verify } from 'hono/jwt'

const prod = process.env.NODE_ENV === 'production'
const secret = process.env.JWT_SECRET ?? (prod ? '' : 'dev-secret-change-me')
if (!secret || secret.length < 16) throw new Error('Defina JWT_SECRET (mín. 16 caracteres)')
if (prod && /troque/i.test(secret)) throw new Error('Troque o JWT_SECRET de exemplo antes de rodar em produção')

const COOKIE = 'aig_session'
const MAX_AGE = 60 * 60 * 24 * 7

export async function startSession(c: Context, user: { id: number; email: string; name: string }) {
  const token = await sign({ sub: user.id, email: user.email, name: user.name, exp: Math.floor(Date.now() / 1000) + MAX_AGE }, secret)
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: prod, path: '/', maxAge: MAX_AGE })
}
export const endSession = (c: Context) => deleteCookie(c, COOKIE, { path: '/' })

export async function currentUser(c: Context) {
  const token = getCookie(c, COOKIE)
  if (!token) return null
  try {
    const p = await verify(token, secret, 'HS256')
    return { id: Number(p.sub), email: String(p.email), name: String(p.name) }
  } catch { return null }
}

export async function requireAuth(c: Context, next: Next) {
  const user = await currentUser(c)
  if (!user) return c.json({ error: 'Não autenticado' }, 401)
  await next()
}

// limitador simples de tentativas de login (em memória)
const attempts = new Map<string, { n: number; reset: number }>()
export function loginAllowed(key: string) {
  const t = Date.now(), a = attempts.get(key)
  if (!a || a.reset < t) { attempts.set(key, { n: 0, reset: t + 15 * 60_000 }); return true }
  return a.n < 8
}
export const loginFailed = (key: string) => { const a = attempts.get(key); if (a) a.n++ }
