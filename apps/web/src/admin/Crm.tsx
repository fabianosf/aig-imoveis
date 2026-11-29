import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, Field, Input, Select, Textarea } from '@/components/ui/form'
import { PageTitle } from './shared'

type Client = { id: number; name: string; email: string; phone: string; leadId: number | null }
type Broker = { id: number; name: string; email: string; phone: string; creci: string }
type Relation = { clientId: number; brokerId: number | null }
type Interaction = Relation & { id: number; description: string; createdAt: string }
type Task = Relation & { id: number; title: string; dueDate: string; done: boolean }
type Deal = Relation & { id: number; title: string; status: DealStatus; notes: string; propertyRef: string }
type DealStatus = 'aberta' | 'proposta' | 'ganha' | 'perdida'
type Tab = 'clientes' | 'corretores' | 'atendimentos' | 'tarefas' | 'negociacoes'

const labels: Record<Tab, string> = { clientes: 'Clientes', corretores: 'Corretores', atendimentos: 'Atendimentos', tarefas: 'Tarefas', negociacoes: 'Negociações' }
const statuses: Record<DealStatus, string> = { aberta: 'Aberta', proposta: 'Proposta', ganha: 'Ganha', perdida: 'Perdida' }
const emptyContact = { name: '', email: '', phone: '' }
const emptyRelation = { clientId: '', brokerId: '' }
const localDate = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Relations({ value, onChange, clients, brokers }: {
  value: { clientId: string; brokerId: string }
  onChange: (value: { clientId: string; brokerId: string }) => void
  clients: Client[]; brokers: Broker[]
}) {
  return <>
    <Field label="Cliente *"><Select required value={value.clientId} onChange={(e) => onChange({ ...value, clientId: e.target.value })}>
      <option value="">Selecione</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name} (#{c.id})</option>)}
    </Select></Field>
    <Field label="Corretor"><Select value={value.brokerId} onChange={(e) => onChange({ ...value, brokerId: e.target.value })}>
      <option value="">Sem corretor</option>{brokers.map((b) => <option key={b.id} value={b.id}>{b.name} (#{b.id})</option>)}
    </Select></Field>
  </>
}

function ContactFields({ value, onChange }: { value: typeof emptyContact; onChange: (v: typeof emptyContact) => void }) {
  return <>
    <Field label="Nome *"><Input required maxLength={120} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></Field>
    <Field label="E-mail"><Input type="email" maxLength={160} value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} /></Field>
    <Field label="Telefone"><Input maxLength={40} value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></Field>
  </>
}

export default function Crm() {
  const [tab, setTab] = useState<Tab>('clientes')
  const [client, setClient] = useState({ id: 0, ...emptyContact })
  const [broker, setBroker] = useState({ id: 0, ...emptyContact, creci: '' })
  const [interaction, setInteraction] = useState({ ...emptyRelation, description: '' })
  const [task, setTask] = useState({ id: 0, ...emptyRelation, title: '', dueDate: '', done: false })
  const [deal, setDeal] = useState<{ id: number; clientId: string; brokerId: string; title: string; propertyRef: string; status: DealStatus; notes: string }>({
    id: 0, ...emptyRelation, title: '', propertyRef: '', status: 'aberta', notes: '',
  })
  const [message, setMessage] = useState('')
  const qc = useQueryClient()
  const clientQuery = useQuery({ queryKey: ['crm', 'clients'], queryFn: () => api<Client[]>('/api/admin/crm/clients') })
  const brokerQuery = useQuery({ queryKey: ['crm', 'brokers'], queryFn: () => api<Broker[]>('/api/admin/crm/brokers') })
  const interactionQuery = useQuery({ queryKey: ['crm', 'interactions'], queryFn: () => api<Interaction[]>('/api/admin/crm/interactions') })
  const taskQuery = useQuery({ queryKey: ['crm', 'tasks'], queryFn: () => api<Task[]>('/api/admin/crm/tasks') })
  const dealQuery = useQuery({ queryKey: ['crm', 'deals'], queryFn: () => api<Deal[]>('/api/admin/crm/deals') })
  const clients = clientQuery.data ?? [], brokers = brokerQuery.data ?? []
  const queries = [clientQuery, brokerQuery, interactionQuery, taskQuery, dealQuery]
  const save = useMutation({
    mutationFn: ({ resource, id, body }: { resource: string; id: number; body: object }) =>
      api(`/api/admin/crm/${resource}${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', json: body }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['crm', vars.resource] })
      if (vars.resource === 'clients') setClient({ id: 0, ...emptyContact })
      if (vars.resource === 'brokers') setBroker({ id: 0, ...emptyContact, creci: '' })
      if (vars.resource === 'interactions') setInteraction({ ...emptyRelation, description: '' })
      if (vars.resource === 'tasks') setTask({ id: 0, ...emptyRelation, title: '', dueDate: '', done: false })
      if (vars.resource === 'deals') setDeal({ id: 0, ...emptyRelation, title: '', propertyRef: '', status: 'aberta', notes: '' })
      setMessage('Salvo!')
    },
    onError: (error: Error) => setMessage(error.message),
  })
  const submit = (resource: string, id: number, body: object) => (e: FormEvent) => {
    e.preventDefault(); setMessage(''); save.mutate({ resource, id, body })
  }
  const relationBody = (v: { clientId: string; brokerId: string }) => ({ clientId: Number(v.clientId), brokerId: v.brokerId ? Number(v.brokerId) : null })
  const relationLabel = (v: Relation) => `${clients.find((c) => c.id === v.clientId)?.name ?? 'Cliente não encontrado'}${v.brokerId ? ` · ${brokers.find((b) => b.id === v.brokerId)?.name ?? 'Corretor não encontrado'}` : ''}`
  const resetMessage = (t: Tab) => { setTab(t); setMessage('') }
  const actions = (editing: boolean, cancel: () => void) => <div className="flex items-center gap-3">
    <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : editing ? 'Salvar alterações' : 'Adicionar'}</Button>
    {editing && <Button type="button" variant="outline" onClick={cancel}>Cancelar edição</Button>}
    {message && <span role="status" className="text-sm">{message}</span>}
  </div>
  return <>
    <PageTitle>CRM</PageTitle>
    <nav className="mb-6 flex flex-wrap gap-2" aria-label="Áreas do CRM">
      {(Object.keys(labels) as Tab[]).map((t) => <Button key={t} type="button" variant={tab === t ? 'default' : 'outline'} onClick={() => resetMessage(t)}>{labels[t]}</Button>)}
    </nav>
    {queries.some((q) => q.isError) && <p role="alert" className="mb-4 text-destructive">Não foi possível carregar os dados do CRM. Atualize a página para tentar novamente.</p>}
    {queries.some((q) => q.isLoading) ? <p>Carregando CRM…</p> : <>
      {tab === 'clientes' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('clients', client.id, { name: client.name, email: client.email, phone: client.phone })}>
          <h2 className="text-lg font-bold">{client.id ? 'Editar cliente' : 'Novo cliente'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><ContactFields value={client} onChange={(v) => setClient({ ...client, ...v })} /></Card>
          {actions(!!client.id, () => setClient({ id: 0, ...emptyContact }))}
        </form>
        <div className="grid gap-3">{clients.map((c) => <Card key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{c.name} <span className="text-xs text-muted-foreground">#{c.id}</span></p><p className="text-sm">{[c.email, c.phone].filter(Boolean).join(' · ') || 'Sem contato informado'}</p>{c.leadId && <p className="text-xs text-muted-foreground">Originado do contato #{c.leadId}</p>}</div>
          <Button type="button" variant="outline" onClick={() => { setClient(c); setMessage('') }}>Editar</Button>
        </Card>)}</div>
      </>}
      {tab === 'corretores' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('brokers', broker.id, { name: broker.name, email: broker.email, phone: broker.phone, creci: broker.creci })}>
          <h2 className="text-lg font-bold">{broker.id ? 'Editar corretor' : 'Novo corretor'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><ContactFields value={broker} onChange={(v) => setBroker({ ...broker, ...v })} />
            <Field label="CRECI"><Input maxLength={80} value={broker.creci} onChange={(e) => setBroker({ ...broker, creci: e.target.value })} /></Field>
          </Card>{actions(!!broker.id, () => setBroker({ id: 0, ...emptyContact, creci: '' }))}
        </form>
        <div className="grid gap-3">{brokers.map((b) => <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{b.name}</p><p className="text-sm">{[b.creci, b.email, b.phone].filter(Boolean).join(' · ')}</p></div>
          <Button type="button" variant="outline" onClick={() => { setBroker(b); setMessage('') }}>Editar</Button>
        </Card>)}</div>
      </>}
      {tab === 'atendimentos' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('interactions', 0, { ...relationBody(interaction), description: interaction.description })}>
          <h2 className="text-lg font-bold">Registrar atendimento</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><Relations value={interaction} onChange={(v) => setInteraction({ ...interaction, ...v })} clients={clients} brokers={brokers} />
            <Field label="Descrição *" className="sm:col-span-2"><Textarea required maxLength={4000} value={interaction.description} onChange={(e) => setInteraction({ ...interaction, description: e.target.value })} /></Field>
          </Card>{actions(false, () => {})}
        </form>
        <div className="grid gap-3">{interactionQuery.data?.map((i) => <Card key={i.id} className="p-4"><p className="font-bold">{relationLabel(i)}</p>
          <p className="text-xs text-muted-foreground">{new Date(i.createdAt).toLocaleString('pt-BR')}</p><p className="mt-2 whitespace-pre-line">{i.description}</p></Card>)}</div>
      </>}
      {tab === 'tarefas' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('tasks', task.id, { ...relationBody(task), title: task.title, dueDate: task.dueDate, done: task.done })}>
          <h2 className="text-lg font-bold">{task.id ? 'Editar tarefa' : 'Nova tarefa'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><Relations value={task} onChange={(v) => setTask({ ...task, ...v })} clients={clients} brokers={brokers} />
            <Field label="Tarefa *"><Input required maxLength={200} value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} /></Field>
            <Field label="Data do lembrete *"><Input required type="date" value={task.dueDate} onChange={(e) => setTask({ ...task, dueDate: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={task.done} onChange={(e) => setTask({ ...task, done: e.target.checked })} />Concluída</label>
          </Card>{actions(!!task.id, () => setTask({ id: 0, ...emptyRelation, title: '', dueDate: '', done: false }))}
        </form>
        <p className="mb-3 text-sm text-muted-foreground">Os lembretes aparecem nesta lista; não são enviados por e-mail ou notificação.</p>
        <div className="grid gap-3">{taskQuery.data?.map((t) => <Card key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{t.title}</p><p className="text-sm">{relationLabel(t)} · {t.dueDate.split('-').reverse().join('/')} · {t.done ? 'Concluída' : t.dueDate < localDate() ? 'Atrasada' : t.dueDate === localDate() ? 'Hoje' : 'Pendente'}</p></div>
          <Button type="button" variant="outline" onClick={() => { setTask({ ...t, clientId: String(t.clientId), brokerId: t.brokerId ? String(t.brokerId) : '' }); setMessage('') }}>Editar</Button>
        </Card>)}</div>
      </>}
      {tab === 'negociacoes' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('deals', deal.id, { ...relationBody(deal), title: deal.title, propertyRef: deal.propertyRef, status: deal.status, notes: deal.notes })}>
          <h2 className="text-lg font-bold">{deal.id ? 'Editar negociação' : 'Nova negociação'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><Relations value={deal} onChange={(v) => setDeal({ ...deal, ...v })} clients={clients} brokers={brokers} />
            <Field label="Título *"><Input required maxLength={200} value={deal.title} onChange={(e) => setDeal({ ...deal, title: e.target.value })} /></Field>
            <Field label="Código do imóvel (opcional)"><Input maxLength={100} value={deal.propertyRef} onChange={(e) => setDeal({ ...deal, propertyRef: e.target.value })} /></Field>
            <Field label="Etapa"><Select value={deal.status} onChange={(e) => setDeal({ ...deal, status: e.target.value as DealStatus })}>{Object.entries(statuses).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</Select></Field>
            <Field label="Anotações" className="sm:col-span-2"><Textarea maxLength={4000} value={deal.notes} onChange={(e) => setDeal({ ...deal, notes: e.target.value })} /></Field>
          </Card>{actions(!!deal.id, () => setDeal({ id: 0, ...emptyRelation, title: '', propertyRef: '', status: 'aberta', notes: '' }))}
        </form>
        <div className="grid gap-3">{dealQuery.data?.map((d) => <Card key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{d.title} · {statuses[d.status]}</p><p className="text-sm">{relationLabel(d)}{d.propertyRef && ` · Imóvel ${d.propertyRef}`}</p>{d.notes && <p className="mt-2 whitespace-pre-line text-sm">{d.notes}</p>}</div>
          <Button type="button" variant="outline" onClick={() => { setDeal({ ...d, clientId: String(d.clientId), brokerId: d.brokerId ? String(d.brokerId) : '' }); setMessage('') }}>Editar</Button>
        </Card>)}</div>
      </>}
    </>}
  </>
}
