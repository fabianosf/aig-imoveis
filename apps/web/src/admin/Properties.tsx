import { PropertyPhoto } from '@/components/site/PropertyPhoto'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react'
import { api, qs, type Paged, type Property } from '@/lib/api'
import { brl, TYPE_LABEL } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { Badge, Card, Field, Input, Select, Textarea } from '@/components/ui/form'
import { PageTitle, Pager, UploadButton } from './shared'

export function PropertiesList({ readOnly = false }: { readOnly?: boolean }) {
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [incomplete, setIncomplete] = useState(false), [page, setPage] = useState(1)
  const [purpose, setPurpose] = useState(''), [availability, setAvailability] = useState(''), [type, setType] = useState('')
  const [brokerId, setBrokerId] = useState('')
  const { data: brokers } = useQuery({ queryKey: ['crm', 'brokers'], queryFn: () => api<{ id: number; name: string }[]>('/api/admin/crm/brokers') })
  const { data, isError, isLoading } = useQuery({ queryKey: ['a-props', q, status, incomplete, page, purpose, availability, type, brokerId], queryFn: () => api<Paged<Property>>('/api/admin/properties' + qs({ q, status, purpose, availability, type, brokerId, incomplete: incomplete ? 1 : undefined, page })), placeholderData: (p) => p })
  return (
    <>
      <PageTitle action={!readOnly && <Link to="/admin/imoveis/novo" className={buttonVariants()}><Plus className="size-4" /> Novo imóvel</Link>}>Imóveis</PageTitle>
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="w-64" placeholder="Buscar título, código, cidade ou bairro" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <Select className="w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">Todos</option><option value="publicado">Publicados</option><option value="rascunho">Rascunhos</option>
        </Select>
        <Select className="w-40" aria-label="Negócio" value={purpose} onChange={e=>{setPurpose(e.target.value);setPage(1)}}><option value="">Venda e aluguel</option><option value="venda">Venda</option><option value="aluguel">Aluguel</option></Select>
        <Select className="w-40" aria-label="Disponibilidade" value={availability} onChange={e=>{setAvailability(e.target.value);setPage(1)}}><option value="">Disponibilidade</option><option value="disponivel">Disponível</option><option value="reservado">Reservado</option><option value="vendido">Vendido</option></Select>
        <Select className="w-40" aria-label="Tipo" value={type} onChange={e=>{setType(e.target.value);setPage(1)}}><option value="">Todos os tipos</option>{Object.entries(TYPE_LABEL).map(([k,v])=><option key={k} value={k}>{v}</option>)}</Select>
        <Select className="w-48" aria-label="Corretor" value={brokerId} onChange={e=>{setBrokerId(e.target.value);setPage(1)}}><option value="">Todos os corretores</option>{brokers?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={incomplete} onChange={(e) => { setIncomplete(e.target.checked); setPage(1) }} /> Sem foto ou preço</label>
      </div>
      {isError && <p role="alert" className="text-destructive">Falha ao carregar imóveis.</p>}
      {isLoading && <p>Carregando imóveis…</p>}
      {data && !data.items.length && <p className="py-6 text-muted-foreground">Nenhum imóvel encontrado.</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-secondary text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Imóvel</th><th className="p-3">Cidade</th><th className="p-3">Preço</th><th className="p-3">Fotos</th><th className="p-3">Status</th></tr></thead>
          <tbody>
            {data?.items.map((p) => (
              <tr key={p.id} className="border-b last:border-0 hover:bg-secondary/50">
                <td className="p-3"><div className="flex items-center gap-3"><PropertyPhoto src={p.photos.find(url => !p.missingPhotos?.includes(url))} missingLabel={p.photos[0] ? 'Foto indisponível' : 'Sem foto'} alt="" loading="lazy" widthHint={480} className="h-20 w-28 shrink-0 rounded-md object-cover" /><div><Link to={`/admin/imoveis/${p.id}`} className="font-semibold hover:text-primary">{p.title}</Link><div className="text-xs text-muted-foreground">cód. {p.ref} · {TYPE_LABEL[p.type] ?? p.type}</div><div className="text-xs text-muted-foreground">{p.purpose} · {p.availability}</div></div></div></td>
                <td className="p-3">{p.city ?? '—'}</td>
                <td className="p-3">{p.price ? brl(p.price) : <span className="text-destructive">sem preço</span>}</td>
                <td className="p-3">{p.photos.filter(url => !p.missingPhotos?.includes(url)).length || <span className="text-destructive">0</span>}</td>
                <td className="p-3">{p.published ? <Badge>Publicado</Badge> : <Badge className="bg-muted-foreground">Rascunho</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-sm text-muted-foreground">{data?.total ?? 0} imóveis</p>
      {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
    </>
  )
}

const empty = { title: '', slug: '', description: '', purpose: 'venda', type: 'casa', city: '', neighborhood: '', price: null, bedrooms: null, suites: null, bathrooms: null, parking: null, areaBuilt: null, areaLand: null, featured: false, launch: false, published: false, availability: 'disponivel', ownerId: null, photos: [], features: [] } as unknown as Property

async function downloadPropertyPhoto(url: string, branded: boolean) {
  const generated = /^\/uploads\/[a-f0-9-]+\.(jpg|png|webp)\.logo\.jpg$/.test(url)
  const source = generated && !branded ? url.slice(0, -9) : url
  const response = await fetch(source)
  if (!response.ok) throw new Error('Foto indisponível')
  let blob = await response.blob()
  if (branded && !generated) {
    const image = await createImageBitmap(blob)
    const logoResponse = await fetch('/logo.png')
    if (!logoResponse.ok) throw new Error('Logo indisponível')
    const logo = await createImageBitmap(await logoResponse.blob())
    const canvas = document.createElement('canvas')
    canvas.width = image.width; canvas.height = image.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a foto')
    ctx.drawImage(image, 0, 0)
    const width = Math.min(image.width * 0.24, image.height * 0.24 * logo.width / logo.height)
    const height = width * logo.height / logo.width
    const margin = Math.max(4, image.width * 0.025)
    ctx.globalAlpha = 0.85
    ctx.drawImage(logo, image.width - width - margin, image.height - height - margin, width, height)
    image.close(); logo.close()
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Falha ao gerar imagem')), 'image/jpeg', 0.92))
  }
  const link = document.createElement('a')
  const objectUrl = URL.createObjectURL(blob)
  link.href = objectUrl
  link.download = branded ? 'imovel-com-logo.jpg' : (source.split('/').pop()?.split('?')[0] || 'imovel.jpg')
  link.click()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

function Contracts({ id }: { id: string }) {
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const key = ['property-contracts', id]
  const url = '/api/admin/properties/' + id + '/contracts'
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => api<{ id: number; filename: string }[]>(url) })
  const upload = useMutation({ mutationFn: async (file: File) => {
    const body = new FormData(); body.append('file', file)
    return api(url, { method: 'POST', body })
  }, onSuccess: () => { setError(''); qc.invalidateQueries({ queryKey: key }) }, onError: (e: Error) => setError(e.message) })
  const remove = useMutation({ mutationFn: (contractId: number) => api(url + '/' + contractId, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: key }), onError: (e: Error) => setError(e.message) })
  return <Card className="grid gap-3 p-5"><h2 className="font-bold">Contratos privados (PDF)</h2>
    <input type="file" accept="application/pdf" disabled={upload.isPending} onChange={e => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = '' }} />
    {isError && <p>Falha ao carregar contratos.</p>}{error && <p role="alert">{error}</p>}
    {data?.map(c => <div key={c.id} className="flex flex-wrap items-center gap-3"><a className="break-all underline" href={url + '/' + c.id}>{c.filename}</a><Button type="button" variant="outline" disabled={remove.isPending} onClick={() => confirm('Excluir contrato?') && remove.mutate(c.id)}>Excluir</Button></div>)}
  </Card>
}

export function PropertyForm({ readOnly = false }: { readOnly?: boolean }) {
  const { id } = useParams()
  const isNew = id === 'novo'
  const nav = useNavigate(), qc = useQueryClient()
  const { data, isError } = useQuery({ queryKey: ['a-prop', id], enabled: !isNew, queryFn: () => api<Property>(`/api/admin/properties/${id}`) })
  const { data: owners, isError: ownersError } = useQuery({ queryKey: ['crm', 'owners'], enabled: !readOnly, queryFn: () => api<{ id: number; name: string }[]>('/api/admin/crm/owners') })
  const { data: brokers, isError: brokersError } = useQuery({ queryKey: ['crm', 'brokers'], enabled: !readOnly, queryFn: () => api<{ id: number; name: string }[]>('/api/admin/crm/brokers') })
  const [p, setP] = useState<Property>(empty)
  const [msg, setMsg] = useState('')
  const [watermark, setWatermark] = useState(true)
  useEffect(() => { if (data) setP(data) }, [data])
  const set = <K extends keyof Property>(k: K, v: Property[K]) => setP((s) => ({ ...s, [k]: v }))
  const num = (k: keyof Property) => ({ type: 'number', min: 0, value: (p[k] as number | null) ?? '', onChange: (e: any) => set(k, (e.target.value === '' ? null : Number(e.target.value)) as never) })

  const save = useMutation({
    mutationFn: () => {
      const { id: _i, ref: _r, createdAt: _c, updatedAt: _u, ...body } = p
      return isNew ? api<Property>('/api/admin/properties', { method: 'POST', json: { ...body, ref: p.ref?.trim() || undefined } }) : api<Property>(`/api/admin/properties/${id}`, { method: 'PUT', json: body })
    },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['a-props'] }); qc.invalidateQueries({ queryKey: ['a-stats'] }); if (isNew) nav(`/admin/imoveis/${r.id}`); else setMsg('Salvo!') },
    onError: (e: Error) => setMsg(e.message),
  })
  const del = useMutation({ mutationFn: () => api(`/api/admin/properties/${id}`, { method: 'DELETE' }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['a-props'] }); nav('/admin/imoveis') } })
  const availablePhotos = p.photos.filter(url => !p.missingPhotos?.includes(url))
  const missingCount = p.photos.length - availablePhotos.length
  const move = (url: string, direction: number) => {
    const position = availablePhotos.indexOf(url)
    const target = availablePhotos[position + direction]
    if (!target) return
    const photos = [...p.photos]
    const from = photos.indexOf(url), to = photos.indexOf(target)
    ;[photos[from], photos[to]] = [photos[to], photos[from]]
    set('photos', photos)
  }

  if (readOnly) {
    if (isError) return <p role="alert" className="text-destructive">Não foi possível carregar o imóvel.</p>
    if (!data) return <p>Carregando imóvel…</p>
    return <><PageTitle>Consultar imóvel</PageTitle><Card className="grid max-w-3xl gap-3 p-5">
      <h2 className="text-xl font-bold">{data.title}</h2>
      <p>Código: {data.ref} · {data.availability === 'disponivel' ? 'Disponível' : data.availability === 'reservado' ? 'Reservado' : 'Vendido'} · {data.published ? 'Publicado' : 'Rascunho'}</p>
      <p>{[data.city, data.neighborhood, brl(data.price)].filter(Boolean).join(' · ')}</p>
      <p className="whitespace-pre-line">{data.description}</p>
      {data.published && <a className="font-bold text-primary" href={`/detalhes-do-imovel/${data.slug}/${data.ref}`} target="_blank" rel="noreferrer">Ver no site ↗</a>}
      <Link to="/admin/imoveis" className="font-bold">Voltar</Link>
    </Card></>
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate() }} className="grid max-w-4xl gap-6">
      <PageTitle action={!isNew && <a className="text-sm font-bold text-primary" target="_blank" rel="noreferrer" href={`/detalhes-do-imovel/${p.slug}/${p.ref}`}>Ver no site ↗</a>}>{isNew ? 'Novo imóvel' : 'Editar imóvel'}</PageTitle>
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Código do imóvel (referência)"><Input readOnly={!isNew} maxLength={100} pattern="[A-Za-z0-9_-]+" placeholder="Automático se vazio" value={p.ref ?? ''} onChange={e=>set('ref',e.target.value)} /></Field>
        <Field label="Título *" className="sm:col-span-2"><Input required minLength={3} value={p.title} onChange={(e) => set('title', e.target.value)} /></Field>
        <Field label="Negócio"><Select value={p.purpose} onChange={(e) => set('purpose', e.target.value as any)}><option value="venda">Venda</option><option value="aluguel">Aluguel</option></Select></Field>
        <Field label="Disponibilidade"><Select value={p.availability} onChange={(e) => set('availability', e.target.value as Property['availability'])}><option value="disponivel">Disponível</option><option value="reservado">Reservado</option><option value="vendido">Vendido</option></Select></Field>
        <Field label="Proprietário"><Select disabled={ownersError} value={p.ownerId ?? ''} onChange={(e) => set('ownerId', e.target.value ? Number(e.target.value) : null)}><option value="">Não informado</option>{owners?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>{ownersError && <span role="alert" className="text-destructive">Não foi possível carregar os proprietários.</span>}</Field>
        <Field label="Tipo"><Select value={p.type} onChange={(e) => set('type', e.target.value)}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Cidade"><Input list="cidades" value={p.city ?? ''} onChange={(e) => set('city', e.target.value)} /></Field>
        <datalist id="cidades">{['Iguaba Grande', 'São Pedro da Aldeia', 'Araruama', 'Armação de Búzios', 'Cabo Frio', 'Arraial do Cabo', 'Saquarema'].map((c) => <option key={c} value={c} />)}</datalist>
        <Field label="Bairro"><Input value={p.neighborhood ?? ''} onChange={(e) => set('neighborhood', e.target.value)} /></Field>
        <Field label="Corretor responsável"><Select disabled={brokersError} value={p.brokerId ?? ''} onChange={e=>set('brokerId',e.target.value ? Number(e.target.value) : null)}><option value="">Não informado</option>{brokers?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Endereço completo (interno)"><Input maxLength={500} value={p.address ?? ''} onChange={e=>set('address',e.target.value)} /></Field>
        <Field label="Código da chave (interno)"><Input maxLength={100} value={p.keyCode ?? ''} onChange={e=>set('keyCode',e.target.value)} /></Field>
        <Field label="Notas internas" className="sm:col-span-2"><Textarea rows={4} maxLength={10000} value={p.internalNotes ?? ''} onChange={e=>set('internalNotes',e.target.value)} /></Field>
        <Field label="Preço (R$)"><Input {...num('price')} step="0.01" /></Field>
        <Field label="Quartos"><Input {...num('bedrooms')} /></Field>
        <Field label="Suítes"><Input {...num('suites')} /></Field>
        <Field label="Banheiros"><Input {...num('bathrooms')} /></Field>
        <Field label="Vagas"><Input {...num('parking')} /></Field>
        <Field label="Área construída (m²)"><Input {...num('areaBuilt')} /></Field>
        <Field label="Área do terreno (m²)"><Input {...num('areaLand')} /></Field>
        <Field label="Descrição" className="sm:col-span-2"><Textarea rows={7} value={p.description} onChange={(e) => set('description', e.target.value)} placeholder="Separe os parágrafos com uma linha em branco." /></Field>
        <Field label="Características (uma por linha)" className="sm:col-span-2"><Textarea rows={4} value={p.features.join('\n')} onChange={(e) => set('features', e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))} placeholder={'Piscina\nChurrasqueira\nVista para a lagoa'} /></Field>
      </Card>
      <Card className="grid gap-4 p-5">
        <p className="font-bold">Fotos <span className="font-normal text-muted-foreground">(a primeira é a capa)</span></p>
        {missingCount > 0 && <p role="status" className="text-sm text-muted-foreground">
          {missingCount === 1 ? '1 foto antiga aguarda recuperação.' : `${missingCount} fotos antigas aguardam recuperação.`}
        </p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {availablePhotos.map(u => (
            <div key={u} className="overflow-hidden rounded-lg border">
              <PropertyPhoto src={u} missingLabel="Foto indisponível" alt="" widthHint={480} className="aspect-[4/3] w-full object-cover" />
              <div className="flex flex-wrap gap-1 p-1"><Button type="button" variant="outline" onClick={() => downloadPropertyPhoto(u, false).catch(e => setMsg(e.message))}>Sem logo*</Button><Button type="button" variant="outline" onClick={() => downloadPropertyPhoto(u, true).catch(e => setMsg(e.message))}>Com logo</Button></div>
              <div className="flex justify-between p-1">
                <Button type="button" size="icon" variant="ghost" onClick={() => move(u, -1)}><ArrowLeft className="size-4" /></Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => set('photos', p.photos.filter((x) => x !== u))}><Trash2 className="size-4 text-destructive" /></Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => move(u, 1)}><ArrowRight className="size-4" /></Button>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">* Sem logo baixa o arquivo cadastrado, sem adicionar marca. Marcas já presentes na foto não são removidas.</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={watermark} onChange={e=>setWatermark(e.target.checked)} /> Aplicar logo nas novas fotos</label>
        <UploadButton multiple watermark={watermark} label="Enviar fotos" onUploaded={(urls) => set('photos', [...p.photos, ...urls])} />
      </Card>
      {!isNew && id && <Contracts id={id} />}
      {isNew && <p className="text-sm">Salve o imóvel antes de anexar contratos.</p>}
      <Card className="flex flex-wrap gap-6 p-5">
        {([['published', 'Publicado no site'], ['featured', 'Destaque'], ['launch', 'Lançamento']] as const).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2 font-semibold"><input type="checkbox" className="size-4 accent-primary" checked={p[k]} onChange={(e) => set(k, e.target.checked)} />{l}</label>
        ))}
      </Card>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>
        <Link to="/admin/imoveis" className={buttonVariants({ variant: 'outline' })}>Voltar</Link>
        {!isNew && <Button type="button" variant="destructive" className="ml-auto" onClick={() => confirm('Excluir este imóvel definitivamente?') && del.mutate()}>Excluir</Button>}
        {msg && <span className="text-sm font-semibold">{msg}</span>}
      </div>
    </form>
  )
}
