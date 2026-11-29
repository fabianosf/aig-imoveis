import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Clock, MapPin, MessageCircle, Phone } from 'lucide-react'
import { api, qs, type Block, type Paged, type Property } from '@/lib/api'
import { useSite } from '@/lib/hooks'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/form'
import { cn } from '@/lib/utils'
import { PropertyCard } from './PropertyCard'
import { SearchBar } from './SearchBar'
import { Reveal } from './Reveal'
import { LeadForm } from './LeadForm'

const Paragraphs = ({ text, className }: { text: string; className?: string }) => (
  <div className={cn('grid gap-4 leading-relaxed text-muted-foreground', className)}>
    {String(text ?? '').split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
  </div>
)

function Hero({ b, h1 }: { b: Block; h1: boolean }) {
  const nav = useNavigate()
  const H = h1 ? 'h1' : 'h2'
  const image = b.image || '/aig-hero.webp'
  return (
    <section className="relative bg-ink text-white" style={{ backgroundImage: `linear-gradient(180deg,rgba(17,19,24,.55) 0%,rgba(17,19,24,.35) 40%,rgba(17,19,24,.85) 100%), url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="mx-auto max-w-7xl px-4 py-16 md:min-h-[34rem] md:py-28 md:flex md:flex-col md:justify-end">
        <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-white/90 ring-1 ring-white/20 backdrop-blur"><span className="size-1.5 rounded-full bg-primary" />Região dos Lagos · RJ</p>
        <H className="max-w-3xl text-4xl font-extrabold leading-[1.05] md:text-6xl">{b.title}</H>
        {b.subtitle && <p className="mt-4 max-w-xl text-lg text-white/80">{b.subtitle}</p>}
        {b.showSearch && (
          <div className="mt-10 max-w-6xl">
            <SearchBar initial={{ city: b.city }} onSearch={(v) => nav('/busca-de-imoveis' + qs(v as any))} />
          </div>
        )}
      </motion.div>
    </section>
  )
}

function Properties({ b }: { b: Block }) {
  const params = { launch: b.mode === 'launch' ? '1' : undefined, featured: b.mode === 'featured' ? '1' : undefined, city: b.city, neighborhood: b.neighborhood, pageSize: b.limit ?? 6 }
  const { data, isError } = useQuery({ queryKey: ['block-props', b.id, params], queryFn: () => api<Paged<Property>>('/api/properties' + qs(params)) })
  if (isError) return <section className="mx-auto max-w-7xl px-4 py-8 text-muted-foreground">Não foi possível carregar os imóveis. Tente novamente mais tarde.</section>
  if (!data) return null
  if (!data.items.length) return (
    <section className="mx-auto max-w-7xl px-4 py-14">
      <div className="grid justify-items-center gap-3 rounded-3xl bg-secondary px-6 py-16 text-center">
        <h2 className="text-xl font-bold">{b.title}</h2>
        <p className="max-w-md text-muted-foreground">Estamos preparando novos imóveis para esta seleção. Fale com a gente e receba as oportunidades em primeira mão.</p>
        <Link to="/contatos" className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-2">Falar com um corretor</Link>
      </div>
    </section>
  )
  return (
    <section className="mx-auto max-w-7xl px-4 py-14">
      <div className="mb-8 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold md:text-4xl">{b.title}</h2>
        {b.linkHref && <Link to={b.linkHref} className="shrink-0 rounded-full border px-4 py-2 text-sm font-semibold hover:bg-secondary">{b.linkLabel ?? 'Ver todos'} →</Link>}
      </div>
      <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((p, i) => <Reveal key={p.id} delay={(i % 3) * 0.08}><PropertyCard p={p} /></Reveal>)}</div>
    </section>
  )
}

function ContactInfo({ b, h1 }: { b: Block; h1: boolean }) {
  const { data } = useSite()
  const s = data?.site
  const H = h1 ? 'h1' : 'h2'
  if (!s) return null
  const row = (Icon: typeof Phone, label: string, body: React.ReactNode) => (
    <div className="flex gap-3"><Icon className="mt-1 size-5 shrink-0 text-primary" /><div><p className="font-bold">{label}</p><div className="text-muted-foreground">{body}</div></div></div>
  )
  // sem link de incorporação cadastrado, o mapa é gerado a partir do endereço
  const mapSrc = s.mapsEmbedUrl?.startsWith('https://www.google.com/maps/embed') ? s.mapsEmbedUrl : s.address ? `https://www.google.com/maps?q=${encodeURIComponent(s.address)}&output=embed` : ''
  return (
    <section className="mx-auto max-w-7xl px-4 py-12">
      <H className="mb-8 text-3xl font-extrabold">{b.title}</H>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="grid content-start gap-5">
          {row(MapPin, 'Endereço', s.address)}
          {row(Phone, 'Telefone', <a href={`tel:${s.phone.replace(/\D/g, '')}`} className="hover:text-primary">{s.phone}</a>)}
          {row(MessageCircle, 'WhatsApp', <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noreferrer" className="hover:text-primary">{s.whatsappLabel}</a>)}
          {row(Clock, 'Horário', s.hours)}
        </div>
        {mapSrc && <iframe title="Localização" src={mapSrc} loading="lazy" className="h-80 w-full rounded-3xl border" />}
      </div>
    </section>
  )
}

function PageHeader({ title }: { title: string }) {
  return (
    <header className="bg-ink text-white" style={{ backgroundImage: 'linear-gradient(90deg,rgba(17,19,24,.97),rgba(17,19,24,.88)), url(/aig-hero.webp)', backgroundSize: 'cover', backgroundPosition: 'center' }}>
      <div className="mx-auto max-w-7xl px-4 py-14 md:py-20">
        <span className="mb-4 block h-1 w-12 rounded-full bg-primary" />
        <h1 className="text-3xl font-extrabold tracking-tight md:text-5xl">{title}</h1>
      </div>
    </header>
  )
}

export function BlockRenderer({ blocks, title }: { blocks: Block[]; title?: string }) {
  const { data } = useSite()
  const heroIndex = blocks.findIndex((b) => b.type === 'hero')
  const withHeader = heroIndex < 0 && !!title
  const h1Index = withHeader ? -1 : Math.max(heroIndex, 0)
  return (
    <>
      {withHeader && <PageHeader title={title!} />}
      {blocks.map((b, i) => {
        const el = renderBlock(b, i === h1Index, data)
        return b.type === 'hero' || b.type === 'properties' ? el : <Reveal key={b.id}>{el}</Reveal>
      })}
    </>
  )
}

function renderBlock(b: Block, h1: boolean, data: ReturnType<typeof useSite>['data']) {
  const H = h1 ? 'h1' : 'h2'
  switch (b.type) {
  case 'hero': return <Hero key={b.id} b={b} h1={h1} />
  case 'properties': return <Properties key={b.id} b={b} />
  case 'text': return (
    <section key={b.id} className={cn('mx-auto px-4 py-12 md:py-16', b.image ? 'grid max-w-7xl items-center gap-8 md:grid-cols-2 md:gap-14' : 'max-w-4xl')}>
      <div>
        <H className="mb-5 text-2xl font-extrabold md:text-3xl">{b.title}</H>
        <Paragraphs text={b.body} />
      </div>
      {b.image && <img src={b.image} alt={b.imageAlt || ''} loading="lazy" className="h-80 w-full rounded-3xl object-cover md:h-[28rem]" />}
    </section>
  )
  case 'cities': {
    const cities = data?.menu.find((g) => g.group === 'Cidades Atendidas')?.items ?? []
    return (
      <section key={b.id} className="mx-auto max-w-7xl px-4 py-12">
        <H className="mb-6 text-2xl font-extrabold md:text-3xl">{b.title}</H>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cities.map((c) => (
            <Link key={c.href} to={c.href} className="group flex items-center justify-between rounded-2xl bg-secondary p-6 text-lg font-bold transition hover:bg-ink hover:text-white">{c.label}<ArrowRight className="size-5 text-primary transition group-hover:translate-x-1" /></Link>
          ))}
        </div>
      </section>
    )
  }
  case 'cta': return (
    <section key={b.id} className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-12 text-white md:flex-row md:items-center md:px-14">
        <div><H className="text-2xl font-extrabold">{b.title}</H><p className="mt-1 max-w-2xl text-white/90">{b.text}</p></div>
        {b.buttonHref && <Link to={b.buttonHref} className={cn(buttonVariants({ size: 'lg' }), 'rounded-full')}>{b.buttonLabel}</Link>}
      </div>
    </section>
  )
  case 'form': return (
    <section key={b.id} className="mx-auto max-w-3xl px-4 py-12">
      <H className="text-3xl font-extrabold">{b.title}</H>
      {b.subtitle && <p className="mb-6 mt-2 text-muted-foreground">{b.subtitle}</p>}
      <Card className="p-6"><LeadForm type={b.formType ?? 'contato'} /></Card>
    </section>
  )
  case 'contact_info': return <ContactInfo key={b.id} b={b} h1={h1} />
  default: return null
  }
}
