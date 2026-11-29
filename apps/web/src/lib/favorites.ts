import { useSyncExternalStore } from 'react'

const KEY = 'aig:favoritos'
const read = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } }
let cache = read()
const subs = new Set<() => void>()
const emit = () => { cache = read(); subs.forEach((f) => f()) }
window.addEventListener('storage', emit)

export function toggleFavorite(id: number) {
  const cur = read()
  localStorage.setItem(KEY, JSON.stringify(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  emit()
}
export const useFavorites = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => cache)
