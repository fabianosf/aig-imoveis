import { readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { eq } from 'drizzle-orm'
import { db, pool, properties, now } from './db.js'

const uploadDir = resolve(process.env.UPLOAD_DIR ?? './uploads')
const directory = join(uploadDir, 'imoveis')

try {
  const galleries = new Map<string, string[]>()
  for (const file of (await readdir(directory)).sort()) {
    const ref = file.match(/^(\d+)-ego-\d{3}\.jpg$/)?.[1]
    if (!ref) continue
    const urls = galleries.get(ref) ?? []
    urls.push(`/uploads/imoveis/${file}`)
    galleries.set(ref, urls)
  }
  let updated = 0
  for (const [ref, recovered] of galleries) {
    const changed = await db.transaction(async tx => {
      const [property] = await tx.select().from(properties).where(eq(properties.ref, ref)).for('update')
      if (!property) return false
      const localCover = `/uploads/imoveis/${ref}.jpg`
      const preserveCover = property.photos.includes(localCover) && existsSync(join(directory, `${ref}.jpg`))
      const missing = property.photos.filter(url => {
        const legacy = url.match(/^\/uploads\/imoveis\/(\d+-\d+\.jpg)$/)?.[1]
        return Boolean(legacy && !existsSync(join(directory, legacy)))
      })
      const retained = recovered.length >= missing.length ? property.photos.filter(url => !missing.includes(url)) : property.photos
      const fresh = preserveCover ? recovered.filter(url => !url.endsWith('-ego-000.jpg')) : recovered
      const photos = [...new Set([...retained, ...fresh])].slice(0, Math.max(250, retained.length))
      if (JSON.stringify(photos) === JSON.stringify(property.photos)) return false
      await tx.update(properties).set({ photos, updatedAt: now() }).where(eq(properties.id, property.id))
      return true
    })
    if (changed) updated++
  }
  console.log(`${updated} imóveis atualizados com fotos locais.`)
} finally {
  await pool.end()
}
