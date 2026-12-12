export type Property = {
  id: number; ref: string; slug: string; title: string; description: string; purpose: 'venda' | 'aluguel'; type: string
  city: string | null; neighborhood: string | null; price: number | null; bedrooms: number | null; suites: number | null
  bathrooms: number | null; parking: number | null; areaBuilt: number | null; areaLand: number | null
  featured: boolean; launch: boolean; published: boolean; photos: string[]; features: string[]; createdAt: string; updatedAt: string
  availability: 'disponivel' | 'reservado' | 'vendido'; ownerId?: number | null; brokerId?: number | null; address?: string | null; keyCode?: string | null; internalNotes?: string | null; missingPhotos?: string[]
}
export type Block = { id: string; type: string; [k: string]: any }
export type Page = {
  id: number; slug: string; title: string; seoTitle: string; seoDescription: string; blocks: Block[]
  published: boolean; menuGroup: string | null; menuLabel: string | null; sortOrder: number
}
export type SiteSettings = {
  name: string; creci: string; phone: string; whatsapp: string; whatsappLabel: string; email: string; address: string
  hours: string; mapsEmbedUrl: string; instagram: string; facebook: string; footerText: string; googleAnalyticsId: string
}
export type MenuGroup = { group: string; items: { label: string; href: string }[] }
export type Paged<T> = { items: T[]; total: number; page: number; pages: number }
export type Lead = {
  id: number; type: string; name: string; email: string | null; phone: string | null; message: string | null
  data: Record<string, string>; propertyId: number | null; status: string; notes: string; createdAt: string
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(path, {
    ...rest,
    headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : (res.status === 400 ? 'Verifique os campos informados' : 'Erro inesperado'))
  return data as T
}

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
