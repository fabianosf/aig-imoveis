import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, Home, Inbox, LayoutDashboard, LogOut, Settings, Users } from 'lucide-react'
import { api, type SiteSettings } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Field, Input, Textarea } from '@/components/ui/form'
import { PageTitle } from './shared'
import { PropertiesList, PropertyForm } from './Properties'
import { PageEditor, PagesList } from './Pages'
import Leads from './Leads'
import Crm from './Crm'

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
      <PageTitle>Painel</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {card('Contatos novos', data?.leadsNovos)}{card('Imóveis publicados', data?.imoveisPublicados)}{card('Imóveis em rascunho', data?.imoveisRascunho)}
        {card('Publicados sem foto', data?.publicadosSemFoto, true)}{card('Publicados sem preço', data?.publicadosSemPreco, true)}{card('Total de contatos', data?.leadsTotal)}
      </div>
    </>
  )
}

function PasswordCard() {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const m = useMutation({
    mutationFn: () => api('/api/auth/password', { method: 'POST', json: { current, next } }),
    onSuccess: () => { setCurrent(''); setNext(''); setMsg({ ok: true, text: 'Senha alterada!' }) },
    onError: (e: Error) => setMsg({ ok: false, text: e.message }),
  })
  return (
    <form className="grid max-w-2xl gap-4" onSubmit={(e) => { e.preventDefault(); setMsg(null); m.mutate() }}>
      <h2 className="text-xl font-extrabold">Alterar senha</h2>
      <Card className="grid gap-4 p-5">
        <Field label="Senha atual"><Input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label="Nova senha (mínimo 8 caracteres)"><Input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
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
  const { data: me, isLoading } = useQuery({ queryKey: ['me'], queryFn: () => api<{ name: string }>('/api/auth/me'), retry: false })
  if (isLoading) return null
  if (!me) return <Login onDone={() => qc.invalidateQueries({ queryKey: ['me'] })} />

  const links = [['/admin', 'Painel', LayoutDashboard], ['/admin/imoveis', 'Imóveis', Home], ['/admin/paginas', 'Páginas', FileText], ['/admin/contatos', 'Contatos', Inbox], ['/admin/crm', 'CRM', Users], ['/admin/configuracoes', 'Configurações', Settings]] as const
  return (
    <div className="min-h-screen bg-secondary md:flex">
      <aside className="bg-ink p-4 text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
        <img src="/logo.png" alt="AIG Imóveis" className="mb-4 h-14" />
        <nav className="flex gap-1 overflow-x-auto md:grid">
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'} className={({ isActive }) => cn('flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold hover:bg-ink-2', isActive && 'bg-primary hover:bg-primary')}><Icon className="size-4" />{label}</NavLink>
          ))}
          <Link to="/" className="flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold hover:bg-ink-2"><ArrowLeft className="size-4" />Voltar ao site</Link>
          <button className="flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-ink-2 cursor-pointer" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }); qc.removeQueries(); nav('/admin') }}><LogOut className="size-4" />Sair</button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="imoveis" element={<PropertiesList />} />
          <Route path="imoveis/:id" element={<PropertyForm />} />
          <Route path="paginas" element={<PagesList />} />
          <Route path="paginas/:id" element={<PageEditor />} />
          <Route path="contatos" element={<Leads />} />
          <Route path="crm" element={<Crm />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  )
}
