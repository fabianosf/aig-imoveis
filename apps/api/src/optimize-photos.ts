import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

// Corta faixas laterais/verticais quase uniformes (letterbox) que vêm nas fotos do site antigo.
async function cropBars(input: Buffer) {
  const { data, info } = await sharp(input).rotate().greyscale().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const std = (len: number, n: number, at: (i: number, j: number) => number) => {
    const out: number[] = []
    for (let i = 0; i < len; i++) {
      let s = 0, q = 0
      for (let j = 0; j < n; j++) { const v = at(i, j); s += v; q += v * v }
      out.push(Math.sqrt(Math.max(q / n - (s / n) ** 2, 0)))
    }
    return out
  }
  const cols = std(w, h, (x, y) => data[y * w + x])
  const rows = std(h, w, (y, x) => data[y * w + x])
  const edge = (a: number[]) => {
    let lo = 0, hi = a.length - 1
    while (lo < hi && a[lo] < 5) lo++
    while (hi > lo && a[hi] < 5) hi--
    return [lo, hi] as const
  }
  const [x0, x1] = edge(cols), [y0, y1] = edge(rows)
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1
  // só corta quando sobra ao menos 50% de cada dimensão e a faixa tem >= 3% (evita falsos positivos)
  if (cw < w * 0.5 || ch < h * 0.5 || (w - cw < w * 0.03 && h - ch < h * 0.03)) return input
  return sharp(input).rotate().extract({ left: x0 + 2, top: y0 + 2, width: cw - 4, height: ch - 4 }).toBuffer()
}

// Reduz as fotos em uploads/imoveis para no máximo 1600px de largura (JPEG q80), mantendo o nome do arquivo.
const dir = resolve(process.env.UPLOAD_DIR ?? './uploads', 'imoveis')
let before = 0, after = 0
for (const f of readdirSync(dir).filter((n) => /\.jpe?g$/i.test(n))) {
  const path = join(dir, f)
  const raw = readFileSync(path)
  const input = await cropBars(raw)
  const out = await sharp(input).rotate().resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer()
  before += raw.length
  if (out.length < raw.length || input !== raw) { writeFileSync(path, out); after += out.length } else after += raw.length
}
console.log(`Fotos otimizadas: ${(before / 1e6).toFixed(0)} MB -> ${(after / 1e6).toFixed(0)} MB`)
