import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bath, BedDouble, Car, ChevronLeft, ChevronRight, MessageCircle, Ruler } from 'lucide-react'
import { api, type Property } from '@/lib/api'
import { useSite, useTitle } from '@/lib/hooks'
import { brl, cn, TYPE_LABEL } from '@/lib/utils'
import { FavoriteButton, PropertyCard } from '@/components/site/PropertyCard'
import { PropertyPhoto } from '@/components/site/PropertyPhoto'
import { LeadForm } from '@/components/site/LeadForm'
import { Card } from '@/components/ui/form'
import { buttonVariants } from '@/components/ui/button'
import NotFound from './NotFound'

export default function PropertyDetail() {
  const { ref } = useParams()
  const { data: site } = useSite()
  const { data: p, isLoading, isError } = useQuery({ queryKey: ['property', ref], queryFn: () => api<Property & { similar: Property[] }>(`/api/properties/${ref}`), retry: false })
  const [i, setI] = useState(0)
  useTitle(p ? `${p.title}${p.city ? ' em ' + p.city : ''}` : undefined)
  if (isLoading) return <div className="min-h-[60vh]" />
  if (isError || !p) return <NotFound />

  const photos = p.photos
  const photoIndex = Math.min(i, Math.max(0, photos.length - 1))
  const go = (d: number) => setI((x) => (x + d + photos.length) % photos.length)
  const msg = `Olá! Tenho interesse no imóvel "${p.title}" (cód. ${p.ref}).`
  const stat = (Icon: typeof BedDouble, v: number | null, l: string) => v ? (
    <div className="grid justify-items-center gap-1 rounded-lg bg-secondary px-4 py-3"><Icon className="size-5 text-primary" /><b>{v}</b><span className="text-xs text-muted-foreground">{l}</span></div>
  ) : null

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <nav className="mb-4 text-sm text-muted-foreground"><Link to="/" className="hover:text-primary">Início</Link> / <Link to="/busca-de-imoveis" className="hover:text-primary">Imóveis</Link>{p.city && <> / <Link to={`/busca-de-imoveis?city=${encodeURIComponent(p.city)}`} className="hover:text-primary">{p.city}</Link></>}</nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-6">
          <div className="relative overflow-hidden rounded-xl bg-secondary">
            <PropertyPhoto src={photos[photoIndex]} widthHint={1280} alt={`${p.title} - foto ${photoIndex + 1}`} className="aspect-[16/10] w-full object-cover" />
            {photos.length > 1 && (<>
              <button aria-label="Anterior" onClick={() => go(-1)} className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 cursor-pointer"><ChevronLeft /></button>
              <button aria-label="Próxima" onClick={() => go(1)} className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 cursor-pointer"><ChevronRight /></button>
            </>)}
            <FavoriteButton id={p.id} className="absolute right-3 top-3" />
          </div>
          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((u, k) => <button key={u} onClick={() => setI(k)} className={`size-20 shrink-0 overflow-hidden rounded-lg border-2 cursor-pointer ${k === photoIndex ? 'border-primary' : 'border-transparent'}`}><PropertyPhoto src={u} widthHint={480} alt="" loading="lazy" className="size-full object-cover" /></button>)}
            </div>
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-primary">{TYPE_LABEL[p.type] ?? p.type} · {p.purpose === 'aluguel' ? 'Aluguel' : 'Venda'} · Cód. {p.ref}</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight">{p.title}</h1>
            {p.availability !== 'disponivel' && <p className="mt-2 font-bold text-primary">{p.availability === 'reservado' ? 'Imóvel reservado' : 'Imóvel vendido'}</p>}
            <p className="mt-1 text-muted-foreground">{[p.neighborhood, p.city, 'RJ'].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {stat(BedDouble, p.bedrooms, 'quartos')}{stat(BedDouble, p.suites, 'suítes')}{stat(Bath, p.bathrooms, 'banheiros')}{stat(Car, p.parking, 'vagas')}{stat(Ruler, p.areaBuilt ?? p.areaLand, 'm²')}
          </div>
          {p.description && (<section><h2 className="mb-3 text-xl font-bold">Descrição</h2><div className="grid gap-3 leading-relaxed text-muted-foreground">{p.description.split(/\n{2,}/).map((t, k) => <p key={k} className="whitespace-pre-line">{t}</p>)}</div></section>)}
          {p.features.length > 0 && (<section><h2 className="mb-3 text-xl font-bold">Características</h2><ul className="grid gap-2 sm:grid-cols-2">{p.features.map((f) => <li key={f} className="flex items-center gap-2 text-sm"><span className="size-2 rounded-full bg-primary" />{f}</li>)}</ul></section>)}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <Card className="grid gap-4 p-5">
            <p className="text-3xl font-extrabold">{brl(p.price)}</p>
            {site && <a href={`https://wa.me/${site.site.whatsapp}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: 'lg' }), 'bg-[#25d366] hover:bg-[#20bd5a]')}><MessageCircle className="size-5" /> Chamar no WhatsApp</a>}
            <p className="text-sm font-bold">Ou deixe seus dados</p>
            <LeadForm type="interesse" propertyId={p.id} defaultMessage={msg} submitLabel="Quero saber mais" compact />
          </Card>
        </aside>
      </div>

      {p.similar.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-6 text-2xl font-extrabold">Imóveis semelhantes em {p.city}</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{p.similar.map((s) => <PropertyCard key={s.id} p={s} />)}</div>
        </section>
      )}
    </div>
  )
}
