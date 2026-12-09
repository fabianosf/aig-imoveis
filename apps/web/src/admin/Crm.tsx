import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, Field, Input, Select, Textarea } from '@/components/ui/form'
import { PageTitle } from './shared'
import { useNavigate, useParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { whatsappUrl } from './whatsapp'

type Client = { id: number; name: string; email: string; phone: string; leadId: number | null; brokerId: number | null }
type Broker = { id: number; name: string; email: string; phone: string; creci: string; userId: number | null }
type Owner = { id: number; name: string; email: string; phone: string; notes: string }
type Account = { brokerId: number; email: string; active: boolean }
type Relation = { clientId: number; brokerId: number | null }
type Interaction = Relation & { id: number; description: string; createdAt: string }
type Task = Relation & { id: number; title: string; dueDate: string; dueTime: string; kind: 'tarefa' | 'visita'; done: boolean; propertyRef: string; location: string }
type Deal = Relation & { id: number; title: string; status: DealStatus; notes: string; propertyRef: string }
type DealStatus = 'aberta' | 'visita' | 'proposta' | 'ganha' | 'perdida'
type Tab = 'clientes' | 'corretores' | 'proprietarios' | 'atendimentos' | 'agenda' | 'visitas' | 'tarefas' | 'negociacoes' | 'relatorios'
type Report = { stages: { status: DealStatus; count: number }[]; leads: number | null; popular: { ref: string; title: string; count: number }[]; byBroker: { name: string; status: DealStatus; count: number }[] }

const labels: Record<Tab, string> = { clientes: 'Clientes', corretores: 'Corretores', proprietarios: 'Proprietários', atendimentos: 'Atendimentos', agenda: 'Agenda', visitas: 'Visitas', tarefas: 'Tarefas', negociacoes: 'Oportunidades', relatorios: 'Relatórios' }
const statuses: Record<DealStatus, string> = { aberta: 'Novo contato', visita: 'Visita', proposta: 'Proposta', ganha: 'Fechada', perdida: 'Perdida' }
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
    <Field label="Cliente *"><Select required value={value.clientId} onChange={(e) => { const client = clients.find((c) => c.id === Number(e.target.value)); onChange({ clientId: e.target.value, brokerId: client?.brokerId ? String(client.brokerId) : '' }) }}>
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

export default function Crm({ user }: { user: { role: 'admin' | 'corretor'; brokerId: number | null } }) {
  const isAdmin = user.role === 'admin'
  const { section } = useParams()
  const navigate = useNavigate()
  const allowed = (Object.keys(labels) as Tab[]).filter(t => isAdmin || !['corretores', 'proprietarios'].includes(t))
  const tab = allowed.includes(section as Tab) ? section as Tab : 'clientes'
  const setTab = (t: Tab) => navigate(`/admin/crm/${t}`)
  const [dealSearch, setDealSearch] = useState('')
  const [taskFilter, setTaskFilter] = useState('todos')
  const [agendaDate, setAgendaDate] = useState('')
  const [client, setClient] = useState({ id: 0, ...emptyContact, brokerId: '' })
  const [clientSearch, setClientSearch] = useState('')
  const [historyClient, setHistoryClient] = useState('')
  const [broker, setBroker] = useState({ id: 0, ...emptyContact, creci: '' })
  const [owner, setOwner] = useState({ id: 0, ...emptyContact, notes: '' })
  const [account, setAccount] = useState({ brokerId: '', email: '', password: '' })
  const [interaction, setInteraction] = useState({ ...emptyRelation, description: '' })
  const [task, setTask] = useState<{ id: number; clientId: string; brokerId: string; title: string; dueDate: string; dueTime: string; kind: 'tarefa' | 'visita'; done: boolean; propertyRef: string; location: string }>({ id: 0, ...emptyRelation, title: '', dueDate: '', dueTime: '', kind: 'tarefa', done: false, propertyRef: '', location: '' })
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
  const ownerQuery = useQuery({ queryKey: ['crm', 'owners'], enabled: isAdmin, queryFn: () => api<Owner[]>('/api/admin/crm/owners') })
  const accountQuery = useQuery({ queryKey: ['crm', 'accounts'], enabled: isAdmin, queryFn: () => api<Account[]>('/api/admin/crm/accounts') })
  const reportQuery = useQuery({ queryKey: ['crm', 'reports'], queryFn: () => api<Report>('/api/admin/crm/reports') })
  const clients = clientQuery.data ?? [], brokers = brokerQuery.data ?? []
  const queries = [clientQuery, brokerQuery, interactionQuery, taskQuery, dealQuery, reportQuery, ...(isAdmin ? [ownerQuery, accountQuery] : [])]
  const save = useMutation({
    mutationFn: ({ resource, id, body }: { resource: string; id: number; body: object }) =>
      api(`/api/admin/crm/${resource}${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', json: body }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['crm', vars.resource] })
      if (vars.resource === 'clients') setClient({ id: 0, ...emptyContact, brokerId: '' })
      if (vars.resource === 'brokers') setBroker({ id: 0, ...emptyContact, creci: '' })
      if (vars.resource === 'owners') setOwner({ id: 0, ...emptyContact, notes: '' })
      if (vars.resource === 'interactions') setInteraction({ ...emptyRelation, description: '' })
      if (vars.resource === 'tasks') setTask({ id: 0, ...emptyRelation, title: '', dueDate: '', dueTime: '', kind: 'tarefa', done: false, propertyRef: '', location: '' })
      if (vars.resource === 'deals') setDeal({ id: 0, ...emptyRelation, title: '', propertyRef: '', status: 'aberta', notes: '' })
      setMessage('Salvo!')
      qc.invalidateQueries({ queryKey: ['crm', 'reports'] })
    },
    onError: (error: Error) => setMessage(error.message),
  })
  const moveStage = useMutation({
    mutationFn: ({ id, status }: { id: number; status: DealStatus }) => api(`/api/admin/crm/deals/${id}/stage`, { method: 'PATCH', json: { status } }),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ['crm', 'deals'] }), qc.invalidateQueries({ queryKey: ['crm', 'reports'] })])
    },
  })
  const accountMutation = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: 'POST' | 'PATCH' | 'PUT'; body: object }) => api(`/api/admin/crm/brokers/${path}`, { method, json: body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['crm', 'accounts'] }); qc.invalidateQueries({ queryKey: ['crm', 'brokers'] }); setAccount({ brokerId: '', email: '', password: '' }); setMessage('Acesso atualizado!') },
    onError: (error: Error) => setMessage(error.message),
  })
  const submit = (resource: string, id: number, body: object) => (e: FormEvent) => {
    e.preventDefault(); setMessage(''); save.mutate({ resource, id, body })
  }
  const relationBody = (v: { clientId: string; brokerId: string }) => ({ clientId: Number(v.clientId), brokerId: v.brokerId ? Number(v.brokerId) : null })
  const relationLabel = (v: Relation) => `${clients.find((c) => c.id === v.clientId)?.name ?? 'Cliente não encontrado'}${v.brokerId ? ` · ${brokers.find((b) => b.id === v.brokerId)?.name ?? 'Corretor não encontrado'}` : ''}`
  const filteredDeals = (dealQuery.data ?? []).filter(d => [d.title, d.propertyRef, relationLabel(d)].join(' ').toLowerCase().includes(dealSearch.toLowerCase()))
  const taskKind = tab === 'visitas' ? 'visita' : 'tarefa'
  const filteredTasks = (taskQuery.data ?? []).filter(t => tab === 'agenda' || t.kind === taskKind).filter(t => !agendaDate || tab !== 'agenda' || t.dueDate === agendaDate).filter(t => taskFilter === 'todos' || (taskFilter === 'concluidas' ? t.done : !t.done && (taskFilter !== 'hoje' || t.dueDate === localDate()) && (taskFilter !== 'atrasadas' || t.dueDate < localDate())))
  const resetMessage = (t: Tab) => { setTab(t); setMessage('') }
  const actions = (editing: boolean, cancel: () => void) => <div className="flex items-center gap-3">
    <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : editing ? 'Salvar alterações' : 'Adicionar'}</Button>
    {editing && <Button type="button" variant="outline" onClick={cancel}>Cancelar edição</Button>}
    {message && <span role="status" className="text-sm">{message}</span>}
  </div>
  return <>
    <PageTitle>{labels[tab]}</PageTitle>

    {!!taskQuery.data?.filter((t) => !t.done && t.dueDate <= localDate()).length && <button type="button" className="mb-4 rounded-xl bg-secondary px-4 py-3 text-left font-semibold text-primary" onClick={() => resetMessage('agenda')}>
      {taskQuery.data.filter((t) => !t.done && t.dueDate <= localDate()).length} lembrete(s) para hoje ou atrasado(s). Abrir agenda.
    </button>}
    {queries.some((q) => q.isError) && <p role="alert" className="mb-4 text-destructive">Não foi possível carregar os dados do CRM. Atualize a página para tentar novamente.</p>}
    {queries.some((q) => q.isLoading) ? <p>Carregando CRM…</p> : <>
      {tab === 'clientes' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('clients', client.id, { name: client.name, email: client.email, phone: client.phone, brokerId: isAdmin ? (client.brokerId ? Number(client.brokerId) : null) : user.brokerId })}>
          <h2 className="text-lg font-bold">{client.id ? 'Editar cliente' : 'Novo cliente'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><ContactFields value={client} onChange={(v) => setClient({ ...client, ...v })} />
            {isAdmin && <Field label="Corretor responsável"><Select value={client.brokerId} onChange={(e) => setClient({ ...client, brokerId: e.target.value })}><option value="">Não atribuído</option>{brokers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>}
          </Card>
          {actions(!!client.id, () => setClient({ id: 0, ...emptyContact, brokerId: '' }))}
        </form>
        <Input className="mb-4 max-w-md" placeholder="Buscar por nome, e-mail ou telefone" value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} />
        <div className="grid gap-3">{clients.filter((c) => [c.name, c.email, c.phone].some((v) => v.toLocaleLowerCase('pt-BR').includes(clientSearch.toLocaleLowerCase('pt-BR')))).map((c) => <Card key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{c.name} <span className="text-xs text-muted-foreground">#{c.id}</span></p><p className="text-sm">{[c.email, c.phone].filter(Boolean).join(' · ') || 'Sem contato informado'}</p><p className="text-xs text-muted-foreground">{c.leadId ? `Originado do contato #${c.leadId} · ` : ''}{brokers.find((b) => b.id === c.brokerId)?.name ?? 'Sem corretor atribuído'}</p></div>
          <div className="flex flex-wrap gap-2">{whatsappUrl(c.phone) && <a className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm font-semibold text-green-700" href={whatsappUrl(c.phone)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a>}<Button type="button" variant="outline" onClick={() => { setHistoryClient(String(c.id)); setTab('atendimentos'); setMessage('') }}>Histórico</Button><Button type="button" variant="outline" onClick={() => { setClient({ ...c, brokerId: c.brokerId ? String(c.brokerId) : '' }); setMessage('') }}>Editar</Button></div>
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
        <form className="mt-8 grid max-w-3xl gap-4" onSubmit={(e) => {
          e.preventDefault(); setMessage('')
          const current = accountQuery.data?.find((a) => a.brokerId === Number(account.brokerId))
          accountMutation.mutate(current
            ? { path: `${account.brokerId}/password`, method: 'PUT', body: { password: account.password } }
            : { path: `${account.brokerId}/account`, method: 'POST', body: { email: account.email, password: account.password } })
        }}>
          <h2 className="text-lg font-bold">Acesso individual</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Corretor"><Select required value={account.brokerId} onChange={(e) => setAccount({ brokerId: e.target.value, email: '', password: '' })}><option value="">Selecione</option>{brokers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            {!accountQuery.data?.some((a) => a.brokerId === Number(account.brokerId)) && <Field label="E-mail de acesso"><Input type="email" required value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} /></Field>}
            <Field label="Senha (mínimo 12 caracteres)"><Input type="password" required minLength={12} maxLength={72} autoComplete="new-password" value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} /></Field>
          </Card><div className="flex items-center gap-3"><Button disabled={accountMutation.isPending}>Criar acesso ou trocar senha</Button>{message && <span role="status">{message}</span>}</div>
        </form>
        <div className="mt-4 grid gap-3">{accountQuery.data?.map((a) => <Card key={a.brokerId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p>{brokers.find((b) => b.id === a.brokerId)?.name} · {a.email} · {a.active ? 'Ativo' : 'Desativado'}</p>
          <Button type="button" variant="outline" disabled={accountMutation.isPending} onClick={() => { setMessage(''); accountMutation.mutate({ path: `${a.brokerId}/account`, method: 'PATCH', body: { active: !a.active } }) }}>{a.active ? 'Desativar acesso' : 'Ativar acesso'}</Button>
        </Card>)}</div>
      </>}
      {tab === 'proprietarios' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('owners', owner.id, { name: owner.name, email: owner.email, phone: owner.phone, notes: owner.notes })}>
          <h2 className="text-lg font-bold">{owner.id ? 'Editar proprietário' : 'Novo proprietário'}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><ContactFields value={owner} onChange={(v) => setOwner({ ...owner, ...v })} />
            <Field label="Anotações" className="sm:col-span-2"><Textarea maxLength={4000} value={owner.notes} onChange={(e) => setOwner({ ...owner, notes: e.target.value })} /></Field>
          </Card>{actions(!!owner.id, () => setOwner({ id: 0, ...emptyContact, notes: '' }))}
        </form>
        <div className="grid gap-3">{ownerQuery.data?.map((o) => <Card key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{o.name}</p><p className="text-sm">{[o.email, o.phone].filter(Boolean).join(' · ')}</p>{o.notes && <p className="whitespace-pre-line text-sm">{o.notes}</p>}</div>
          <Button type="button" variant="outline" onClick={() => { setOwner(o); setMessage('') }}>Editar</Button>
        </Card>)}</div>
      </>}
      {tab === 'atendimentos' && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('interactions', 0, { ...relationBody(interaction), description: interaction.description })}>
          <h2 className="text-lg font-bold">Registrar atendimento</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><Relations value={interaction} onChange={(v) => setInteraction({ ...interaction, ...v })} clients={clients} brokers={brokers} />
            <Field label="Descrição *" className="sm:col-span-2"><Textarea required maxLength={4000} value={interaction.description} onChange={(e) => setInteraction({ ...interaction, description: e.target.value })} /></Field>
          </Card>{actions(false, () => {})}
        </form>
        <Field label="Filtrar histórico por cliente"><Select className="mb-4 max-w-md" value={historyClient} onChange={(e) => setHistoryClient(e.target.value)}><option value="">Todos</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <div className="grid gap-3">{interactionQuery.data?.filter((i) => !historyClient || String(i.clientId) === historyClient).map((i) => <Card key={i.id} className="p-4"><p className="font-bold">{relationLabel(i)}</p>
          <p className="text-xs text-muted-foreground">{new Date(i.createdAt).toLocaleString('pt-BR')}</p><p className="mt-2 whitespace-pre-line">{i.description}</p></Card>)}</div>
      </>}
      {(tab === 'agenda' || tab === 'visitas' || tab === 'tarefas') && <>
        <form className="mb-6 grid max-w-3xl gap-4" onSubmit={submit('tasks', task.id, { ...relationBody(task), title: task.title, dueDate: task.dueDate, dueTime: task.dueTime, kind: tab === 'agenda' ? task.kind : taskKind, done: task.done, propertyRef: task.propertyRef, location: task.location })}>
          <h2 className="text-lg font-bold">{tab === 'visitas' ? (task.id ? 'Editar visita' : 'Nova visita') : (task.id ? 'Editar atividade' : 'Nova atividade')}</h2>
          <Card className="grid gap-4 p-5 sm:grid-cols-2"><Relations value={task} onChange={(v) => setTask({ ...task, ...v })} clients={clients} brokers={brokers} />
            <Field label="Título *"><Input required maxLength={200} value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} /></Field>
            <Field label="Data do lembrete *"><Input required type="date" value={task.dueDate} onChange={(e) => setTask({ ...task, dueDate: e.target.value })} /></Field>
            <Field label="Horário"><Input type="time" value={task.dueTime} onChange={(e) => setTask({ ...task, dueTime: e.target.value })} /></Field>
            {tab === 'agenda' && <Field label="Tipo"><Select value={task.kind} onChange={(e) => setTask({ ...task, kind: e.target.value as 'tarefa' | 'visita' })}><option value="tarefa">Tarefa</option><option value="visita">Visita</option></Select></Field>}
            {(tab === 'visitas' || (tab === 'agenda' && task.kind === 'visita')) && <>
              <Field label="Código do imóvel"><Input maxLength={100} value={task.propertyRef} onChange={e => setTask({ ...task, propertyRef: e.target.value })} /></Field>
              <Field label="Local da visita"><Input maxLength={240} value={task.location} onChange={e => setTask({ ...task, location: e.target.value })} /></Field>
            </>}
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={task.done} onChange={(e) => setTask({ ...task, done: e.target.checked })} />Concluída</label>
          </Card>{actions(!!task.id, () => setTask({ id: 0, ...emptyRelation, title: '', dueDate: '', dueTime: '', kind: 'tarefa', done: false, propertyRef: '', location: '' }))}
        </form>
        {tab === 'agenda' && <div className="mb-3 flex max-w-sm items-end gap-2">
          <Field label="Filtrar por data"><Input type="date" value={agendaDate} onChange={e => setAgendaDate(e.target.value)} /></Field>
          {agendaDate && <Button type="button" variant="outline" onClick={() => setAgendaDate('')}>Limpar data</Button>}
        </div>}
        <Select aria-label="Situação da atividade" className="mb-4 max-w-xs" value={taskFilter} onChange={e => setTaskFilter(e.target.value)}><option value="pendentes">Pendentes</option><option value="hoje">Hoje</option><option value="atrasadas">Atrasadas</option><option value="concluidas">Concluídas</option><option value="todos">Todas</option></Select>
        {!filteredTasks.length && <p className="py-6 text-muted-foreground">Nenhuma atividade neste filtro.</p>}
        <div className="grid gap-3">{filteredTasks.map((t) => <Card key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-bold">{t.kind === 'visita' ? 'Visita: ' : ''}{t.title}</p><p className="text-sm">{relationLabel(t)} · {t.dueDate.split('-').reverse().join('/')}{t.dueTime && ` às ${t.dueTime}`}{t.propertyRef && ` · Imóvel ${t.propertyRef}`}{t.location && ` · ${t.location}`} · {t.done ? 'Concluída' : t.dueDate < localDate() ? 'Atrasada' : t.dueDate === localDate() ? 'Hoje' : 'Pendente'}</p></div>
          <div className="flex gap-2"><Button type="button" disabled={save.isPending} onClick={() => save.mutate({resource: 'tasks', id: t.id, body: {...t, done: !t.done}})}>{t.done ? 'Reabrir' : 'Concluir'}</Button><Button type="button" variant="outline" onClick={() => { setTask({ ...t, clientId: String(t.clientId), brokerId: t.brokerId ? String(t.brokerId) : '' }); setMessage('') }}>Editar</Button></div>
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
        {moveStage.error && <p role="alert" className="mb-3 text-destructive">{moveStage.error.message}</p>}
        <Input className="mb-4 max-w-md" placeholder="Buscar oportunidade, cliente ou imóvel" value={dealSearch} onChange={e => setDealSearch(e.target.value)} />
        <div className="grid grid-cols-[repeat(5,minmax(220px,1fr))] gap-3 overflow-x-auto pb-3">{(Object.keys(statuses) as DealStatus[]).map((status) => <section key={status} className="rounded-xl border bg-white/60 p-3"
          onDragOver={e => { if (e.dataTransfer.types.includes('application/x-aig-deal')) e.preventDefault() }}
          onDrop={e => {
            e.preventDefault()
            const id = Number(e.dataTransfer.getData('application/x-aig-deal'))
            if (!moveStage.isPending && filteredDeals.some(deal => deal.id === id && deal.status !== status)) moveStage.mutate({ id, status })
          }}><h3 className="mb-3 font-bold">{statuses[status]} ({filteredDeals.filter((d) => d.status === status).length ?? 0})</h3><div className="grid gap-3">{filteredDeals.filter((d) => d.status === status).map((d) => <Card key={d.id} draggable={!moveStage.isPending} onDragStart={e => {
          e.dataTransfer.setData('application/x-aig-deal', String(d.id))
          e.dataTransfer.effectAllowed = 'move'
        }} className="flex flex-wrap items-center justify-between gap-3 p-4 shadow-sm">
          <div><p className="font-bold">{d.title} · {statuses[d.status]}</p><p className="text-sm">{relationLabel(d)}{d.propertyRef && ` · Imóvel ${d.propertyRef}`}</p>{d.notes && <p className="mt-2 whitespace-pre-line text-sm">{d.notes}</p>}</div>
          <Select aria-label="Mover oportunidade" value={d.status} disabled={moveStage.isPending} onChange={e => moveStage.mutate({ id: d.id, status: e.target.value as DealStatus })}>{Object.entries(statuses).map(([v,label]) => <option key={v} value={v}>{label}</option>)}</Select><Button type="button" variant="outline" onClick={() => { setDeal({ ...d, clientId: String(d.clientId), brokerId: d.brokerId ? String(d.brokerId) : '' }); setMessage('') }}>Editar</Button>
        </Card>)}</div></section>)}</div>
      </>}
      {tab === 'relatorios' && reportQuery.data && <>
        <h2 className="mb-3 text-lg font-bold">Negociações por etapa</h2>
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{(Object.keys(statuses) as DealStatus[]).map((s) => <Card key={s} className="p-4"><p className="text-2xl font-bold">{reportQuery.data.stages.find((v) => v.status === s)?.count ?? 0}</p><p>{statuses[s]}</p></Card>)}</div>
        {isAdmin && <><p className="mb-4">Contatos recebidos: <strong>{reportQuery.data.leads}</strong></p><h2 className="text-lg font-bold">Imóveis com mais contatos de interesse</h2>
          <p className="mb-3 text-sm text-muted-foreground">Contagem de formulários de interesse enviados.</p>
          <div className="grid gap-2">{reportQuery.data.popular.map((p) => <Card key={p.ref} className="p-4">{p.title} · cód. {p.ref} · {p.count} contato(s)</Card>)}</div>
          <h2 className="mb-3 mt-6 text-lg font-bold">Negociações por corretor</h2>
          <div className="grid gap-2">{reportQuery.data.byBroker.map((b) => <Card key={`${b.name}-${b.status}`} className="p-4">{b.name} · {statuses[b.status]} · {b.count}</Card>)}</div>
        </>}
      </>}
    </>}
  </>
}
