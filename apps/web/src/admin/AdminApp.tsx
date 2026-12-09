import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, Home, Inbox, LayoutDashboard, LogOut, Settings, Users, CalendarDays, Target, ChartNoAxesCombined, Contact, MessageCircle, ClipboardList, Banknote, FolderLock, Shield, Upload, ListTodo, CalendarCheck, Percent, Menu } from 'lucide-react'
import { api, type SiteSettings } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Field, Input, Textarea } from '@/components/ui/form'
import { AuditPage, CommissionsPage, DocumentsPage, FinancePage, TeamsPage, TransferPage, WhatsAppCloudPanel } from './Operations'
import { PageTitle } from './shared'
import { PropertiesList, PropertyForm } from './Properties'
import { PageEditor, PagesList } from './Pages'
import Leads from './Leads'
import Crm from './Crm'
import { CommercialOverview, WhatsAppDirectory } from './CommercialOverview'

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState('')
  const m = useMutation({ mutationFn: () => api('/api/auth/login', { method: 'POST', json: { email, password } }), onSuccess: onDone, onError: (e: Error) => setErr(e.message) })
  return (
    <div className="grid min-h-screen place-items-center bg-ink p-4">
      <Card className="grid w-full max-w-sm gap-4 p-6">
        <img src="/logo.png" alt="AIG Imóveis" className="mx-auto h-16 rounded bg-ink p-2" />
        <h1 className="text-center text-xl font-extrabold">Painel administrativo</h1>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); setErr(''); m.mutate() }}>
          <Field label="E-mail"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
          <Field label="Senha"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {err && <p className="text-sm font-semibold text-destructive">{err}</p>}
          <Button type="submit" disabled={m.isPending}>Entrar</Button>
        </form>
        <Link to="/" className="flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground hover:text-ink"><ArrowLeft className="size-4" />Voltar ao site</Link>
      </Card>
    </div>
  )
}

function Dashboard() {
  const { data } = useQuery({ queryKey: ['a-stats'], queryFn: () => api<Record<string, number>>('/api/admin/stats') })
  const card = (label: string, v: number | undefined, warn = false) => (
    <Card className="p-5"><p className={cn('text-3xl font-extrabold', warn && v ? 'text-destructive' : 'text-primary')}>{v ?? '—'}</p><p className="text-sm text-muted-foreground">{label}</p></Card>
  )
  return (
    <>
      <section className="relative isolate mb-6 overflow-hidden rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <img src="/aig-fachada.webp" alt="" className="absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-center sm:w-3/4" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-ink via-ink/95 to-ink/45" />
        <h1 className="text-3xl font-extrabold">Dashboard</h1>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/admin/leads" className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-ink">Abrir leads</Link>
          <Link to="/admin/crm/negociacoes" className="rounded-lg border border-white/50 bg-ink/50 px-4 py-2 text-sm font-semibold">Ver oportunidades</Link>
        </div>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {card('Contatos novos', data?.leadsNovos)}{card('Imóveis publicados', data?.imoveisPublicados)}{card('Imóveis em rascunho', data?.imoveisRascunho)}
        {card('Publicados sem foto', data?.publicadosSemFoto, true)}{card('Publicados sem preço', data?.publicadosSemPreco, true)}{card('Total de contatos', data?.leadsTotal)}
      </div>
      <CommercialOverview />
    </>
  )
}

function PasswordCard() {
  const qc = useQueryClient()
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const m = useMutation({
    mutationFn: () => api('/api/auth/password', { method: 'POST', json: { current, next } }),
    onSuccess: () => { setCurrent(''); setNext(''); setMsg({ ok: true, text: 'Senha alterada!' }); qc.invalidateQueries({ queryKey: ['me'] }) },
    onError: (e: Error) => setMsg({ ok: false, text: e.message }),
  })
  return (
    <form className="grid max-w-2xl gap-4" onSubmit={(e) => { e.preventDefault(); setMsg(null); m.mutate() }}>
      <h2 className="text-xl font-extrabold">Alterar senha</h2>
      <Card className="grid gap-4 p-5">
        <Field label="Senha atual"><Input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label="Nova senha (mínimo 12 caracteres)"><Input type="password" required minLength={12} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      </Card>
      <div className="flex items-center gap-3"><Button type="submit" disabled={m.isPending}>Alterar senha</Button>{msg && <span className={cn('text-sm font-semibold', !msg.ok && 'text-destructive')}>{msg.text}</span>}</div>
    </form>
  )
}

const SETTING_FIELDS: [keyof SiteSettings, string, boolean?][] = [
  ['name', 'Nome da imobiliária'], ['creci', 'CRECI'], ['phone', 'Telefone'], ['whatsapp', 'WhatsApp (só números, com 55 + DDD)'], ['whatsappLabel', 'WhatsApp (como exibir)'],
  ['email', 'E-mail'], ['address', 'Endereço', true], ['hours', 'Horário de atendimento', true], ['mapsEmbedUrl', 'Link de incorporação do Google Maps (https://www.google.com/maps/embed?...)'],
  ['instagram', 'Link do Instagram'], ['facebook', 'Link do Facebook'], ['footerText', 'Texto do rodapé', true],
]

function SettingsPage() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['a-settings'], queryFn: () => api<SiteSettings>('/api/admin/settings') })
  const [s, setS] = useState<SiteSettings | null>(null), [msg, setMsg] = useState('')
  useEffect(() => { if (data) setS(data) }, [data])
  const save = useMutation({ mutationFn: () => api('/api/admin/settings', { method: 'PUT', json: s }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['site'] }); setMsg('Salvo!') }, onError: (e: Error) => setMsg(e.message) })
  if (!s) return null
  return (
    <div className="grid gap-10">
    <form className="grid max-w-2xl gap-6" onSubmit={(e) => { e.preventDefault(); setMsg(''); save.mutate() }}>
      <PageTitle>Configurações do site</PageTitle>
      <Card className="grid gap-4 p-5">
        {SETTING_FIELDS.map(([k, label, area]) => (
          <Field key={k} label={label}>{area ? <Textarea rows={2} value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: e.target.value })} /> : <Input value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}</Field>
        ))}
      </Card>
      <div className="flex items-center gap-3"><Button type="submit" disabled={save.isPending}>Salvar</Button>{msg && <span className="text-sm font-semibold">{msg}</span>}</div>
    </form>
    <PasswordCard />
    </div>
  )
}

export default function AdminApp() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const { data: me, isLoading } = useQuery({ queryKey: ['me'], queryFn: () => api<{ name: string; role: 'admin' | 'corretor'; brokerId: number | null; mustChangePassword: boolean }>('/api/auth/me'), retry: false })
  if (isLoading) return null
  if (!me) return <Login onDone={() => qc.invalidateQueries({ queryKey: ['me'] })} />
  if (me.mustChangePassword) return <div className="mx-auto max-w-3xl p-8">
    <p className="mb-6 font-semibold">Por segurança, altere sua senha antes de acessar o painel.</p><PasswordCard />
    <button className="mt-6 font-semibold text-primary" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }); qc.removeQueries() }}>Sair</button>
  </div>

  const isAdmin = me.role === 'admin'
  const sections = [
    { title: 'Comercial', links: [
      ['/admin', 'Dashboard', LayoutDashboard],
      ['/admin/crm/negociacoes', 'Oportunidades', Target],
      ['/admin/imoveis', 'Imóveis', Home],
      ['/admin/crm/clientes', 'Contatos', Contact],
      ...(isAdmin ? [['/admin/leads', 'Leads', Inbox] as const] : []),
      ['/admin/whatsapp', 'WhatsApp', MessageCircle],
    ] as const },
    { title: 'Operação', links: [
      ['/admin/crm/agenda', 'Agenda', CalendarDays],
      ['/admin/crm/visitas', 'Visitas', CalendarCheck],
      ['/admin/crm/tarefas', 'Tarefas', ListTodo],
      ['/admin/crm/atendimentos', 'Atendimentos', ClipboardList],
      ['/admin/documentos', 'Documentos', FolderLock],
      ...(isAdmin ? [
        ['/admin/crm/corretores', 'Corretores', Users] as const,
        ['/admin/crm/proprietarios', 'Proprietários', Users] as const,
        ['/admin/equipes', 'Equipes', Users] as const,
        ['/admin/financeiro', 'Financeiro', Banknote] as const,
        ['/admin/comissoes', 'Comissões', Percent] as const,
      ] : []),
    ] as const },
    { title: 'Gestão', links: [
      ['/admin/crm/relatorios', 'Relatórios', ChartNoAxesCombined],
      ...(isAdmin ? [
        ['/admin/dados', 'Importação e exportação', Upload] as const,
        ['/admin/auditoria', 'Auditoria', Shield] as const,
        ['/admin/paginas', 'Páginas do site', FileText] as const,
      ] : []),
      ['/admin/configuracoes', 'Configurações', Settings],
    ] as const },
  ]
  return (
    <div className="min-h-screen bg-secondary md:flex">
      <aside className="bg-ink p-4 text-white md:sticky md:top-0 md:h-screen md:overflow-y-auto md:w-64 md:shrink-0">
        <div className="flex items-center justify-between md:mb-5">
          <Link to="/admin" onClick={() => setMenuOpen(false)}><img src="/logo.png" alt="AIG Imóveis" className="h-12" /></Link>
          <button type="button" className="rounded p-2 text-white hover:bg-ink-2 md:hidden" aria-label="Menu do CRM" aria-expanded={menuOpen} aria-controls="crm-nav" onClick={() => setMenuOpen(!menuOpen)}><Menu /></button>
        </div>
        <nav id="crm-nav" className={cn('mt-4 gap-4 md:mt-0 md:grid', menuOpen ? 'grid' : 'hidden')} aria-label="Menu administrativo">
          {sections.map(section => <div key={section.title} className="grid gap-1">
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-white/60">{section.title}</p>
            {section.links.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/admin'} onClick={() => setMenuOpen(false)} className={({ isActive }) => cn('flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold hover:bg-ink-2', isActive && 'bg-primary text-white hover:bg-primary')}><Icon className="size-4 shrink-0" />{label}</NavLink>
            ))}
          </div>)}
          <Link to="/" className="flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold hover:bg-ink-2"><ArrowLeft className="size-4" />Voltar ao site</Link>
          <button className="flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-ink-2 cursor-pointer" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }); qc.removeQueries(); nav('/admin') }}><LogOut className="size-4" />Sair</button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-5 py-3"><span className="text-sm font-bold text-muted-foreground">AIG IMÓVEIS / CRM</span><span className="text-sm font-semibold">{me.name} · {isAdmin ? 'Administrador' : 'Corretor'}</span></header>
        <Routes>
          <Route index element={isAdmin ? <Dashboard /> : <CommercialOverview />} />
          <Route path="imoveis" element={<PropertiesList readOnly={!isAdmin} />} />
          <Route path="imoveis/novo" element={isAdmin ? <PropertyForm /> : <Navigate to="/admin/imoveis" replace />} />
          <Route path="imoveis/:id" element={<PropertyForm readOnly={!isAdmin} />} />
          {isAdmin && <Route path="paginas" element={<PagesList />} />}
          {isAdmin && <Route path="paginas/:id" element={<PageEditor />} />}
          {isAdmin && <Route path="leads" element={<Leads />} />}
          <Route path="contatos" element={<Navigate to={isAdmin ? "/admin/leads" : "/admin/crm/clientes"} replace />} />
          <Route path="crm" element={<Navigate to="/admin/crm/clientes" replace />} />
          <Route path="crm/:section" element={<Crm user={me} />} />
          <Route path="whatsapp" element={<><PageTitle>WhatsApp</PageTitle>{isAdmin && <WhatsAppCloudPanel />}<WhatsAppDirectory /></>} />
          <Route path="documentos" element={<DocumentsPage admin={isAdmin} />} />
          {isAdmin && <Route path="equipes" element={<TeamsPage />} />}
          {isAdmin && <Route path="financeiro" element={<FinancePage />} />}
          {isAdmin && <Route path="comissoes" element={<CommissionsPage />} />}
          {isAdmin && <Route path="auditoria" element={<AuditPage />} />}
          {isAdmin && <Route path="dados" element={<TransferPage />} />}
          <Route path="configuracoes" element={isAdmin ? <SettingsPage /> : <PasswordCard />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  )
}
