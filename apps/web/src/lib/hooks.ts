import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, type MenuGroup, type SiteSettings } from './api'

export const useSite = () =>
  useQuery({ queryKey: ['site'], queryFn: () => api<{ site: SiteSettings; menu: MenuGroup[] }>('/api/site'), staleTime: 60_000 })

export function useTitle(title?: string) {
  const { data } = useSite()
  useEffect(() => {
    if (!title) return
    const name = data?.site.name ?? 'AIG Imóveis'
    document.title = title.toLowerCase().includes(name.toLowerCase()) ? title : `${title} | ${name}`
  }, [title, data?.site.name])
}

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
