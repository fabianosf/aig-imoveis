import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { api, type Block, type Page } from '@/lib/api'
import { slugify } from '@/lib/hooks'
import { Button, buttonVariants } from '@/components/ui/button'
import { Badge, Card, Field, Input, Select, Textarea } from '@/components/ui/form'
import { PageTitle, UploadButton } from './shared'

type FieldDef = { key: string; label: string; kind?: 'text' | 'textarea' | 'select' | 'number' | 'bool' | 'image'; options?: [string, string][]; help?: string }
const BLOCKS: Record<string, { label: string; defaults: Record<string, unknown>; fields: FieldDef[] }> = {
  hero: { label: 'Banner com busca', defaults: { title: 'Título', subtitle: '', showSearch: true }, fields: [
    { key: 'title', label: 'Título' }, { key: 'subtitle', label: 'Subtítulo', kind: 'textarea' },
    { key: 'image', label: 'Imagem de fundo (opcional)', kind: 'image' },
    { key: 'showSearch', label: 'Mostrar barra de busca', kind: 'bool' },
    { key: 'city', label: 'Cidade pré-selecionada na busca', help: 'Ex.: Araruama' } ] },
  text: { label: 'Texto', defaults: { title: 'Título', body: '' }, fields: [
    { key: 'title', label: 'Título' }, { key: 'body', label: 'Texto', kind: 'textarea', help: 'Separe os parágrafos com uma linha em branco.' },
    { key: 'image', label: 'Imagem (opcional)', kind: 'image' }, { key: 'imageAlt', label: 'Descrição da imagem' } ] },
  properties: { label: 'Lista de imóveis', defaults: { title: 'Imóveis', mode: 'latest', limit: 6 }, fields: [
    { key: 'title', label: 'Título' },
    { key: 'mode', label: 'Quais imóveis', kind: 'select', options: [['latest', 'Mais recentes'], ['launch', 'Lançamentos'], ['featured', 'Destaques']] },
    { key: 'city', label: 'Filtrar por cidade (opcional)' }, { key: 'neighborhood', label: 'Filtrar por bairro (opcional)', help: 'Use exatamente o bairro informado nos imóveis.' }, { key: 'limit', label: 'Quantidade', kind: 'number' },
    { key: 'linkLabel', label: 'Texto do link "ver todos"' }, { key: 'linkHref', label: 'Endereço do link', help: 'Ex.: /busca-de-imoveis?city=Araruama' } ] },
  cities: { label: 'Cidades atendidas', defaults: { title: 'Cidades atendidas' }, fields: [{ key: 'title', label: 'Título' }] },
  cta: { label: 'Chamada (faixa laranja)', defaults: { title: 'Título', text: '', buttonLabel: 'Saiba mais', buttonHref: '/contatos' }, fields: [
    { key: 'title', label: 'Título' }, { key: 'text', label: 'Texto', kind: 'textarea' }, { key: 'buttonLabel', label: 'Texto do botão' }, { key: 'buttonHref', label: 'Endereço do botão' } ] },
  form: { label: 'Formulário', defaults: { title: 'Fale conosco', formType: 'contato' }, fields: [
    { key: 'title', label: 'Título' }, { key: 'subtitle', label: 'Subtítulo' },
    { key: 'formType', label: 'Tipo de formulário', kind: 'select', options: [['contato', 'Contato'], ['busco', 'Busco imóvel'], ['captacao', 'Anuncie seu imóvel'], ['recrutamento', 'Recrutamento']] } ] },
  contact_info: { label: 'Dados de contato e mapa', defaults: { title: 'Entre em contato' }, fields: [{ key: 'title', label: 'Título' }] },
}

export function PagesList() {
  const nav = useNavigate(), qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['a-pages'], queryFn: () => api<Page[]>('/api/admin/pages') })
  const dup = useMutation({
    mutationFn: (p: Page) => {
      const { id: _i, ...rest } = p
      let slug = `${p.slug}-copia`
      while (data?.some((x) => x.slug === slug)) slug += '-2'
      return api<Page>('/api/admin/pages', { method: 'POST', json: { ...rest, slug, title: `${p.title} (cópia)`, published: false } })
    },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['a-pages'] }); nav(`/admin/paginas/${r.id}`) },
  })
  return (
    <>
      <PageTitle action={<Link to="/admin/paginas/nova" className={buttonVariants()}><Plus className="size-4" /> Nova página</Link>}>Páginas</PageTitle>
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">Para criar uma página de um bairro ou cidade, use <b>Duplicar</b> em uma página parecida. Atualize o endereço, textos, filtros de cidade e bairro e o link de imóveis antes de publicar.</p>
      {dup.isError && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível duplicar a página: {dup.error.message}</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-secondary text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Página</th><th className="p-3">Endereço</th><th className="p-3">Menu</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>
            {data?.map((p) => (
              <tr key={p.id} className="border-b last:border-0 hover:bg-secondary/50">
                <td className="p-3 font-semibold"><Link to={`/admin/paginas/${p.id}`} className="hover:text-primary">{p.title}</Link></td>
                <td className="p-3 text-muted-foreground">{p.slug === 'home' ? '/' : '/' + p.slug}</td>
                <td className="p-3 text-muted-foreground">{p.menuGroup || '—'}</td>
                <td className="p-3">{p.published ? <Badge>Publicada</Badge> : <Badge className="bg-muted-foreground">Rascunho</Badge>}</td>
                <td className="p-3 text-right"><Button size="sm" variant="outline" onClick={() => dup.mutate(p)}><Copy className="size-3.5" /> Duplicar</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}

const blank = { slug: '', title: '', seoTitle: '', seoDescription: '', blocks: [] as Block[], published: false, menuGroup: '', menuLabel: '', sortOrder: 100 }

export function PageEditor() {
  const { id } = useParams()
  const isNew = id === 'nova'
  const nav = useNavigate(), qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['a-page', id], enabled: !isNew, queryFn: () => api<Page>(`/api/admin/pages/${id}`) })
  const { data: all } = useQuery({ queryKey: ['a-pages'], queryFn: () => api<Page[]>('/api/admin/pages') })
  const [p, setP] = useState<any>(blank)
  const [msg, setMsg] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  useEffect(() => { if (data) { setP({ ...data, menuGroup: data.menuGroup ?? '', menuLabel: data.menuLabel ?? '' }); setSlugTouched(true) } }, [data])
  const set = (k: string, v: unknown) => setP((s: any) => ({ ...s, [k]: v }))
  const groups = [...new Set((all ?? []).map((x) => x.menuGroup).filter(Boolean))] as string[]
  const isHome = p.slug === 'home'

  const setBlock = (i: number, patch: Record<string, unknown>) => set('blocks', p.blocks.map((b: Block, k: number) => (k === i ? { ...b, ...patch } : b)))
  const moveBlock = (i: number, d: number) => { const a = [...p.blocks]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('blocks', a) }
  const addBlock = (type: string) => set('blocks', [...p.blocks, { id: `${type}-${Date.now()}`, type, ...BLOCKS[type].defaults }])

  const save = useMutation({
    mutationFn: () => {
      const body = { ...p, menuGroup: p.menuGroup || null, menuLabel: p.menuLabel || null }
      delete body.id; delete body.updatedAt
      return isNew ? api<Page>('/api/admin/pages', { method: 'POST', json: body }) : api<Page>(`/api/admin/pages/${id}`, { method: 'PUT', json: body })
    },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['a-pages'] }); qc.invalidateQueries({ queryKey: ['site'] }); qc.invalidateQueries({ queryKey: ['page'] }); if (isNew) nav(`/admin/paginas/${r.id}`); else setMsg('Salvo!') },
    onError: (e: Error) => setMsg(e.message),
  })
  const del = useMutation({ mutationFn: () => api(`/api/admin/pages/${id}`, { method: 'DELETE' }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['a-pages'] }); qc.invalidateQueries({ queryKey: ['site'] }); nav('/admin/paginas') }, onError: (e: Error) => setMsg(e.message) })

  return (
    <form onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate() }} className="grid max-w-4xl gap-6">
      <PageTitle action={!isNew && p.published && <a className="text-sm font-bold text-primary" target="_blank" rel="noreferrer" href={isHome ? '/' : '/' + p.slug}>Ver no site ↗</a>}>{isNew ? 'Nova página' : 'Editar página'}</PageTitle>
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Nome da página *"><Input required value={p.title} onChange={(e) => { set('title', e.target.value); if (!slugTouched && !isHome) set('slug', slugify(e.target.value)) }} /></Field>
        <Field label="Endereço (URL) *"><Input required disabled={isHome} value={p.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)) }} placeholder="nova-sao-pedro" /></Field>
        <Field label="Título para o Google (SEO)" className="sm:col-span-2"><Input maxLength={160} value={p.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} placeholder="Imobiliária em Nova São Pedro | AIG IMÓVEIS" /></Field>
        <Field label="Descrição para o Google (SEO)" className="sm:col-span-2"><Textarea rows={2} maxLength={320} value={p.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} /></Field>
        <Field label="Aparecer no menu em"><Input list="menu-groups" value={p.menuGroup} onChange={(e) => set('menuGroup', e.target.value)} placeholder="Cidades Atendidas (vazio = fora do menu)" /></Field>
        <datalist id="menu-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        <Field label="Nome no menu (opcional)"><Input value={p.menuLabel} onChange={(e) => set('menuLabel', e.target.value)} /></Field>
        <Field label="Ordem no menu (menor aparece primeiro)"><Input type="number" value={p.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value))} /></Field>
        <label className="flex items-center gap-2 self-end pb-2 font-semibold"><input type="checkbox" className="size-4 accent-primary" checked={p.published} onChange={(e) => set('published', e.target.checked)} />Publicada</label>
      </Card>

      <div className="grid gap-4">
        <h2 className="text-lg font-bold">Conteúdo da página</h2>
        {p.blocks.map((b: Block, i: number) => {
          const def = BLOCKS[b.type]
          if (!def) return null
          return (
            <Card key={b.id} className="grid gap-4 p-5">
              <div className="flex items-center justify-between">
                <p className="font-bold text-primary">{i + 1}. {def.label}</p>
                <div className="flex gap-1">
                  <Button type="button" size="icon" variant="ghost" onClick={() => moveBlock(i, -1)}><ArrowUp className="size-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" onClick={() => moveBlock(i, 1)}><ArrowDown className="size-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" onClick={() => set('blocks', p.blocks.filter((_: Block, k: number) => k !== i))}><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              </div>
              {def.fields.map((f) => (
                <Field key={f.key} label={f.label}>
                  {f.kind === 'textarea' ? <Textarea rows={f.key === 'body' ? 9 : 3} value={b[f.key] ?? ''} onChange={(e) => setBlock(i, { [f.key]: e.target.value })} />
                    : f.kind === 'select' ? <Select value={b[f.key] ?? ''} onChange={(e) => setBlock(i, { [f.key]: e.target.value })}>{f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                    : f.kind === 'number' ? <Input type="number" min={1} max={24} value={b[f.key] ?? ''} onChange={(e) => setBlock(i, { [f.key]: Number(e.target.value) })} />
                    : f.kind === 'bool' ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={!!b[f.key]} onChange={(e) => setBlock(i, { [f.key]: e.target.checked })} /> Sim</label>
                    : f.kind === 'image' ? (
                      <div className="grid gap-2">
                        {b[f.key] && <img src={b[f.key]} alt="" className="h-24 w-fit rounded border object-cover" />}
                        <div className="flex gap-2"><UploadButton onUploaded={(u) => setBlock(i, { [f.key]: u[0] })} />{b[f.key] && <Button type="button" variant="ghost" onClick={() => setBlock(i, { [f.key]: '' })}>Remover</Button>}</div>
                      </div>
                    ) : <Input value={b[f.key] ?? ''} onChange={(e) => setBlock(i, { [f.key]: e.target.value })} />}
                  {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
                </Field>
              ))}
            </Card>
          )
        })}
        <div className="flex flex-wrap gap-2">
          {Object.entries(BLOCKS).map(([t, d]) => <Button key={t} type="button" variant="outline" size="sm" onClick={() => addBlock(t)}><Plus className="size-3.5" /> {d.label}</Button>)}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button>
        <Link to="/admin/paginas" className={buttonVariants({ variant: 'outline' })}>Voltar</Link>
        {!isNew && !isHome && <Button type="button" variant="destructive" className="ml-auto" onClick={() => confirm('Excluir esta página?') && del.mutate()}>Excluir</Button>}
        {msg && <span className="text-sm font-semibold">{msg}</span>}
      </div>
    </form>
  )
}
