import { useState } from 'react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/form'

type F = { key: string; label: string; kind?: 'text' | 'email' | 'tel' | 'url' | 'textarea' | 'select'; options?: string[]; required?: boolean; wide?: boolean }
const CORE = ['name', 'email', 'phone', 'message']

const imovel: F[] = [
  { key: 'tipo', label: 'Tipo de imóvel', kind: 'select', options: ['Casa', 'Apartamento', 'Terreno', 'Comercial', 'Sítio', 'Outro'] },
  { key: 'dormitorios', label: 'Dormitórios', kind: 'select', options: ['1', '2', '3', '4 ou mais'] },
  { key: 'negocio', label: 'Negócio', kind: 'select', options: ['Venda', 'Aluguel'] },
  { key: 'cidade', label: 'Cidade' },
  { key: 'bairro', label: 'Bairro' },
  { key: 'preco', label: 'Preço (R$)' },
  { key: 'area', label: 'Área (m²)' },
]
const pessoa: F[] = [
  { key: 'name', label: 'Nome', required: true },
  { key: 'email', label: 'E-mail', kind: 'email' },
  { key: 'phone', label: 'Telefone / WhatsApp', kind: 'tel' },
]

export const FORMS: Record<string, F[]> = {
  contato: [...pessoa, { key: 'message', label: 'Mensagem', kind: 'textarea', wide: true, required: true }],
  busco: [...imovel, { key: 'message', label: 'Observações', kind: 'textarea', wide: true }, ...pessoa],
  captacao: [...imovel, { key: 'message', label: 'Observações', kind: 'textarea', wide: true }, ...pessoa],
  recrutamento: [
    ...pessoa,
    { key: 'localidade', label: 'Localidade' },
    { key: 'escolaridade', label: 'Escolaridade', kind: 'select', options: ['Ensino médio', 'Técnico', 'Superior incompleto', 'Superior completo', 'Pós-graduação'] },
    { key: 'curriculo', label: 'Link do currículo', kind: 'url' },
    { key: 'message', label: 'Observações', kind: 'textarea', wide: true },
  ],
  interesse: [...pessoa, { key: 'message', label: 'Mensagem', kind: 'textarea', wide: true }],
}

export function LeadForm({ type, propertyId, defaultMessage, submitLabel = 'Enviar', compact }: {
  type: string; propertyId?: number; defaultMessage?: string; submitLabel?: string; compact?: boolean
}) {
  const fields = FORMS[type] ?? FORMS.contato
  const [vals, setVals] = useState<Record<string, string>>({ message: defaultMessage ?? '' })
  const [state, setState] = useState<'idle' | 'sending' | 'ok'>('idle')
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('sending'); setError('')
    const data: Record<string, string> = {}
    for (const [k, v] of Object.entries(vals)) if (!CORE.includes(k) && v) data[k] = v
    try {
      await api('/api/leads', { method: 'POST', json: { type, name: vals.name ?? '', email: vals.email ?? '', phone: vals.phone, message: vals.message, data, propertyId, website: vals.website } })
      setState('ok')
    } catch (err) {
      setError((err as Error).message); setState('idle')
    }
  }

  if (state === 'ok')
    return <p className="rounded-lg bg-green-50 p-4 font-semibold text-green-800">Contato enviado com sucesso! Em breve falaremos com você.</p>

  return (
    <form onSubmit={submit} className={compact ? 'grid gap-3' : 'grid gap-4 sm:grid-cols-2'}>
      {fields.map((f) => {
        const common = { id: `${type}-${f.key}`, required: f.required, value: vals[f.key] ?? '', onChange: (e: any) => setVals((s) => ({ ...s, [f.key]: e.target.value })) }
        return (
          <Field key={f.key} label={f.label + (f.required ? ' *' : '')} className={f.wide ? 'sm:col-span-2' : ''}>
            {f.kind === 'textarea' ? <Textarea {...common} />
              : f.kind === 'select' ? <Select {...common}><option value="">Selecione</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</Select>
              : <Input type={f.kind ?? 'text'} {...common} />}
          </Field>
        )
      })}
      {/* honeypot: robôs preenchem, pessoas não veem */}
      <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" name="website" value={vals.website ?? ''} onChange={(e) => setVals((s) => ({ ...s, website: e.target.value }))} />
      {error && <p className="text-sm font-semibold text-destructive sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Enviando…' : submitLabel}</Button></div>
      <p className="text-xs text-muted-foreground sm:col-span-2">Ao enviar, você concorda que a {`AIG Imóveis`} use seus dados para retornar o contato.</p>
    </form>
  )
}
