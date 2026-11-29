import { Link } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { useTitle } from '@/lib/hooks'

export default function NotFound() {
  useTitle('Página não encontrada')
  return (
    <div className="mx-auto grid max-w-xl justify-items-center gap-4 px-4 py-24 text-center">
      <p className="text-6xl font-extrabold text-primary">404</p>
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-muted-foreground">O endereço não existe ou o imóvel já foi vendido.</p>
      <Link to="/busca-de-imoveis" className={buttonVariants()}>Buscar imóveis</Link>
    </div>
  )
}
