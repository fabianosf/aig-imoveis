import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Menu, MessageCircle, X, Instagram, Facebook } from 'lucide-react'
import { api } from '@/lib/api'
import { useSite } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/form'
import { Button } from '@/components/ui/button'

type Item = { label: string; href?: string; children?: { label: string; href: string }[] }

export function SiteLayout() {
  const { data } = useSite()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const site = data?.site
  const nav: Item[] = [
    { label: 'Início', href: '/' },
    { label: 'Busca de imóveis', href: '/busca-de-imoveis' },
    { label: 'Imóveis', children: [{ label: 'Venda', href: '/venda' }, { label: 'Favoritos', href: '/favoritos' }] },
    { label: 'Lançamentos', href: '/lancamentos' },
    ...(data?.menu ?? []).map((g) => ({ label: g.group, children: g.items })),
  ]
  const wa = site ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent('Olá! Vim pelo site da ' + site.name + '.')}` : '#'
  const link = 'px-3 py-2 text-sm font-medium text-white/80 hover:text-white transition-colors'

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link to="/" aria-label={site?.name}><img src="/logo.png" alt={site?.name ?? 'AIG Imóveis'} className="h-10 w-auto" /></Link>
          <nav className="hidden items-center lg:flex">
            {nav.map((it) =>
              it.children ? (
                <div key={it.label} className="group relative">
                  <button className={cn(link, 'inline-flex items-center gap-1 cursor-pointer')}>{it.label}<ChevronDown className="size-4" /></button>
                  <div className="invisible absolute left-0 top-full min-w-52 rounded-lg bg-ink-2 py-2 opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                    {it.children.map((c) => <Link key={c.href} to={c.href} className="block px-4 py-2 text-sm text-white/90 hover:bg-ink hover:text-primary">{c.label}</Link>)}
                  </div>
                </div>
              ) : (
                <NavLink key={it.href} to={it.href!} end className={({ isActive }) => cn(link, isActive && 'text-primary')}>{it.label}</NavLink>
              ),
            )}
          </nav>
          <button className="text-white lg:hidden cursor-pointer" aria-label="Menu" onClick={() => setOpen((o) => !o)}>{open ? <X /> : <Menu />}</button>
        </div>
        <AnimatePresence>
        {open && (
          <motion.nav key={pathname} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="max-h-[75vh] overflow-auto border-t border-white/10 bg-ink px-4 pb-4 lg:hidden">
            {nav.map((it) => (
              <div key={it.label} className="py-1">
                {it.children ? (
                  <>
                    <p className="px-3 pt-3 text-xs font-bold uppercase tracking-wide text-primary">{it.label}</p>
                    {it.children.map((c) => <Link key={c.href} to={c.href} onClick={() => setOpen(false)} className="block px-3 py-2 text-white/90">{c.label}</Link>)}
                  </>
                ) : <Link to={it.href!} onClick={() => setOpen(false)} className="block px-3 py-2 font-semibold text-white">{it.label}</Link>}
              </div>
            ))}
          </motion.nav>
        )}
        </AnimatePresence>
      </header>

      <main className="flex-1"><Outlet /></main>

      <footer className="mt-8 bg-ink text-white/70">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-4">
          <div className="grid content-start gap-3">
            <img src="/logo.png" alt="" className="h-12 w-auto" />
            <p className="text-sm">{site?.footerText}</p>
            <div className="flex gap-3">
              {site?.instagram && <a href={site.instagram} target="_blank" rel="noreferrer" aria-label="Instagram" className="hover:text-primary"><Instagram /></a>}
              {site?.facebook && <a href={site.facebook} target="_blank" rel="noreferrer" aria-label="Facebook" className="hover:text-primary"><Facebook /></a>}
            </div>
          </div>
          <div className="grid content-start gap-2 text-sm">
            <p className="font-bold text-white">Contato</p>
            <a href={`tel:${site?.phone.replace(/\D/g, '')}`} className="hover:text-primary">{site?.phone}</a>
            <a href={wa} target="_blank" rel="noreferrer" className="hover:text-primary">WhatsApp {site?.whatsappLabel}</a>
            <p>{site?.address}</p>
            <p>{site?.hours}</p>
          </div>
          <div className="grid content-start gap-2 text-sm">
            <p className="font-bold text-white">Navegue</p>
            <Link to="/busca-de-imoveis" className="hover:text-primary">Busca de imóveis</Link>
            <Link to="/lancamentos" className="hover:text-primary">Lançamentos</Link>
            <Link to="/busco-imovel" className="hover:text-primary">Diga-nos o que busca</Link>
            <Link to="/captacao-do-imovel" className="hover:text-primary">Registre o seu imóvel</Link>
            <Link to="/cidades-atendidas" className="hover:text-primary">Cidades atendidas</Link>
          </div>
          <div className="grid content-start gap-3 text-sm">
            <p className="font-bold text-white">Notícias e oportunidades</p>
            <p>Receba as últimas novidades no seu e-mail.</p>
            <Newsletter />
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs">
          © {new Date().getFullYear()} {site?.name} · {site?.creci} · <Link to="/politica-de-cookies" className="underline">Política de cookies</Link> · <Link to="/admin" className="underline">Área restrita</Link>
        </div>
      </footer>

      <CookieBanner />

      {site && (
        <a href={wa} target="_blank" rel="noreferrer" aria-label="Conversar no WhatsApp"
          className="fixed bottom-5 right-5 z-50 grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-xl hover:scale-105 transition">
          <MessageCircle className="size-7" />
        </a>
      )}
    </div>
  )
}

function CookieBanner() {
  const [open, setOpen] = useState(() => typeof localStorage !== 'undefined' && !localStorage.getItem('aig-cookies'))
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} role="dialog" aria-label="Aviso de cookies"
          className="fixed inset-x-4 bottom-24 z-40 sm:bottom-4 mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl bg-ink/95 p-4 text-sm text-white shadow-2xl backdrop-blur sm:flex-row sm:items-center sm:pr-24">
          <p className="flex-1 text-white/80">Usamos cookies para melhorar sua experiência. Saiba mais na <Link to="/politica-de-cookies" className="font-semibold text-white underline">política de cookies</Link>.</p>
          <Button size="sm" onClick={() => { localStorage.setItem('aig-cookies', '1'); setOpen(false) }}>Aceitar</Button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Newsletter() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  if (done) return <p className="font-semibold text-primary">Inscrição realizada!</p>
  return (
    <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); setError(''); try { await api('/api/leads', { method: 'POST', json: { type: 'newsletter', email } }); setDone(true) } catch { setError('Não foi possível enviar. Tente novamente.') } }}>
      <div className="flex gap-2">
        <Input type="email" required aria-label="Seu e-mail" placeholder="Seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} className="text-ink" />
        <Button type="submit">OK</Button>
      </div>
      {error && <p role="alert" className="text-sm text-white">{error}</p>}
    </form>
  )
}
