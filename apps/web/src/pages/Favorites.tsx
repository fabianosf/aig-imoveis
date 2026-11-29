import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { api, qs, type Paged, type Property } from '@/lib/api'
import { useFavorites } from '@/lib/favorites'
import { useTitle } from '@/lib/hooks'
import { PropertyCard } from '@/components/site/PropertyCard'

export default function Favorites() {
  useTitle('Meus imóveis favoritos')
  const ids = useFavorites()
  const { data } = useQuery({ queryKey: ['favs', ids], enabled: ids.length > 0, queryFn: () => api<Paged<Property>>('/api/properties' + qs({ ids: ids.join(','), pageSize: 48 })) })
  return (
    <section className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-extrabold">Meus imóveis favoritos</h1>
      {ids.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-3xl bg-secondary px-6 py-20 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-white shadow-sm"><Heart className="size-6 text-primary" /></span>
          <h2 className="text-xl font-bold">Nenhum favorito ainda</h2>
          <p className="max-w-md text-muted-foreground">Toque no coração em qualquer anúncio para guardar aqui os imóveis de que mais gostou.</p>
          <Link className={buttonVariants({ size: 'lg' })} to="/busca-de-imoveis">Ver imóveis</Link>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data?.items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
      )}
    </section>
  )
}
