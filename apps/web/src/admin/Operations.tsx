import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, Field, Input, Select, Textarea } from '@/components/ui/form'
import { PageTitle } from './shared'

const base = '/api/admin/crm'
const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
type Choice = { id: number; name: string }
type Deal = { id: number; title: string; status: string; brokerId: number | null }
type Command = { path?: string; method?: string; json?: unknown; body?: FormData }

function useResource<T>(resource: string) {
  const qc = useQueryClient()
  const query = useQuery({ queryKey: ['crm', resource], queryFn: () => api<T>(`${base}/${resource}`) })
  const mutation = useMutation({
    mutationFn: ({ path = '', method = 'POST', json, body }: Command) => api(`${base}/${resource}${path}`, { method, json, body }),
    onSettled: async () => { await qc.invalidateQueries({ queryKey: ['crm', resource] }) },
  })
  return { query, mutation }
}

function submit(action: (values: FormData, form: HTMLFormElement) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    action(new FormData(event.currentTarget), event.currentTarget)
  }
}

function Status({ loading, error, pending, saved }: { loading?: boolean; error?: Error | null; pending?: boolean; saved?: string }) {
  if (error) return <p role="alert" className="my-4 text-sm font-semibold text-destructive">{error.message}</p>
  return <p role="status" className="my-3 text-sm text-muted-foreground">{loading ? 'Carregando…' : pending ? 'Processando…' : saved}</p>
}

function Rows({ rows, columns }: { rows: ReactNode[][]; columns: string[] }) {
  if (!rows.length) return <p className="py-4 text-sm text-muted-foreground">Nenhum registro encontrado.</p>
  return <Card className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm">
    <thead className="bg-secondary"><tr>{columns.map(label => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index} className="border-t">{row.map((cell, column) => <td className="px-4 py-3 align-middle" key={column}>{cell}</td>)}</tr>)}</tbody>
  </table></Card>
}

function DealField({ deals, selected, required = false }: { deals: Deal[]; selected?: number | null; required?: boolean }) {
  return <Field label="Oportunidade"><Select name="dealId" defaultValue={selected ?? ''} required={required}>
    <option value="">{required ? 'Selecione' : 'Sem vínculo'}</option>
    {deals.map(deal => <option key={deal.id} value={deal.id}>{deal.title} · #{deal.id}</option>)}
  </Select></Field>
}

function useDeals() {
  return useQuery({ queryKey: ['crm', 'deals'], queryFn: () => api<Deal[]>(`${base}/deals`) })
}

type Team = { id: number; name: string; description: string; brokerIds: number[] }
export function TeamsPage() {
  const [editing, setEditing] = useState<Team | null>(null)
  const { query, mutation } = useResource<Team[]>('teams')
  const brokers = useQuery({ queryKey: ['crm', 'brokers'], queryFn: () => api<Choice[]>(`${base}/brokers`) })
  return <>
    <PageTitle>Equipes</PageTitle>
    <Card className="mb-4 max-w-3xl p-5"><form key={editing?.id ?? 0} className="grid gap-4" onSubmit={submit((values, form) => {
      mutation.mutate({
        path: editing ? `/${editing.id}` : '', method: editing ? 'PUT' : 'POST',
        json: { name: values.get('name'), description: values.get('description'), brokerIds: values.getAll('brokerIds').map(Number) },
      }, { onSuccess: () => { setEditing(null); form.reset() } })
    })}>
      <h2 className="font-bold">{editing ? 'Editar equipe' : 'Nova equipe'}</h2>
      <Field label="Nome"><Input name="name" required maxLength={200} defaultValue={editing?.name} /></Field>
      <Field label="Descrição"><Textarea name="description" maxLength={2000} defaultValue={editing?.description} /></Field>
      <fieldset className="grid gap-2 rounded-lg border p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">Corretores da equipe</legend>
        {brokers.data?.map(broker => <label className="flex items-center gap-2 text-sm" key={broker.id}>
          <input type="checkbox" name="brokerIds" value={broker.id} defaultChecked={editing?.brokerIds.includes(broker.id)} />{broker.name}
        </label>)}
        {brokers.data?.length === 0 && <p className="text-sm">Cadastre corretores para adicioná-los à equipe.</p>}
      </fieldset>
      <div className="flex gap-2"><Button disabled={mutation.isPending || !brokers.data}>Salvar equipe</Button>
        {editing && <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>}</div>
    </form></Card>
    <Status loading={query.isLoading || brokers.isLoading} error={mutation.error ?? query.error ?? brokers.error} pending={mutation.isPending} saved={mutation.isSuccess ? 'Equipe atualizada.' : undefined} />
    <Rows columns={['Equipe', 'Descrição', 'Corretores', 'Ações']} rows={(query.data ?? []).map(team => [
      team.name, team.description || '—', team.brokerIds.map(id => brokers.data?.find(broker => broker.id === id)?.name ?? `#${id}`).join(', ') || '—',
      <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setEditing(team)}>Editar</Button>
        <Button variant="outline" size="sm" disabled={mutation.isPending} onClick={() => {
          if (window.confirm(`Excluir a equipe ${team.name}?`)) mutation.mutate({ path: `/${team.id}`, method: 'DELETE' }, { onSuccess: () => { if (editing?.id === team.id) setEditing(null) } })
        }}>Excluir</Button></div>,
    ])} />
  </>
}

type Entry = { id: number; title: string; kind: 'receita' | 'despesa'; amountCents: number; dueDate: string; dealId: number | null; paid: boolean }
export function FinancePage() {
  const [editing, setEditing] = useState<Entry | null>(null)
  const { query, mutation } = useResource<Entry[]>('finance')
  const deals = useDeals()
  const entries = query.data ?? []
  const income = entries.filter(row => row.paid && row.kind === 'receita').reduce((sum, row) => sum + row.amountCents, 0)
  const expense = entries.filter(row => row.paid && row.kind === 'despesa').reduce((sum, row) => sum + row.amountCents, 0)
  return <>
    <PageTitle>Financeiro</PageTitle>
    {query.data && <div className="mb-5 grid gap-3 sm:grid-cols-3">{([['Receitas liquidadas', income], ['Despesas liquidadas', expense], ['Saldo realizado', income - expense]] as const).map(([label, value]) =>
      <Card key={label} className="p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{money(value)}</p></Card>)}</div>}
    <Card className="mb-4 max-w-3xl p-5"><form key={editing?.id ?? 0} className="grid gap-4 sm:grid-cols-2" onSubmit={submit((values, form) => {
      mutation.mutate({
        path: editing ? `/${editing.id}` : '', method: editing ? 'PUT' : 'POST',
        json: { title: values.get('title'), kind: values.get('kind'), amountCents: Math.round(Number(values.get('amount')) * 100), dueDate: values.get('dueDate'), dealId: Number(values.get('dealId')) || null, paid: values.has('paid') },
      }, { onSuccess: () => { setEditing(null); form.reset() } })
    })}>
      <h2 className="font-bold sm:col-span-2">{editing ? 'Editar lançamento' : 'Novo lançamento'}</h2>
      <Field label="Descrição"><Input name="title" required maxLength={200} defaultValue={editing?.title} /></Field>
      <Field label="Tipo"><Select name="kind" defaultValue={editing?.kind}><option value="receita">Receita</option><option value="despesa">Despesa</option></Select></Field>
      <Field label="Valor em reais"><Input name="amount" type="number" required min="0.01" max="21474836.47" step="0.01" defaultValue={editing ? editing.amountCents / 100 : ''} /></Field>
      <Field label="Vencimento"><Input name="dueDate" type="date" required defaultValue={editing?.dueDate} /></Field>
      <DealField deals={deals.data ?? []} selected={editing?.dealId} />
      <label className="flex items-center gap-2 text-sm"><input name="paid" type="checkbox" defaultChecked={editing?.paid} />Liquidado</label>
      <div className="flex gap-2 sm:col-span-2"><Button disabled={mutation.isPending || !deals.data}>Salvar lançamento</Button>
        {editing && <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>}</div>
    </form></Card>
    <Status loading={query.isLoading || deals.isLoading} error={mutation.error ?? query.error ?? deals.error} pending={mutation.isPending} saved={mutation.isSuccess ? 'Lançamentos atualizados.' : undefined} />
    <Rows columns={['Descrição', 'Tipo', 'Vencimento', 'Valor', 'Situação', 'Ações']} rows={entries.map(row => [
      row.title, row.kind === 'receita' ? 'Receita' : 'Despesa', row.dueDate.split('-').reverse().join('/'), money(row.amountCents), row.paid ? 'Liquidado' : 'Em aberto',
      <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setEditing(row)}>Editar</Button>
        {!row.paid && <Button variant="outline" size="sm" disabled={mutation.isPending} onClick={() => {
          if (window.confirm(`Excluir o lançamento ${row.title}?`)) mutation.mutate({ path: `/${row.id}`, method: 'DELETE' }, { onSuccess: () => { if (editing?.id === row.id) setEditing(null) } })
        }}>Excluir</Button>}</div>,
    ])} />
  </>
}

type Commission = { id: number; dealTitle: string; brokerName: string; baseCents: number; rateBps: number; amountCents: number; paid: boolean }
export function CommissionsPage() {
  const { query, mutation } = useResource<Commission[]>('commissions')
  const deals = useDeals()
  const eligible = deals.data?.filter(deal => deal.status === 'ganha' && deal.brokerId) ?? []
  return <>
    <PageTitle>Comissões</PageTitle>
    <Card className="mb-4 max-w-3xl p-5"><form className="grid gap-4 sm:grid-cols-3" onSubmit={submit((values, form) => {
      mutation.mutate({ json: { dealId: Number(values.get('dealId')), baseCents: Math.round(Number(values.get('base')) * 100), rateBps: Math.round(Number(values.get('rate')) * 100) } }, { onSuccess: () => form.reset() })
    })}>
      <DealField required deals={eligible} />
      <Field label="Base de cálculo em reais"><Input type="number" name="base" min="0.01" max="21474836.47" step="0.01" required /></Field>
      <Field label="Taxa (%)"><Input type="number" name="rate" min="0.01" max="100" step="0.01" required /></Field>
      <div className="sm:col-span-3"><Button disabled={mutation.isPending || !eligible.length}>Registrar comissão</Button></div>
      {deals.data && !eligible.length && <p className="text-sm sm:col-span-3">Selecione uma oportunidade ganha com corretor atribuído após registrá-la no funil.</p>}
    </form></Card>
    <Status loading={query.isLoading || deals.isLoading} error={mutation.error ?? query.error ?? deals.error} pending={mutation.isPending} saved={mutation.isSuccess ? 'Comissões atualizadas.' : undefined} />
    <Rows columns={['Oportunidade', 'Corretor', 'Base', 'Taxa', 'Comissão', 'Situação', 'Ações']} rows={(query.data ?? []).map(row => [
      row.dealTitle, row.brokerName, money(row.baseCents), `${(row.rateBps / 100).toLocaleString('pt-BR')}%`, money(row.amountCents), row.paid ? 'Paga' : 'Pendente',
      <div className="flex gap-2"><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ path: `/${row.id}`, method: 'PATCH', json: { paid: !row.paid } })}>{row.paid ? 'Reabrir' : 'Marcar como paga'}</Button>
        {!row.paid && <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => {
          if (window.confirm('Excluir esta comissão?')) mutation.mutate({ path: `/${row.id}`, method: 'DELETE' })
        }}>Excluir</Button>}</div>,
    ])} />
  </>
}

type Document = { id: number; title: string; clientName: string; createdAt: string }
export function DocumentsPage({ admin }: { admin: boolean }) {
  const { query, mutation } = useResource<Document[]>('documents')
  const clients = useQuery({ queryKey: ['crm', 'clients'], queryFn: () => api<Choice[]>(`${base}/clients`) })
  return <>
    <PageTitle>Documentos</PageTitle>
    <Card className="mb-4 max-w-3xl p-5"><form className="grid gap-4 sm:grid-cols-2" onSubmit={submit((body, form) => mutation.mutate({ body }, { onSuccess: () => form.reset() }))}>
      <Field label="Título"><Input name="title" required maxLength={200} /></Field>
      <Field label="Contato"><Select name="clientId" required><option value="">Selecione</option>{clients.data?.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</Select></Field>
      <Field label="PDF de até 5 MB"><Input name="file" type="file" accept="application/pdf" required /></Field>
      <div className="self-end"><Button disabled={mutation.isPending || !clients.data?.length}>Anexar documento</Button></div>
    </form></Card>
    <Status loading={query.isLoading || clients.isLoading} error={mutation.error ?? query.error ?? clients.error} pending={mutation.isPending} saved={mutation.isSuccess ? 'Documentos atualizados.' : undefined} />
    <Rows columns={['Documento', 'Contato', 'Data', 'Ações']} rows={(query.data ?? []).map(row => [
      row.title, row.clientName, new Date(row.createdAt).toLocaleDateString('pt-BR'),
      <div className="flex items-center gap-3"><a className="font-semibold text-primary underline" href={`${base}/documents/${row.id}`} download>Baixar PDF</a>
        {admin && <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => {
          if (window.confirm(`Excluir o documento ${row.title}?`)) mutation.mutate({ path: `/${row.id}`, method: 'DELETE' })
        }}>Excluir</Button>}</div>,
    ])} />
  </>
}

type Audit = { id: string; actor: string | null; entity: string; recordKey: string; operation: string; createdAt: string }
export function AuditPage() {
  const [pages, setPages] = useState<string[]>([])
  const before = pages.at(-1)
  const query = useQuery({ queryKey: ['crm', 'audit', before], queryFn: () => api<Audit[]>(`${base}/audit${before ? `?before=${before}` : ''}`) })
  const rows = query.data ?? []
  const operations: Record<string, string> = { INSERT: 'Criação', UPDATE: 'Alteração', DELETE: 'Exclusão' }
  return <><PageTitle>Auditoria</PageTitle><Status loading={query.isLoading} error={query.error} />
    <Rows columns={['Data', 'Conta', 'Operação', 'Entidade', 'Registro']} rows={rows.map(row => [
      new Date(row.createdAt).toLocaleString('pt-BR'), row.actor ?? 'Sistema', operations[row.operation], row.entity, row.recordKey,
    ])} />
    <div className="mt-4 flex gap-2">
      <Button variant="outline" disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Voltar</Button>
      <Button variant="outline" disabled={rows.length < 100} onClick={() => setPages([...pages, rows[rows.length - 1].id])}>Registros anteriores</Button>
    </div>
  </>
}

export function TransferPage() {
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 8 * 1024 * 1024) throw new Error('Use um arquivo JSON de até 8 MB.')
      const payload: unknown = JSON.parse(await file.text())
      return api<{ imported: number; skipped: number }>('/api/admin/import', { method: 'POST', json: payload })
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['crm'] }); void qc.invalidateQueries({ queryKey: ['a-properties'] }) },
  })
  return <><PageTitle>Importação e exportação</PageTitle>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5"><h2 className="mb-2 font-bold">Importar contatos ou imóveis</h2>
        <p className="mb-4 text-sm text-muted-foreground">Use até 500 registros por arquivo. Imóveis entram como rascunho. Registros duplicados são ignorados.</p>
        <form className="grid gap-3" onSubmit={submit((values, form) => {
          const file = values.get('file')
          if (file instanceof File) mutation.mutate(file, { onSuccess: () => form.reset() })
        })}><Field label="Arquivo JSON"><Input type="file" accept=".json,application/json" name="file" required /></Field>
          <div><Button disabled={mutation.isPending}>Importar dados</Button></div>
        </form>
        <Status pending={mutation.isPending} error={mutation.error} saved={mutation.data && `${mutation.data.imported} importados · ${mutation.data.skipped} ignorados`} />
      </Card>
      <Card className="p-5"><h2 className="mb-2 font-bold">Exportar dados em JSON</h2>
        <div className="grid gap-3">{['contatos', 'imoveis', 'leads', 'oportunidades'].map(resource =>
          <a key={resource} className="font-semibold text-primary underline" href={`/api/admin/export/${resource}`} download>Baixar {resource === 'imoveis' ? 'imóveis' : resource}</a>)}</div>
      </Card>
    </div>
  </>
}

type CloudMessage = { id: number; template: string; status: string; providerId: string | null; createdAt: string; clientName: string }
export function WhatsAppCloudPanel() {
  const { query, mutation } = useResource<{ configured: boolean; template: string | null; messages: CloudMessage[] }>('whatsapp')
  const clients = useQuery({ queryKey: ['crm', 'clients'], queryFn: () => api<(Choice & {phone: string})[]>(`${base}/clients`) })
  return <section className="mb-8">
    <Card className="p-5">
      <h2 className="mb-3 text-lg font-bold">WhatsApp Business · Meta Cloud API</h2>
      {query.data && !query.data.configured && <p className="text-sm text-muted-foreground">Integração desativada. Configure as credenciais e o modelo aprovado no servidor.</p>}
      {query.data?.configured && <form className="grid max-w-xl gap-3" onSubmit={submit((values, form) => {
        mutation.mutate({ path: '/send', json: { clientId: Number(values.get('clientId')), consentConfirmed: values.has('consent') } }, { onSuccess: () => form.reset() })
      })}>
        <p className="text-sm">Modelo aprovado: <strong>{query.data.template}</strong></p>
        <Field label="Contato"><Select name="clientId" required><option value="">Selecione</option>
          {clients.data?.filter(client => client.phone).map(client => <option key={client.id} value={client.id}>{client.name} · {client.phone}</option>)}
        </Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" required name="consent" />Confirmo que este contato autorizou mensagens por WhatsApp.</label>
        <div><Button disabled={mutation.isPending || !clients.data}>Enviar modelo</Button></div>
      </form>}
      <Status loading={query.isLoading} pending={mutation.isPending} error={mutation.error ?? query.error ?? clients.error} saved={mutation.isSuccess ? 'Envio aceito pela Meta.' : undefined} />
    </Card>
    {Boolean(query.data?.messages.length) && <div className="mt-3"><Rows columns={['Contato', 'Modelo', 'Retorno da API', 'Data']} rows={(query.data?.messages ?? []).map(row => [
      row.clientName, row.template, row.status, new Date(row.createdAt).toLocaleString('pt-BR'),
    ])} /></div>}
  </section>
}
