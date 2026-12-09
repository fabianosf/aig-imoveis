import { resolve } from 'node:path'
import bcrypt from 'bcryptjs'
import { existsSync, readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { db, first, pool, now, users, pages, properties, settings, DEFAULT_SITE, type Block } from './db.js'

// destaques e lançamentos da home do site antigo (refs do eGO)
const FEATURED_REFS = ['25748246', '26943709', '26455685']
const LAUNCH_REFS = ['26397837', '23195543', '21031261']

const b = (type: string, data: Record<string, unknown>, i: number): Block => ({ id: `${type}-${i}`, type, ...data })

const VISAO = [
  'Somos uma empresa do setor imobiliário que atua no mercado de vendas de imóveis há mais de 10 anos.',
  'Com um padrão de seriedade na prestação de serviços imobiliários, procura realizar bons negócios com eficiência, proporcionando assim tranquilidade aos seus clientes. Criada originalmente para vender imóveis à medida das necessidades dos nossos clientes, ao longo dos anos tem ampliado a sua atuação por toda a região.',
  'A nossa equipe é formada por profissionais experientes, com vasto conhecimento para sugerir as melhores alternativas. Além disso, dispomos de um sistema totalmente informatizado, o que permite maior agilidade na pesquisa e na adequação do perfil do imóvel às solicitações do cliente.',
].join('\n\n')

const CTA = (i: number) => b('cta', {
  title: 'Venda seu imóvel!',
  text: 'Fale conosco. O seu imóvel será comercializado pelos melhores profissionais do setor imobiliário.',
  buttonLabel: 'Anunciar meu imóvel', buttonHref: '/captacao-do-imovel',
}, i)

type Seed = { slug: string; title: string; seoTitle: string; seoDescription: string; blocks: Block[]; menuGroup?: string; menuLabel?: string; sortOrder: number }

const CITIES: [string, string][] = [
  ['iguaba-grande', 'Iguaba Grande'], ['sao-pedro-da-aldeia', 'São Pedro da Aldeia'], ['araruama', 'Araruama'],
  ['armacao-de-buzios', 'Armação de Búzios'], ['cabo-frio', 'Cabo Frio'], ['arraial-do-cabo', 'Arraial do Cabo'],
]

const PAGES: Seed[] = [
  {
    slug: 'home', title: 'Início', sortOrder: 0,
    seoTitle: 'Imobiliária em Iguaba Grande | AIG IMÓVEIS',
    seoDescription: 'Especialistas em compra e venda de casas, terrenos e apartamentos na Região dos Lagos. Encontre seu imóvel ideal com quem entende do mercado.',
    blocks: [
      b('hero', { title: 'Especialista em Negócios imobiliários', subtitle: 'Encontre aqui o seu imóvel do sonho.', image: '/aig-hero.webp', showSearch: true }, 1),
      b('properties', { title: 'Imóveis em destaque', mode: 'featured', limit: 3, linkLabel: 'Ver todos os imóveis', linkHref: '/busca-de-imoveis' }, 5),
      b('properties', { title: 'Lançamento de imóveis em nossa região', mode: 'launch', limit: 6, linkLabel: 'Ver todos os lançamentos', linkHref: '/lancamentos' }, 2),
      b('properties', { title: 'Imóveis à venda', mode: 'latest', limit: 8, linkLabel: 'Ver todos', linkHref: '/venda' }, 6),
      b('text', { title: 'A nossa visão', body: VISAO, image: '/aig-fachada.webp', imageAlt: 'Fachada da AIG Imóveis' }, 3),
      CTA(4),
    ],
  },
  {
    slug: 'quem-somos', title: 'Quem somos', menuGroup: 'Contatos', sortOrder: 20,
    seoTitle: 'Sobre a AIG IMÓVEIS | A sua imobiliária em Iguaba Grande',
    seoDescription: 'Saiba mais sobre a AIG IMÓVEIS. Tradição, confiança e atendimento personalizado na venda de imóveis em Iguaba Grande e Região dos Lagos.',
    blocks: [
      b('text', {
        title: 'Conheça a AIG IMÓVEIS',
        image: '/aig-fachada.webp', imageAlt: 'Fachada da AIG Imóveis',
        body: [
          'A AIG Imóveis é uma empresa do ramo de serviços imobiliários que atua no mercado de vendas de imóveis há 18 anos.',
          'Com um padrão de seriedade na prestação de serviços imobiliários, procura realizar bons negócios e administrar com eficiência, proporcionando assim tranquilidade a seus clientes.',
          'Criada originalmente para vender imóveis residenciais e comerciais, ao longo dos anos a AIG Imóveis ampliou sua atuação para outros segmentos do mercado, incluindo locação de imóveis residenciais e comerciais.',
          'Nosso quadro de funcionários é formado por profissionais experientes, com vasto conhecimento para sugerir as melhores alternativas. Além disso, os corretores têm à disposição um sistema totalmente informatizado, o que permite maior agilidade na busca e na adequação do perfil do imóvel às solicitações do cliente.',
          'Apoiada pelo profissionalismo e seriedade, a AIG Imóveis está colocada na posição de melhor imobiliária de Iguaba Grande-RJ.',
        ].join('\n\n'),
      }, 1),
      CTA(2),
    ],
  },
  {
    slug: 'contatos', title: 'Contatos', menuGroup: 'Contatos', menuLabel: 'Fale conosco', sortOrder: 10,
    seoTitle: 'Fale com a AIG IMÓVEIS | Contato',
    seoDescription: 'Entre em contato com a AIG IMÓVEIS. Tire dúvidas, agende visitas e envie sua proposta para imóveis em Iguaba Grande.',
    blocks: [
      b('contact_info', { title: 'Entre em contato conosco' }, 1),
      b('form', { title: 'Envie uma mensagem', subtitle: 'Respondemos o mais rápido possível.', formType: 'contato' }, 2),
    ],
  },
  {
    slug: 'busco-imovel', title: 'Busco imóvel', menuGroup: 'Contatos', sortOrder: 30,
    seoTitle: 'Quero comprar um imóvel em Iguaba | AIG IMÓVEIS',
    seoDescription: 'Informe o que você procura e nós encontramos o imóvel ideal para você em Iguaba Grande. Atendimento personalizado e sem compromisso.',
    blocks: [b('form', { title: 'Busco imóvel', subtitle: 'Encontre o imóvel ideal com a AIG. Conte o que você procura e nós buscamos para você.', formType: 'busco' }, 1)],
  },
  {
    slug: 'captacao-do-imovel', title: 'Captação do imóvel', menuLabel: 'Anuncie seu imóvel', menuGroup: 'Contatos', sortOrder: 40,
    seoTitle: 'Cadastre seu imóvel para venda | AIG IMÓVEIS',
    seoDescription: 'Tem um imóvel em Iguaba Grande e deseja vender? Cadastre com a AIG IMÓVEIS e conte com avaliação gratuita e divulgação profissional.',
    blocks: [b('form', { title: 'Anuncie seu imóvel com a gente', subtitle: 'Preencha os dados do imóvel e um corretor entrará em contato.', formType: 'captacao' }, 1)],
  },
  {
    slug: 'recrutamento', title: 'Recrutamento', menuGroup: 'Contatos', sortOrder: 50,
    seoTitle: 'Trabalhe com a AIG IMÓVEIS',
    seoDescription: 'Faça parte da nossa equipe! Buscamos corretores e talentos apaixonados pelo mercado imobiliário em Iguaba Grande.',
    blocks: [b('form', { title: 'Faça parte do time AIG IMÓVEIS', subtitle: 'Envie seus dados e o link do seu currículo.', formType: 'recrutamento' }, 1)],
  },
  {
    slug: 'cidades-atendidas', title: 'Cidades atendidas', sortOrder: 60,
    seoTitle: 'Cidades atendidas | AIG IMÓVEIS',
    seoDescription: 'Imóveis à venda em Iguaba Grande, São Pedro da Aldeia, Araruama, Armação de Búzios, Cabo Frio e Arraial do Cabo.',
    blocks: [b('cities', { title: 'Cidades atendidas pela AIG IMÓVEIS' }, 1), CTA(2)],
  },
  {
    slug: 'politica-de-cookies', title: 'Política de cookies', sortOrder: 900,
    seoTitle: 'Política de cookies | AIG IMÓVEIS', seoDescription: 'Saiba como utilizamos cookies em nosso site.',
    blocks: [b('text', {
      title: 'Política de cookies',
      body: 'Este site utiliza cookies para lembrar suas preferências (como os imóveis favoritos). Você pode limpar ou bloquear cookies nas configurações do seu navegador.\n\nTEXTO PROVISÓRIO: revisar com a AIG Imóveis antes de publicar.',
    }, 1)],
  },
  ...CITIES.map(([slug, city], i): Seed => ({
    slug, title: city, menuGroup: 'Cidades Atendidas', sortOrder: 100 + i,
    seoTitle: `Imobiliária em ${city} | AIG IMÓVEIS`,
    seoDescription: `Especialistas em compra e venda de casas, terrenos e apartamentos em ${city}. Encontre seu imóvel ideal com quem entende do mercado.`,
    blocks: [
      b('hero', { title: `A sua imobiliária em ${city}!`, subtitle: `Encontre aqui o seu imóvel à venda em ${city}.`, showSearch: true, city }, 1),
      b('properties', { title: `Imóveis à venda em ${city}`, mode: 'latest', city, limit: 6, linkLabel: `Ver todos em ${city}`, linkHref: `/busca-de-imoveis?city=${encodeURIComponent(city)}` }, 2),
      b('text', { title: `A AIG IMÓVEIS é o melhor lugar para você que quer comprar imóveis em ${city}`, body: VISAO }, 3),
      CTA(4),
    ],
  })),
]

async function main() {
  // admin
  const email = (process.env.ADMIN_EMAIL ?? '').toLowerCase()
  const pass = process.env.ADMIN_PASSWORD ?? ''
  if (email && pass && !(await first(db.select().from(users).where(eq(users.email, email))))) {
    if (pass.length < 12 || Buffer.byteLength(pass) > 72 || /troque|change.me/i.test(pass)) {
      throw new Error('Defina uma senha provisória única para ADMIN_PASSWORD, entre 12 caracteres e 72 bytes')
    }
    await db.insert(users).values({ email, name: 'Administrador', passwordHash: await bcrypt.hash(pass, 12) })
    console.log('Admin criado:', email)
  }
  // configurações
  if (!(await first(db.select().from(settings).where(eq(settings.key, 'site'))))) await db.insert(settings).values({ key: 'site', value: DEFAULT_SITE })
  // páginas (não sobrescreve o que o dono já editou)
  let np = 0
  for (const p of PAGES) {
    if (await first(db.select().from(pages).where(eq(pages.slug, p.slug)))) continue
    await db.insert(pages).values({ ...p, menuGroup: p.menuGroup ?? null, menuLabel: p.menuLabel ?? null, published: true, updatedAt: now() }); np++
  }
  // imóveis importados do sitemap do site antigo (sem preço/fotos: completar pelo painel)
  if (process.env.SEED_LEGACY_CATALOG !== '1') {
    console.log(`Seed ok: ${np} páginas novas.`)
    return
  }
  const uploadDir = resolve(process.env.UPLOAD_DIR ?? './uploads')
  const photoExists = (url: string) => {
    const path = url.match(/^\/uploads\/([\w/-]+\.(jpg|jpeg|png|webp))$/i)?.[1]
    return Boolean(path && existsSync(resolve(uploadDir, path)))
  }
  const list = JSON.parse(readFileSync(new URL('../seed/properties-slugs.json', import.meta.url), 'utf-8')) as { ref: string; slug: string; title: string; type: string; city: string | null; bedrooms: number | null }[]
  // preço, descrição, bairro e foto principal coletados do site antigo (script_aig/scrape_properties.py)
  type Scraped = { description?: string; price?: number | null; neighborhood?: string; city?: string; photo?: string }
  const dataUrl = new URL('../seed/properties-data.json', import.meta.url)
  const scraped: Record<string, Scraped> = existsSync(dataUrl) ? JSON.parse(readFileSync(dataUrl, 'utf-8')) : {}
  type Gallery = { bedrooms?: number | null; bathrooms?: number | null; parking?: number | null; areaBuilt?: number | null; areaLand?: number | null; features?: string[]; photos?: string[] }
  const galleryUrl = new URL('../seed/properties-gallery.json', import.meta.url)
  const gallery: Record<string, Gallery> = existsSync(galleryUrl) ? JSON.parse(readFileSync(galleryUrl, 'utf-8')) : {}
  let ni = 0, nu = 0
  for (const p of list) {
    const s = scraped[p.ref] ?? {}
    const g = gallery[p.ref] ?? {}
    const photos = [...new Set([...(g.photos ?? []), s.photo ?? `/uploads/imoveis/${p.ref}.jpg`])].filter(photoExists)
    const existing = await first(db.select().from(properties).where(eq(properties.ref, p.ref)))
    if (existing) {
      // só completa campos vazios, nunca sobrescreve o que o dono editou no painel
      const patch: Partial<typeof existing> = {}
      // a galeria completa só substitui a lista se ainda for a foto única importada
      const cover = existing.photos[0]
      if (!cover || (cover.startsWith('/uploads/imoveis/') && !photoExists(cover))) {
        const available = existing.photos.find(photoExists) ?? photos[0]
        if (available) patch.photos = [...new Set([available, ...existing.photos, ...photos])]
      } else if (photos.length > existing.photos.length && existing.photos.length <= 1 && (!existing.photos[0] || existing.photos[0] === s.photo)) patch.photos = photos
      for (const k of ['bedrooms', 'bathrooms', 'parking', 'areaBuilt', 'areaLand'] as const) if (existing[k] == null && g[k]) patch[k] = g[k]
      if (!existing.features.length && g.features?.length) patch.features = g.features
      if (existing.price == null && s.price) patch.price = s.price
      if (!existing.description && s.description) patch.description = s.description
      if (!existing.neighborhood && s.neighborhood) patch.neighborhood = s.neighborhood
      if (!existing.city && s.city) patch.city = s.city
      if (Object.keys(patch).length) { await db.update(properties).set({ ...patch, updatedAt: now() }).where(eq(properties.id, existing.id)); nu++ }
      continue
    }
    const complete = photos.length > 0 && Boolean(s.price)
    await db.insert(properties).values({
      ...p, city: p.city ?? s.city ?? null, neighborhood: s.neighborhood ?? null, price: s.price ?? null,
      description: s.description ?? '', photos, purpose: 'venda',
      bedrooms: g.bedrooms ?? p.bedrooms, bathrooms: g.bathrooms ?? null, parking: g.parking ?? null, areaBuilt: g.areaBuilt ?? null, areaLand: g.areaLand ?? null, features: g.features ?? [],
      featured: FEATURED_REFS.includes(p.ref), launch: LAUNCH_REFS.includes(p.ref),
      published: complete, createdAt: now(), updatedAt: now(),
    }); ni++
  }
  console.log(`Seed ok: ${np} páginas novas, ${ni} imóveis novos, ${nu} imóveis completados.`)
}
main().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1) })
