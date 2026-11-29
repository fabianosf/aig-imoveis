import { and, eq } from 'drizzle-orm'
import { db, first, pages, properties, settings, DEFAULT_SITE } from './db.js'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/$/, '')

const STATIC: Record<string, [string, string]> = {
  '/busca-de-imoveis': ['Encontre imóveis à venda em Iguaba Grande', 'Busque casas, terrenos e apartamentos por cidade, bairro, tipo e valor.'],
  '/venda': ['Imóveis para venda', 'Confira os imóveis à venda na Região dos Lagos.'],
  '/imoveis': ['Imóveis disponíveis', 'Confira os imóveis disponíveis na Região dos Lagos.'],
  '/favoritos': ['Meus imóveis favoritos', 'Seus imóveis favoritos.'],
  '/lancamentos': ['Lançamentos de imóveis', 'Conheça os lançamentos de imóveis na Região dos Lagos.'],
}

export async function getSite() {
  const row = await first(db.select().from(settings).where(eq(settings.key, 'site')))
  return { ...DEFAULT_SITE, ...(row?.value ?? {}) } as typeof DEFAULT_SITE
}

export async function injectSeo(html: string, pathname: string) {
  const site = await getSite()
  let title = site.name, description = site.footerText, image = '', jsonLd: unknown = null, noindex = false

  const prop = pathname.match(/^\/detalhes-do-imovel\/[^/]+\/([^/]+)\/?$/)
  if (prop) {
    const p = await first(db.select().from(properties).where(and(eq(properties.ref, prop[1]), eq(properties.published, true))))
    if (p) {
      title = `${p.title}${p.city ? ' em ' + p.city : ''}`
      description = (p.description || `${p.title}. Fale com a ${site.name}.`).replace(/\s+/g, ' ').slice(0, 160)
      image = p.photos[0] ?? ''
      jsonLd = {
        '@context': 'https://schema.org', '@type': 'RealEstateListing', name: p.title, description,
        url: SITE_URL + pathname, image: p.photos.map((u) => (u.startsWith('http') ? u : SITE_URL + u)),
        ...(p.price ? { offers: { '@type': 'Offer', price: p.price, priceCurrency: 'BRL', availability: `https://schema.org/${p.availability === 'vendido' ? 'SoldOut' : p.availability === 'reservado' ? 'OutOfStock' : 'InStock'}` } } : {}),
        ...(p.city ? { address: { '@type': 'PostalAddress', addressLocality: p.city, addressRegion: 'RJ', addressCountry: 'BR' } } : {}),
      }
    } else noindex = true
  } else if (STATIC[pathname.replace(/\/$/, '')]) {
    ;[title, description] = STATIC[pathname.replace(/\/$/, '')]
    if (pathname.startsWith('/favoritos')) noindex = true
  } else if (!pathname.startsWith('/admin') && !pathname.startsWith('/imoveis/')) {
    const slug = pathname === '/' ? 'home' : pathname.replace(/^\/|\/$/g, '')
    const pg = await first(db.select().from(pages).where(and(eq(pages.slug, slug), eq(pages.published, true))))
    if (pg) { title = pg.seoTitle || pg.title; description = pg.seoDescription || description } else noindex = true
  } else if (pathname.startsWith('/admin')) noindex = true

  const full = title.toLowerCase().includes(site.name.toLowerCase()) ? title : `${title} | ${site.name}`
  const tags = [
    `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${esc(SITE_URL + pathname)}">`,
    `<meta property="og:title" content="${esc(full)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:type" content="website">`,
    image ? `<meta property="og:image" content="${esc(image.startsWith('http') ? image : SITE_URL + image)}">` : '',
    noindex ? '<meta name="robots" content="noindex">' : '',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '',
  ].join('\n')
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(full)}</title>`).replace('<!--seo-->', tags)
}
