import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageCircle } from 'lucide-react'
import { api, qs, type Lead, type Paged } from '@/lib/api'
import { Card, Select, Textarea } from '@/components/ui/form'
import { PageTitle, Pager } from './shared'

const TYPES: Record<string, string> = { contato: 'Contato', busco: 'Busco imóvel', captacao: 'Anunciar imóvel', recrutamento: 'Recrutamento', newsletter: 'Newsletter', interesse: 'Interesse em imóvel' }
const STATUS: Record<string, string> = { novo: 'Novo', em_atendimento: 'Em atendimento', fechado: 'Fechado', descartado: 'Descartado' }
const DATA_LABEL: Record<string, string> = { tipo: 'Tipo', dormitorios: 'Dormitórios', negocio: 'Negócio', cidade: 'Cidade', bairro: 'Bairro', preco: 'Preço', area: 'Área', localidade: 'Localidade', escolaridade: 'Escolaridade', curriculo: 'Currículo' }

type Row = { lead: Lead; property: { title: string; ref: string; slug: string } | null }

export default function Leads() {
  const [status, setStatus] = useState(''), [type, setType] = useState(''), [page, setPage] = useState(1)
  const [crmMessage, setCrmMessage] = useState('')
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['a-leads', status, type, page], queryFn: () => api<Paged<Row>>('/api/admin/leads' + qs({ status, type, page })), placeholderData: (p) => p })
  const patch = useMutation({
    mutationFn: ({ id, ...body }: { id: number; status?: string; notes?: string }) => api(`/api/admin/leads/${id}`, { method: 'PATCH', json: body }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['a-leads'] }); qc.invalidateQueries({ queryKey: ['a-stats'] }) },
  })
  const addClient = useMutation({
    mutationFn: (id: number) => api<{ name: string }>(`/api/admin/crm/clients/from-lead/${id}`, { method: 'POST' }),
    onSuccess: (client) => { qc.invalidateQueries({ queryKey: ['crm', 'clients'] }); setCrmMessage(`${client.name} está cadastrado no CRM.`) },
    onError: (error: Error) => setCrmMessage(error.message),
  })
  return (
    <>
      <PageTitle>Contatos recebidos</PageTitle>
      {crmMessage && <p role="status" className="mb-4 text-sm">{crmMessage} <Link to="/admin/crm" className="font-semibold text-primary">Abrir CRM</Link></p>}
      <div className="mb-4 flex gap-3">
        <Select className="w-48" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="">Todos os status</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select className="w-52" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}><option value="">Todos os tipos</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </div>
      <div className="grid gap-3">
        {data?.items.map(({ lead: l, property }) => (
          <Card key={l.id} className="grid gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold">{l.name || l.email} <span className="ml-2 rounded bg-secondary px-2 py-0.5 text-xs font-semibold">{TYPES[l.type] ?? l.type}</span></p>
                <p className="text-sm text-muted-foreground">{new Date(l.createdAt).toLocaleString('pt-BR')} · {[l.email, l.phone].filter(Boolean).join(' · ')}</p>
                {property && <p className="text-sm">Imóvel: <Link className="font-semibold text-primary" to={`/detalhes-do-imovel/${property.slug}/${property.ref}`} target="_blank">{property.title}</Link></p>}
              </div>
              <div className="flex items-center gap-2">
                {l.phone && <a aria-label="WhatsApp" target="_blank" rel="noreferrer" href={`https://wa.me/55${l.phone.replace(/\D/g, '').replace(/^55/, '')}`} className="grid size-9 place-items-center rounded-md bg-[#25d366] text-white"><MessageCircle className="size-4" /></a>}
                <button type="button" className="text-sm font-semibold text-primary disabled:opacity-50" disabled={addClient.isPending} onClick={() => { setCrmMessage(''); addClient.mutate(l.id) }}>Cadastrar no CRM</button>
                <Select className="w-44" value={l.status} onChange={(e) => patch.mutate({ id: l.id, status: e.target.value })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              </div>
            </div>
            {l.message && <p className="whitespace-pre-line rounded bg-secondary p-3 text-sm">{l.message}</p>}
            {Object.keys(l.data).length > 0 && <p className="text-sm text-muted-foreground">{Object.entries(l.data).map(([k, v]) => `${DATA_LABEL[k] ?? k}: ${v}`).join(' · ')}</p>}
            <Textarea rows={1} className="min-h-10 text-sm" placeholder="Anotações internas…" defaultValue={l.notes} onBlur={(e) => e.target.value !== l.notes && patch.mutate({ id: l.id, notes: e.target.value })} />
          </Card>
        ))}
        {data && data.items.length === 0 && <p className="py-10 text-center text-muted-foreground">Nenhum contato por aqui ainda.</p>}
      </div>
      {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
    </>
  )
}
