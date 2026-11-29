import { useSearchParams, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, qs, type Paged, type Property } from '@/lib/api'
import { slugify, useTitle } from '@/lib/hooks'
import { PropertyCard } from '@/components/site/PropertyCard'
import { SearchBar } from '@/components/site/SearchBar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/form'

const ALIASES: Record<string, string> = { 'armacao-dos-buzios': 'Armação de Búzios' }

export default function Search({ launch = false, title = 'Busque seu imóvel' }: { launch?: boolean; title?: string }) {
  const [sp, setSp] = useSearchParams()
  const { filter } = useParams()
  const { data: facets } = useQuery({ queryKey: ['facets'], queryFn: () => api<{ cities: string[]; types: string[] }>('/api/properties/facets') })

  // /imoveis/:filtro aceita cidade ou tipo (URLs do site antigo)
  const fromPath: Record<string, string> = {}
  if (filter) {
    const city = ALIASES[filter] ?? facets?.cities.find((c) => slugify(c) === filter)
    if (city) fromPath.city = city
    else if (facets?.types.includes(filter)) fromPath.type = filter
  }
  const f = { purpose: 'venda', ...fromPath, ...Object.fromEntries(sp) } as Record<string, string>
  const page = Number(f.page) || 1
  const query = { ...f, page, launch: launch ? '1' : undefined }
  const { data, isFetching } = useQuery({ queryKey: ['search', query], queryFn: () => api<Paged<Property>>('/api/properties' + qs(query as any)), placeholderData: (p) => p })

  useTitle(launch ? 'Lançamentos de imóveis' : f.city ? `Imóveis à venda em ${f.city}` : title)
  const update = (patch: Record<string, string | undefined>) => setSp(Object.fromEntries(Object.entries({ ...f, ...patch }).filter(([, v]) => v)) as any)

  return (
    <>
      <section className="bg-ink pb-10 pt-10 text-white">
        <div className="mx-auto max-w-7xl px-4">
          <h1 className="mb-5 text-3xl font-extrabold">{launch ? 'Lançamentos' : f.city ? `Imóveis em ${f.city}` : title}</h1>
          <SearchBar key={JSON.stringify(f)} initial={f} onSearch={(v) => update({ ...v, page: undefined })} dark />
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground">{data ? `${data.total} imóve${data.total === 1 ? 'l encontrado' : 'is encontrados'}` : 'Buscando…'}</p>
          <Select aria-label="Ordenar" className="w-52" value={f.sort ?? ''} onChange={(e) => update({ sort: e.target.value || undefined, page: undefined })}>
            <option value="">Mais recentes</option>
            <option value="price_asc">Menor preço</option>
            <option value="price_desc">Maior preço</option>
          </Select>
        </div>
        <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${isFetching ? 'opacity-70' : ''}`}>
          {data?.items.map((p) => <PropertyCard key={p.id} p={p} />)}
        </div>
        {data && data.items.length === 0 && (
          <div className="grid justify-items-center gap-3 py-16 text-center">
            <p className="text-lg font-bold">Nenhum imóvel encontrado com esses filtros.</p>
            <p className="text-muted-foreground">Ajuste a busca ou nos diga o que procura e nós encontramos para você.</p>
            <a href="/busco-imovel"><Button>Diga-nos o que busca</Button></a>
          </div>
        )}
        {data && data.pages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-3">
            <Button variant="outline" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Anterior</Button>
            <span className="text-sm text-muted-foreground">Página {page} de {data.pages}</span>
            <Button variant="outline" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) })}>Próxima</Button>
          </div>
        )}
      </section>
    </>
  )
}
