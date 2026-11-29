import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api } from '@/lib/api'
import { TYPE_LABEL } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/form'

export type SearchValues = { purpose?: string; type?: string; city?: string; bedrooms?: string; maxPrice?: string; q?: string }

export function SearchBar({ initial = {}, onSearch, dark = false }: { initial?: SearchValues; onSearch: (v: SearchValues) => void; dark?: boolean }) {
  const [v, setV] = useState<SearchValues>({ purpose: 'venda', ...initial })
  const { data } = useQuery({ queryKey: ['facets'], queryFn: () => api<{ cities: string[]; types: string[] }>('/api/properties/facets') })
  const set = (k: keyof SearchValues) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const tab = (val: string, label: string) => (
    <button type="button" onClick={() => setV((s) => ({ ...s, purpose: val }))}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition cursor-pointer ${v.purpose === val ? 'bg-ink text-white' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
  )
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSearch(v) }}
      className={`grid gap-3 rounded-3xl p-3 shadow-2xl ring-1 ring-black/5 sm:p-4 ${dark ? 'bg-ink-2' : 'bg-white'}`}
    >
      <div className="flex gap-1 px-1">{tab('venda', 'Comprar')}{tab('aluguel', 'Alugar')}</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_.8fr_1fr_auto]">
        <Input aria-label="Busca livre" className="h-12 border-0 bg-secondary" placeholder="Bairro, código ou palavra-chave" value={v.q ?? ''} onChange={set('q')} />
        <Select aria-label="Tipo" className="h-12 border-0 bg-secondary" value={v.type ?? ''} onChange={set('type')}>
          <option value="">Todos os tipos</option>
          {data?.types.map((t) => <option key={t} value={t}>{TYPE_LABEL[t] ?? t}</option>)}
        </Select>
        <Select aria-label="Cidade" className="h-12 border-0 bg-secondary" value={v.city ?? ''} onChange={set('city')}>
          <option value="">Todas as cidades</option>
          {data?.cities.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Select aria-label="Quartos" className="h-12 border-0 bg-secondary" value={v.bedrooms ?? ''} onChange={set('bedrooms')}>
          <option value="">Quartos</option>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}+ quartos</option>)}
        </Select>
        <Input aria-label="Preço máximo" type="number" min={0} step={10000} className="h-12 border-0 bg-secondary" placeholder="Até R$" value={v.maxPrice ?? ''} onChange={set('maxPrice')} />
        <Button type="submit" size="lg" className="h-12 rounded-xl"><Search className="size-4" /> Buscar</Button>
      </div>
    </form>
  )
}
