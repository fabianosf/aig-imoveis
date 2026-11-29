import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { and, asc, desc, eq, inArray, ilike, or, gte, lte, ne, sql, type SQL } from 'drizzle-orm'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { db, pool, first, now, users, properties, pages, leads, settings, owners } from './db.js'
import { currentUser, endSession, loginAllowed, loginFailed, requireAuth, startSession } from './auth.js'
import { getSite, injectSeo } from './seo.js'
import sharp from 'sharp'
import { secureHeaders } from 'hono/secure-headers'
import { notifyLead } from './mail.js'
import { crm } from './crm.js'

const app = new Hono()
app.use('*', secureHeaders({ xFrameOptions: 'SAMEORIGIN', referrerPolicy: 'strict-origin-when-cross-origin', crossOriginResourcePolicy: false, crossOriginOpenerPolicy: false, crossOriginEmbedderPolicy: false }))
const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/$/, '')
const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? './uploads')
mkdirSync(UPLOAD_DIR, { recursive: true })

const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90)

const RESERVED = ['admin', 'api', 'uploads', 'assets', 'busca-de-imoveis', 'venda', 'imoveis', 'favoritos', 'lancamentos', 'lancamentosaig', 'detalhes-do-imovel', 'comparar', 'sitemap.xml', 'robots.txt']

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Erro interno' }, 500)
})

/* ---------------- uploads ---------------- */
app.use('/uploads/*', async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable') })
// miniaturas sob demanda: /uploads/arquivo.jpg?w=480 (WebP em cache no disco)
const THUMB_WIDTHS = new Set([480, 800, 1280])
app.get('/uploads/*', async (c, next) => {
  const w = Number(c.req.query('w'))
  const rel = decodeURIComponent(new URL(c.req.url).pathname).replace(/^\/uploads\//, '')
  if (!THUMB_WIDTHS.has(w) || !/^[\w-]+(\/[\w-]+)*\.(jpe?g|png|webp)$/i.test(rel)) return next()
  const src = join(UPLOAD_DIR, rel)
  if (!src.startsWith(UPLOAD_DIR) || !existsSync(src)) return next()
  const cached = join(UPLOAD_DIR, '.thumbs', String(w), rel.replace(/\//g, '_') + '.webp')
  if (!existsSync(cached)) {
    mkdirSync(join(UPLOAD_DIR, '.thumbs', String(w)), { recursive: true })
    writeFileSync(cached, await sharp(src).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer())
  }
  return c.body(await readFile(cached), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' })
})
app.use('/uploads/*', serveStatic({ root: UPLOAD_DIR, rewriteRequestPath: (p) => p.replace(/^\/uploads/, '') }))

/* ---------------- público ---------------- */
app.get('/api/health', async (c) => { await pool.query('SELECT 1'); return c.json({ ok: true }) })

app.get('/api/site', async (c) => {
  const rows = (await db.select().from(pages).where(and(eq(pages.published, true), sql`${pages.menuGroup} IS NOT NULL AND ${pages.menuGroup} <> ''`)).orderBy(asc(pages.sortOrder), asc(pages.title)))
  const groups: { group: string; items: { label: string; href: string }[] }[] = []
  for (const p of rows) {
    let g = groups.find((x) => x.group === p.menuGroup)
    if (!g) groups.push((g = { group: p.menuGroup!, items: [] }))
    g.items.push({ label: p.menuLabel || p.title, href: p.slug === 'home' ? '/' : '/' + p.slug })
  }
  return c.json({ site: (await getSite()), menu: groups })
})

app.get('/api/pages/:slug', async (c) => {
  const p = (await first(db.select().from(pages).where(and(eq(pages.slug, c.req.param('slug')), eq(pages.published, true)))))
  return p ? c.json(p) : c.json({ error: 'Página não encontrada' }, 404)
})

const pub = () => eq(properties.published, true)

app.get('/api/properties/facets', async (c) => {
  const rows = (await db.select({ city: properties.city, type: properties.type, neighborhood: properties.neighborhood }).from(properties).where(pub()))
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return c.json({ cities: uniq(rows.map((r) => r.city)), types: uniq(rows.map((r) => r.type)), neighborhoods: uniq(rows.map((r) => r.neighborhood)) })
})

app.get('/api/properties', async (c) => {
  const q = c.req.query()
  const w: (SQL | undefined)[] = [pub()]
  if (q.purpose) w.push(eq(properties.purpose, q.purpose))
  if (q.city) w.push(eq(properties.city, q.city))
  if (q.neighborhood) w.push(eq(properties.neighborhood, q.neighborhood))
  if (q.type) w.push(eq(properties.type, q.type))
  if (q.bedrooms) w.push(gte(properties.bedrooms, Number(q.bedrooms)))
  if (q.minPrice) w.push(gte(properties.price, Number(q.minPrice)))
  if (q.maxPrice) w.push(lte(properties.price, Number(q.maxPrice)))
  if (q.featured === '1') w.push(eq(properties.featured, true))
  if (q.launch === '1') w.push(eq(properties.launch, true))
  if (q.ids) {
    const ids = q.ids.split(',').map(Number).filter(Number.isFinite).slice(0, 100)
    w.push(ids.length ? inArray(properties.id, ids) : sql`false`)
  }
  if (q.q) {
    const t = `%${q.q.trim()}%`
    w.push(or(ilike(properties.title, t), ilike(properties.neighborhood, t), ilike(properties.description, t), ilike(properties.ref, t)))
  }
  const where = and(...w)
  const pageSize = Math.min(Number(q.pageSize) || 12, 48)
  const page = Math.max(Number(q.page) || 1, 1)
  const order =
    q.sort === 'price_asc' ? [sql`${properties.price} IS NULL`, asc(properties.price)] :
    q.sort === 'price_desc' ? [desc(properties.price)] : [desc(properties.createdAt), desc(properties.id)]
  const total = (await first(db.select({ n: sql<number>`count(*)::int` }).from(properties).where(where)))!.n
  const items = (await db.select().from(properties).where(where).orderBy(...order).limit(pageSize).offset((page - 1) * pageSize))
  return c.json({ items: items.map(publicProperty), total, page, pages: Math.max(Math.ceil(total / pageSize), 1) })
})

function publicProperty(p: typeof properties.$inferSelect) {
  const { ownerId: _ownerId, ...visible } = p
  return visible
}

app.get('/api/properties/:ref', async (c) => {
  const p = (await first(db.select().from(properties).where(and(eq(properties.ref, c.req.param('ref')), pub()))))
  if (!p) return c.json({ error: 'Imóvel não encontrado' }, 404)
  const similar = p.city
    ? (await db.select().from(properties).where(and(pub(), eq(properties.city, p.city), ne(properties.id, p.id))).orderBy(desc(properties.createdAt)).limit(3))
    : []
  return c.json({ ...publicProperty(p), similar: similar.map(publicProperty) })
})

const leadSchema = z.object({
  type: z.enum(['contato', 'busco', 'captacao', 'recrutamento', 'newsletter', 'interesse']),
  name: z.string().trim().max(120).default(''),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().max(4000).optional(),
  data: z.record(z.string().max(300)).default({}),
  propertyId: z.number().int().optional(),
  website: z.string().optional(), // honeypot
})

app.post('/api/leads', zValidator('json', leadSchema), async (c) => {
  const b = c.req.valid('json')
  if (b.website) return c.json({ ok: true }) // robô
  if (b.type !== 'newsletter' && !b.name) return c.json({ error: 'Informe seu nome' }, 400)
  if (!b.email && !b.phone) return c.json({ error: 'Informe e-mail ou telefone' }, 400)
  const { website: _w, ...rest } = b
  const row = (await first(db.insert(leads).values({ ...rest, email: rest.email || null, createdAt: now() }).returning()))
  notifyLead(row).catch((error) => console.error('Falha no e-mail de aviso:', error))
  const hook = process.env.LEAD_WEBHOOK_URL
  if (hook) fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(row) })
    .then((response) => { if (!response.ok) console.error(`Falha no webhook de contato: HTTP ${response.status}`) })
    .catch((error) => console.error('Falha no webhook de contato:', error))
  return c.json({ ok: true })
})

app.get('/sitemap.xml', async (c) => {
  const urls: string[] = [SITE_URL + '/']
  for (const p of (await db.select({ slug: pages.slug }).from(pages).where(eq(pages.published, true)))) if (p.slug !== 'home') urls.push(`${SITE_URL}/${p.slug}`)
  urls.push(`${SITE_URL}/busca-de-imoveis`, `${SITE_URL}/venda`, `${SITE_URL}/lancamentos`)
  for (const p of (await db.select({ slug: properties.slug, ref: properties.ref }).from(properties).where(pub()))) urls.push(`${SITE_URL}/detalhes-do-imovel/${p.slug}/${p.ref}`)
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${u}</loc></url>`).join('')}</urlset>`
  return c.body(xml, 200, { 'content-type': 'application/xml' })
})
app.get('/robots.txt', async (c) => c.text(`User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${SITE_URL}/sitemap.xml\n`))

/* ---------------- auth ---------------- */
app.post('/api/auth/login', zValidator('json', z.object({ email: z.string().email(), password: z.string().min(1) })), async (c) => {
  const key = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (!loginAllowed(key)) return c.json({ error: 'Muitas tentativas. Aguarde 15 minutos.' }, 429)
  const { email, password } = c.req.valid('json')
  const u = (await first(db.select().from(users).where(eq(users.email, email.toLowerCase()))))
  if (!u?.active || !(await bcrypt.compare(password, u.passwordHash))) {
    loginFailed(key)
    return c.json({ error: 'E-mail ou senha inválidos' }, 401)
  }
  await startSession(c, u)
  return c.json({ id: u.id, email: u.email, name: u.name })
})
app.post('/api/auth/password', requireAuth, zValidator('json', z.object({ current: z.string().min(1), next: z.string().min(12, 'A nova senha precisa ter ao menos 12 caracteres').refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'A senha deve ter no máximo 72 bytes') })), async (c) => {
  const me = (await currentUser(c))!
  const { current, next } = c.req.valid('json')
  const u = await first(db.select().from(users).where(eq(users.id, me.id)))
  if (!u || !(await bcrypt.compare(current, u.passwordHash))) return c.json({ error: 'Senha atual incorreta' }, 400)
  if (await bcrypt.compare(next, u.passwordHash)) return c.json({ error: 'A nova senha deve ser diferente da atual' }, 400)
  const [updated] = await db.update(users).set({ passwordHash: await bcrypt.hash(next, 12), sessionVersion: u.sessionVersion + 1, mustChangePassword: false }).where(eq(users.id, u.id)).returning()
  await startSession(c, updated)
  return c.json({ ok: true })
})
app.post('/api/auth/logout', async (c) => { endSession(c); return c.json({ ok: true }) })
app.get('/api/auth/me', async (c) => {
  const u = await currentUser(c)
  return u ? c.json(u) : c.json({ error: 'Não autenticado' }, 401)
})

/* ---------------- admin ---------------- */
const admin = new Hono()
admin.use('*', requireAuth)
admin.use('*', async (c, next) => {
  const user = await currentUser(c)
  if (!user) return c.json({ error: 'Não autenticado' }, 401)
  if (user.mustChangePassword) return c.json({ error: 'Troque sua senha antes de acessar o painel' }, 403)
  const path = c.req.path
  const permitted = path.startsWith('/api/admin/crm/') || (c.req.method === 'GET' && (path === '/api/admin/properties' || /^\/api\/admin\/properties\/\d+$/.test(path)))
  if (user.role !== 'admin' && !permitted) return c.json({ error: 'Acesso restrito a administradores' }, 403)
  await next()
})
admin.route('/crm', crm)

admin.get('/stats', async (c) => {
  const n = async (cond: SQL | undefined, t: typeof properties | typeof leads) => (await first(db.select({ n: sql<number>`count(*)::int` }).from(t as any).where(cond)))!.n
  return c.json({
    leadsNovos: await n(eq(leads.status, 'novo'), leads),
    leadsTotal: await n(undefined, leads),
    imoveisPublicados: await n(eq(properties.published, true), properties),
    imoveisRascunho: await n(eq(properties.published, false), properties),
    publicadosSemFoto: await n(and(eq(properties.published, true), sql`jsonb_array_length(${properties.photos}) = 0`), properties),
    publicadosSemPreco: await n(and(eq(properties.published, true), sql`${properties.price} IS NULL`), properties),
  })
})

const int = z.number().int().nonnegative().nullable().optional()
const num = z.number().nonnegative().nullable().optional()
const propertySchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(120).optional(),
  description: z.string().max(10000).default(''),
  purpose: z.enum(['venda', 'aluguel']).default('venda'),
  type: z.string().trim().min(1).max(40).default('casa'),
  city: z.string().trim().max(80).nullable().optional(),
  neighborhood: z.string().trim().max(80).nullable().optional(),
  price: num, bedrooms: int, suites: int, bathrooms: int, parking: int, areaBuilt: num, areaLand: num,
  featured: z.boolean().default(false), launch: z.boolean().default(false), published: z.boolean().default(false),
  availability: z.enum(['disponivel', 'reservado', 'vendido']).default('disponivel'),
  ownerId: z.number().int().positive().nullable().default(null),
  photos: z.array(z.string().max(500)).max(60).default([]),
  features: z.array(z.string().max(80)).max(40).default([]),
})

async function newRef() {
  for (;;) {
    const ref = String(Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 1000))
    if (!(await first(db.select({ id: properties.id }).from(properties).where(eq(properties.ref, ref))))) return ref
  }
}

admin.get('/properties', async (c) => {
  const q = c.req.query()
  const w: (SQL | undefined)[] = []
  if (q.q) { const t = `%${q.q.trim()}%`; w.push(or(ilike(properties.title, t), ilike(properties.ref, t), ilike(properties.neighborhood, t))) }
  if (q.status === 'publicado') w.push(eq(properties.published, true))
  if (q.status === 'rascunho') w.push(eq(properties.published, false))
  if (q.incomplete === '1') w.push(or(sql`jsonb_array_length(${properties.photos}) = 0`, sql`${properties.price} IS NULL`))
  const where = w.length ? and(...w) : undefined
  const page = Math.max(Number(q.page) || 1, 1), size = 20
  const total = (await first(db.select({ n: sql<number>`count(*)::int` }).from(properties).where(where)))!.n
  const items = (await db.select().from(properties).where(where).orderBy(desc(properties.updatedAt), desc(properties.id)).limit(size).offset((page - 1) * size))
  return c.json({ items, total, page, pages: Math.max(Math.ceil(total / size), 1) })
})
admin.get('/properties/:id', async (c) => {
  const p = (await first(db.select().from(properties).where(eq(properties.id, Number(c.req.param('id'))))))
  return p ? c.json(p) : c.json({ error: 'Não encontrado' }, 404)
})
admin.post('/properties', zValidator('json', propertySchema), async (c) => {
  const b = c.req.valid('json')
  if (b.ownerId && !await first(db.select({ id: owners.id }).from(owners).where(eq(owners.id, b.ownerId)))) return c.json({ error: 'Proprietário não encontrado' }, 400)
  const row = (await first(db.insert(properties).values({ ...b, ref: await newRef(), slug: slugify(b.slug || b.title) || 'imovel', createdAt: now(), updatedAt: now() }).returning()))
  return c.json(row, 201)
})
admin.put('/properties/:id', zValidator('json', propertySchema), async (c) => {
  const b = c.req.valid('json'), id = Number(c.req.param('id'))
  if (b.ownerId && !await first(db.select({ id: owners.id }).from(owners).where(eq(owners.id, b.ownerId)))) return c.json({ error: 'Proprietário não encontrado' }, 400)
  const cur = (await first(db.select().from(properties).where(eq(properties.id, id))))
  if (!cur) return c.json({ error: 'Não encontrado' }, 404)
  // o slug só muda se o editor pedir; a URL pública continua válida pelo código (ref)
  const row = (await first(db.update(properties).set({ ...b, slug: slugify(b.slug || cur.slug) || cur.slug, updatedAt: now() }).where(eq(properties.id, id)).returning()))
  return c.json(row)
})
admin.delete('/properties/:id', async (c) => { await db.delete(properties).where(eq(properties.id, Number(c.req.param('id')))); return c.json({ ok: true }) })

const blockSchema = z.object({ id: z.string(), type: z.string() }).passthrough()
const pageSchema = z.object({
  slug: z.string().trim().min(1).max(80).transform(slugify),
  title: z.string().trim().min(1).max(160),
  seoTitle: z.string().max(160).default(''),
  seoDescription: z.string().max(320).default(''),
  blocks: z.array(blockSchema).max(60).default([]),
  published: z.boolean().default(true),
  menuGroup: z.string().trim().max(60).nullable().optional(),
  menuLabel: z.string().trim().max(60).nullable().optional(),
  sortOrder: z.number().int().default(100),
})
const slugOk = (s: string) => s && !RESERVED.includes(s)

admin.get('/pages', async (c) => c.json((await db.select().from(pages).orderBy(asc(pages.sortOrder), asc(pages.title)))))
admin.get('/pages/:id', async (c) => {
  const p = (await first(db.select().from(pages).where(eq(pages.id, Number(c.req.param('id'))))))
  return p ? c.json(p) : c.json({ error: 'Não encontrado' }, 404)
})
admin.post('/pages', zValidator('json', pageSchema), async (c) => {
  const b = c.req.valid('json')
  if (!slugOk(b.slug) && b.slug !== 'home') return c.json({ error: 'Esse endereço é reservado pelo sistema' }, 400)
  if ((await first(db.select().from(pages).where(eq(pages.slug, b.slug))))) return c.json({ error: 'Já existe uma página com esse endereço' }, 409)
  return c.json((await first(db.insert(pages).values({ ...b, updatedAt: now() }).returning())), 201)
})
admin.put('/pages/:id', zValidator('json', pageSchema), async (c) => {
  const b = c.req.valid('json'), id = Number(c.req.param('id'))
  const cur = (await first(db.select().from(pages).where(eq(pages.id, id))))
  if (!cur) return c.json({ error: 'Não encontrado' }, 404)
  if (cur.slug === 'home') b.slug = 'home'
  else if (!slugOk(b.slug)) return c.json({ error: 'Esse endereço é reservado pelo sistema' }, 400)
  const dup = (await first(db.select().from(pages).where(eq(pages.slug, b.slug))))
  if (dup && dup.id !== id) return c.json({ error: 'Já existe uma página com esse endereço' }, 409)
  return c.json((await first(db.update(pages).set({ ...b, updatedAt: now() }).where(eq(pages.id, id)).returning())))
})
admin.delete('/pages/:id', async (c) => {
  const p = (await first(db.select().from(pages).where(eq(pages.id, Number(c.req.param('id'))))))
  if (p?.slug === 'home') return c.json({ error: 'A página inicial não pode ser excluída' }, 400)
  await db.delete(pages).where(eq(pages.id, Number(c.req.param('id'))))
  return c.json({ ok: true })
})

admin.get('/leads', async (c) => {
  const q = c.req.query()
  const w: (SQL | undefined)[] = []
  if (q.status) w.push(eq(leads.status, q.status))
  if (q.type) w.push(eq(leads.type, q.type))
  const where = w.length ? and(...w) : undefined
  const page = Math.max(Number(q.page) || 1, 1), size = 25
  const total = (await first(db.select({ n: sql<number>`count(*)::int` }).from(leads).where(where)))!.n
  const items = await db.select({ lead: leads, property: { title: properties.title, ref: properties.ref, slug: properties.slug } })
    .from(leads).leftJoin(properties, eq(leads.propertyId, properties.id)).where(where).orderBy(desc(leads.createdAt)).limit(size).offset((page - 1) * size)
  return c.json({ items, total, page, pages: Math.max(Math.ceil(total / size), 1) })
})
admin.patch('/leads/:id', zValidator('json', z.object({ status: z.enum(['novo', 'em_atendimento', 'fechado', 'descartado']).optional(), notes: z.string().max(4000).optional() })), async (c) => {
  const row = (await first(db.update(leads).set(c.req.valid('json')).where(eq(leads.id, Number(c.req.param('id')))).returning()))
  return row ? c.json(row) : c.json({ error: 'Não encontrado' }, 404)
})
admin.delete('/leads/:id', async (c) => { await db.delete(leads).where(eq(leads.id, Number(c.req.param('id')))); return c.json({ ok: true }) })

admin.get('/settings', async (c) => c.json((await getSite())))
admin.put('/settings', zValidator('json', z.record(z.string().max(1000))), async (c) => {
  const value = { ...(await getSite()), ...c.req.valid('json') }
  await db.insert(settings).values({ key: 'site', value }).onConflictDoUpdate({ target: settings.key, set: { value } })
  return c.json(value)
})

const ALLOWED: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }
admin.post('/upload', async (c) => {
  const body = await c.req.parseBody()
  const f = body['file']
  if (!(f instanceof File)) return c.json({ error: 'Envie um arquivo' }, 400)
  const ext = ALLOWED[f.type]
  if (!ext) return c.json({ error: 'Use JPG, PNG ou WebP' }, 400)
  if (f.size > 8 * 1024 * 1024) return c.json({ error: 'Máximo de 8 MB por imagem' }, 400)
  const name = `${randomUUID()}${ext}`
  // limita a 1600px de largura (fotos de celular costumam ter 4000px+)
  const buf = await sharp(Buffer.from(await f.arrayBuffer())).rotate().resize({ width: 1600, withoutEnlargement: true }).toBuffer()
  writeFileSync(join(UPLOAD_DIR, name), buf)
  return c.json({ url: `/uploads/${name}` })
})
app.route('/api/admin', admin)
app.all('/api/*', (c) => c.json({ error: 'Rota não encontrada' }, 404))

/* ---------------- front (produção) ---------------- */
const DIST = resolve(process.cwd(), '../web/dist')
app.use('*', async (c, next) => {
  if (extname(c.req.path)) return serveStatic({ root: '../web/dist' })(c, next)
  await next()
})
app.get('*', async (c) => {
  const index = join(DIST, 'index.html')
  if (!existsSync(index)) return c.text('Front-end não compilado. Rode "npm run build" ou use o Vite em desenvolvimento.', 404)
  return c.html(await injectSeo(readFileSync(index, 'utf-8'), c.req.path))
})

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port }, () => console.log(`API em http://localhost:${port}`))
