import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Card, Input } from '@/components/ui/form'
import { whatsappUrl } from './whatsapp'

type Client = { id: number; name: string; phone: string; email: string }
type Task = { id: number; title: string; dueDate: string; dueTime: string; done: boolean; kind: string; clientId: number }
type Report = { stages: {status: string; count: number}[] }
const stages = [['aberta','Novo contato'],['visita','Visita'],['proposta','Proposta'],['ganha','Ganha'],['perdida','Perdida']]
export function CommercialOverview() {
  const clients = useQuery({queryKey:['crm','clients'],queryFn:()=>api<Client[]>('/api/admin/crm/clients')})
  const tasks = useQuery({queryKey:['crm','tasks'],queryFn:()=>api<Task[]>('/api/admin/crm/tasks')})
  const report = useQuery({queryKey:['crm','reports'],queryFn:()=>api<Report>('/api/admin/crm/reports')})
  const today = new Date().toLocaleDateString('sv-SE')
  const pending = tasks.data?.filter(t=>!t.done) ?? []
  const upcoming = [...pending].sort((a,b)=>(a.dueDate+a.dueTime).localeCompare(b.dueDate+b.dueTime))
  const count = (s:string)=>report.data?.stages.find(x=>x.status===s)?.count ?? 0
  const max = Math.max(1,...stages.map(([s])=>count(s)))
  return <section className="mt-6 grid gap-4">
    <h2 className="text-xl font-bold">Visão comercial</h2>
    {[clients,tasks,report].some(q=>q.isError) && <p role="alert" className="text-destructive">Não foi possível carregar todos os indicadores.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([['Contatos',clients.data?.length,'clientes'],['Oportunidades ativas',report.data ? count('aberta')+count('visita')+count('proposta'):undefined,'negociacoes'],['Visitas pendentes',tasks.data ? pending.filter(t=>t.kind==='visita').length:undefined,'visitas'],['Tarefas atrasadas',tasks.data ? pending.filter(t=>t.dueDate<today).length:undefined,'tarefas']] as const).map(([label,n,path])=><Link key={label} to={`/admin/crm/${path}`}><Card className="p-5 hover:border-primary"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold text-primary">{n??'—'}</p></Card></Link>)}</div>
    <div className="grid gap-4 lg:grid-cols-2"><Card className="p-5"><h3 className="mb-4 font-bold">Funil de vendas</h3>{report.data ? stages.map(([s,label])=><div key={s} className="mb-3"><div className="flex justify-between text-sm"><span>{label}</span><strong>{count(s)}</strong></div><div className="mt-1 h-2 rounded bg-secondary"><div className="h-2 rounded bg-primary" style={{width:`${count(s)/max*100}%`}} /></div></div>):<p>Indicadores indisponíveis.</p>}<Link className="text-sm font-bold text-primary" to="/admin/crm/negociacoes">Abrir oportunidades →</Link></Card>
    <Card className="p-5"><h3 className="mb-4 font-bold">Próximas atividades e atrasos</h3>{tasks.data && !upcoming.length && <p className="text-sm text-muted-foreground">Nenhuma atividade pendente.</p>}{upcoming.slice(0,6).map(t=><div key={t.id} className="border-b py-3"><p className="font-semibold">{t.title}</p><p className="text-sm text-muted-foreground">{t.dueDate.split('-').reverse().join('/')} {t.dueTime} · {clients.data?.find(c=>c.id===t.clientId)?.name ?? 'Cliente'} {t.dueDate<today && '· Atrasada'}</p></div>)}<Link className="mt-4 inline-block text-sm font-bold text-primary" to="/admin/crm/agenda">Abrir agenda →</Link></Card></div>
  </section>
}
export function WhatsAppDirectory(){
  const [search,setSearch]=useState('')
  const q=useQuery({queryKey:['crm','clients'],queryFn:()=>api<Client[]>('/api/admin/crm/clients')})
  const rows=q.data?.filter(c=>[c.name,c.phone,c.email].join(' ').toLowerCase().includes(search.toLowerCase())) ?? []
  return <><h2 className="mb-3 text-lg font-bold">Conversas no WhatsApp</h2><p className="mb-4 text-sm text-muted-foreground">Abra o WhatsApp para continuar o atendimento com um contato.</p><Input className="mb-4 max-w-md" placeholder="Buscar contato" value={search} onChange={e=>setSearch(e.target.value)}/>{q.isError && <p role="alert">Falha ao carregar contatos.</p>}{q.isLoading && <p>Carregando…</p>}{q.data && !rows.length && <p>Nenhum contato encontrado.</p>}<div className="grid gap-3">{rows.map(c=><Card key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-bold">{c.name}</p><p className="text-sm">{c.phone || 'Sem telefone'}</p></div>{whatsappUrl(c.phone)?<a className="rounded-md bg-green-700 px-4 py-2 text-sm font-bold text-white" href={whatsappUrl(c.phone)} target="_blank" rel="noreferrer">Abrir conversa</a>:<span className="text-sm text-muted-foreground">Telefone inválido ou ausente</span>}</Card>)}</div></>
}
