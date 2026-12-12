import { useRef, useState } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export async function uploadImage(file: File, watermark = false): Promise<string> {
  const fd = new FormData()
  fd.append('file', file)
  if (watermark) fd.append('watermark', '1')
  const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Falha no upload')
  return data.url
}

export function UploadButton({ onUploaded, multiple = false, label = 'Enviar imagem', watermark = false }: { onUploaded: (urls: string[]) => void; multiple?: boolean; label?: string; watermark?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <div className="flex items-center gap-3">
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])]
          if (!files.length) return
          setBusy(true); setErr('')
          try { onUploaded(await Promise.all(files.map(file => uploadImage(file, watermark)))) } catch (x) { setErr((x as Error).message) }
          setBusy(false); e.target.value = ''
        }} />
      <Button type="button" variant="outline" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} {label}
      </Button>
      {err && <span className="text-sm text-destructive">{err}</span>}
    </div>
  )
}

export const Pager = ({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) =>
  pages > 1 ? (
    <div className="mt-4 flex items-center justify-center gap-3">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Anterior</Button>
      <span className="text-sm text-muted-foreground">Página {page} de {pages}</span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Próxima</Button>
    </div>
  ) : null

export const PageTitle = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">{children}</h1>{action}</div>
)
