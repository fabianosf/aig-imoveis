import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, type Page } from '@/lib/api'
import { useTitle } from '@/lib/hooks'
import { BlockRenderer } from '@/components/site/Blocks'
import NotFound from './NotFound'

export default function DynamicPage({ slug }: { slug?: string }) {
  const params = useParams()
  const s = slug ?? params.slug ?? ''
  const { data, isLoading, isError } = useQuery({ queryKey: ['page', s], queryFn: () => api<Page>(`/api/pages/${s}`), retry: false })
  useTitle(data?.seoTitle || data?.title)
  if (isLoading) return <div className="min-h-[60vh]" />
  if (isError || !data) return <NotFound />
  return <BlockRenderer blocks={data.blocks} title={data.title} />
}
