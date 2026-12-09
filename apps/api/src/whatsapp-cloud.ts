import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, withAuditActor } from './db.js'
import type { CrmEnvironment } from './crm.js'

const configuration = z.object({
  version: z.string().regex(/^v\d+\.\d+$/),
  phoneId: z.string().regex(/^\d+$/),
  token: z.string().min(1),
  template: z.string().regex(/^[a-z0-9_]+$/),
  language: z.string().regex(/^[a-z]{2,3}(_[A-Z]{2})?$/),
}).safeParse({
  version: process.env.WHATSAPP_GRAPH_VERSION,
  phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  token: process.env.WHATSAPP_ACCESS_TOKEN,
  template: process.env.WHATSAPP_TEMPLATE_NAME,
  language: process.env.WHATSAPP_TEMPLATE_LANGUAGE,
})

export const whatsappCloud = new Hono<CrmEnvironment>()
whatsappCloud.use('*', async (c, next) => {
  if (c.get('user').role !== 'admin') return c.json({ error: 'Acesso restrito a administradores' }, 403)
  await next()
})

whatsappCloud.get('/', async c => {
  const log = await db.execute(sql`
    SELECT m.id, m.template, m.status, m.provider_id AS "providerId", m.created_at AS "createdAt", c.name AS "clientName"
    FROM crm_whatsapp_messages m JOIN crm_clients c ON c.id = m.client_id ORDER BY m.id DESC LIMIT 50
  `)
  return c.json({ configured: configuration.success, template: configuration.data?.template ?? null, messages: log.rows })
})

whatsappCloud.post('/send', zValidator('json', z.object({
  clientId: z.number().int().positive().max(2147483647),
  consentConfirmed: z.literal(true),
})), async c => {
  if (!configuration.success) return c.json({ error: 'Configure a integração com a Meta antes de enviar' }, 503)
  const settings = configuration.data
  const { clientId } = c.req.valid('json')
  const actor = c.get('user').id

  const pending = await withAuditActor(actor, async () => {
    const client = (await db.execute<{ phone: string }>(sql`
      SELECT phone FROM crm_clients WHERE id = ${clientId} FOR UPDATE
    `)).rows[0]
    if (!client) return { error: 'Contato não encontrado' } as const
    const digits = client.phone.replace(/\D/g, '')
    const phone = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
    if (!/^[1-9]\d{9,14}$/.test(phone)) return { error: 'Cadastre um telefone válido com DDD e código de país' } as const
    const result = await db.execute<{ id: number }>(sql`
      INSERT INTO crm_whatsapp_messages (client_id, template, status)
      SELECT ${clientId}, ${settings.template}, 'enviando'
      WHERE NOT EXISTS (
        SELECT 1 FROM crm_whatsapp_messages WHERE client_id = ${clientId}
          AND template = ${settings.template} AND created_at >= now() - interval '2 minutes'
          AND status IN ('enviando','aceita','incerta')
      ) RETURNING id
    `)
    return result.rows[0] ? { id: result.rows[0].id, phone } : { error: 'Já existe uma tentativa recente para este contato' }
  })
  if (!pending.id) return c.json({ error: pending.error }, 409)

  let status = 'incerta'
  let providerId: string | null = null
  try {
    const response = await fetch(`https://graph.facebook.com/${settings.version}/${settings.phoneId}/messages`, {
      method: 'POST', signal: AbortSignal.timeout(12_000), redirect: 'error',
      headers: { Authorization: `Bearer ${settings.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: pending.phone, type: 'template',
        template: { name: settings.template, language: { code: settings.language } },
      }),
    })
    if (response.ok) {
      const reply = z.object({ messages: z.array(z.object({ id: z.string().min(1).max(300) })).min(1) }).safeParse(await response.json())
      if (reply.success) {
        providerId = reply.data.messages[0].id
        status = 'aceita'
      }
    } else if (response.status >= 400 && response.status < 500) {
      status = 'recusada'
    }
  } catch {
    // Sem confirmação do provedor. A operação não é repetida automaticamente.
  }
  await withAuditActor(actor, () => db.execute(sql`
    UPDATE crm_whatsapp_messages SET status = ${status}, provider_id = ${providerId} WHERE id = ${pending.id}
  `))
  if (status !== 'aceita') return c.json({
    error: status === 'recusada' ? 'A Meta recusou o envio. Verifique as credenciais, o número e o modelo.' : 'Envio sem confirmação. Confira a Meta antes de tentar novamente.',
  }, 502)
  return c.json({ id: pending.id, providerId, status }, 201)
})
