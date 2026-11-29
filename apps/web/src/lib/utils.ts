import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

export const brl = (v: number | null | undefined) =>
  v ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v) : 'Consulte'

export const TYPE_LABEL: Record<string, string> = { casa: 'Casa', apartamento: 'Apartamento', terreno: 'Terreno', comercial: 'Comercial', sitio: 'Sítio', outro: 'Outro' }

// miniatura gerada pela API para fotos enviadas (/uploads); URLs externas ficam como estão
export const thumb = (url: string, w: 480 | 800 | 1280) => (url.startsWith('/uploads/') ? `${url}?w=${w}` : url)
