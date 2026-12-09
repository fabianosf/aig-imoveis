import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { SiteLayout } from '@/components/site/Layout'
import DynamicPage from '@/pages/DynamicPage'
import Search from '@/pages/Search'
import PropertyDetail from '@/pages/PropertyDetail'
import Favorites from '@/pages/Favorites'
import NotFound from '@/pages/NotFound'
const AdminApp = lazy(() => import('@/admin/AdminApp'))

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<p className="p-6">Carregando painel…</p>}><AdminApp /></Suspense>} />
      <Route element={<SiteLayout />}>
        <Route index element={<DynamicPage slug="home" />} />
        {/* mesmas URLs do site antigo, para não perder o Google */}
        <Route path="busca-de-imoveis" element={<Search />} />
        <Route path="venda" element={<Search title="Imóveis para venda" />} />
        <Route path="imoveis" element={<Search title="Imóveis disponíveis" />} />
        <Route path="imoveis/:filter" element={<Search />} />
        <Route path="lancamentos" element={<Search launch />} />
        <Route path="lancamentosaig/*" element={<Search launch />} />
        <Route path="favoritos" element={<Favorites />} />
        <Route path="detalhes-do-imovel/:slug/:ref" element={<PropertyDetail />} />
        <Route path=":slug" element={<DynamicPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </MotionConfig>
  )
}
