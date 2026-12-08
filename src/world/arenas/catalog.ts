import type { Arena } from './contracts'
import { solarYard } from './solarYard'
export const arenas = new Map<string, Arena>([['solar', solarYard]])
export function resolveArena(id?: string | null) {
  const arena = id ? arenas.get(id) : arenas.values().next().value
  if (!arena) throw Error('Arena indisponível: ' + (id ?? 'catálogo vazio'))
  return arena
}
