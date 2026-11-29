import { Link } from 'react-router-dom'
import { Heart, Home } from 'lucide-react'
import type { Property } from '@/lib/api'
import { brl, cn, thumb, TYPE_LABEL } from '@/lib/utils'
import { toggleFavorite, useFavorites } from '@/lib/favorites'
import { Badge } from '@/components/ui/form'

export const propertyUrl = (p: Pick<Property, 'slug' | 'ref'>) => `/detalhes-do-imovel/${p.slug}/${p.ref}`

export function Placeholder({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center bg-secondary text-muted-foreground', className)}>
      <Home className="size-10 opacity-40" />
    </div>
  )
}

export function FavoriteButton({ id, className }: { id: number; className?: string }) {
  const on = useFavorites().includes(id)
  return (
    <button
      type="button" aria-label={on ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(id) }}
      className={cn('grid size-9 place-items-center rounded-full bg-white/90 shadow hover:bg-white cursor-pointer', className)}
    >
      <Heart className={cn('size-5', on ? 'fill-primary text-primary' : 'text-ink')} />
    </button>
  )
}

export function PropertyCard({ p }: { p: Property }) {
  const specs = [
    p.bedrooms ? `${p.bedrooms} ${p.bedrooms > 1 ? 'quartos' : 'quarto'}` : null,
    p.bathrooms ? `${p.bathrooms} banh.` : null,
    p.parking ? `${p.parking} ${p.parking > 1 ? 'vagas' : 'vaga'}` : null,
    p.areaBuilt || p.areaLand ? `${p.areaBuilt ?? p.areaLand} m²` : null,
  ].filter(Boolean)
  return (
    <Link to={propertyUrl(p)} className="group grid content-start gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-secondary">
        {p.photos[0]
          ? <img src={thumb(p.photos[0], 800)} alt={p.title} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
          : <Placeholder className="size-full" />}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute left-3 top-3 flex gap-2">
          {p.availability !== 'disponivel' && <Badge>{p.availability === 'reservado' ? 'Reservado' : 'Vendido'}</Badge>}
          {p.launch && <Badge>Lançamento</Badge>}
          {p.featured && <Badge className="bg-white text-ink">Destaque</Badge>}
        </div>
        <FavoriteButton id={p.id} className="absolute right-3 top-3" />
        <p className="absolute bottom-3 left-4 text-xl font-extrabold text-white drop-shadow">{brl(p.price)}</p>
      </div>
      <div className="grid gap-1 px-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{TYPE_LABEL[p.type] ?? p.type} · {p.purpose === 'aluguel' ? 'Aluguel' : 'Venda'} · {[p.neighborhood, p.city].filter(Boolean).join(', ') || 'Região dos Lagos'}</p>
        <h3 className="line-clamp-2 font-bold leading-snug group-hover:text-primary">{p.title}</h3>
        {specs.length > 0 && <p className="text-sm text-muted-foreground">{specs.join(' · ')}</p>}
      </div>
    </Link>
  )
}
