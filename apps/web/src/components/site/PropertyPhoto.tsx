import { useState, type ImgHTMLAttributes } from 'react'
import { Home } from 'lucide-react'
import { cn, thumb } from '@/lib/utils'

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string
  widthHint?: 480 | 800 | 1280
  missingLabel?: string
}

export function PropertyPhoto({ src, ...props }: Props) {
  return <Photo key={src} src={src} {...props} />
}

function Photo({ src, widthHint, missingLabel, className, ...props }: Props) {
  const [useOriginal, setUseOriginal] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <div className={cn('grid place-items-center bg-secondary text-center text-xs text-muted-foreground', className)}>
    {missingLabel ?? <Home className="size-8 opacity-40" aria-hidden="true" />}
  </div>
  const url = widthHint && !useOriginal ? thumb(src, widthHint) : src
  return <img {...props} className={className} src={url} onError={() => {
    if (url !== src) setUseOriginal(true)
    else setFailed(true)
  }} />
}
