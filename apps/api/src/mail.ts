import nodemailer from 'nodemailer'

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, LEAD_NOTIFY_EMAIL } = process.env
const transport = SMTP_HOST && LEAD_NOTIFY_EMAIL
  ? nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT) || 587, secure: Number(SMTP_PORT) === 465, auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined })
  : null

const LABELS: Record<string, string> = { contato: 'Contato', busco: 'Busco um imóvel', captacao: 'Quero vender meu imóvel', recrutamento: 'Trabalhe conosco', newsletter: 'Newsletter', interesse: 'Interesse em imóvel' }

type Lead = { type: string; name: string; email?: string | null; phone?: string | null; message?: string | null; data: Record<string, unknown> }

// Aviso por e-mail de cada novo contato; sem SMTP configurado, não faz nada.
export async function notifyLead(l: Lead) {
  if (!transport) return
  const extra = Object.entries(l.data).map(([k, v]) => `${k}: ${v}`)
  const text = [`Tipo: ${LABELS[l.type] ?? l.type}`, `Nome: ${l.name || '-'}`, `E-mail: ${l.email || '-'}`, `Telefone: ${l.phone || '-'}`, l.message ? `\nMensagem:\n${l.message}` : '', ...extra].join('\n')
  await transport.sendMail({ from: SMTP_FROM || SMTP_USER, to: LEAD_NOTIFY_EMAIL, replyTo: l.email || undefined, subject: `[Site] ${LABELS[l.type] ?? l.type}${l.name ? ' - ' + l.name : ''}`, text })
}
