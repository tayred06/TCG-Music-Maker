import { get, set } from 'idb-keyval'
import type { AlbumCard } from '../types'

const KEY = 'music-tcg-cards'

/**
 * IndexedDB plutôt que localStorage : les pochettes en data URL dépassent vite les 5 Mo.
 * La base peut être refusée (navigation privée iOS, stockage bloqué) : on démarre alors
 * sur une base vide plutôt que de bloquer l'app sur son écran de chargement.
 */
export async function loadCards(): Promise<AlbumCard[]> {
  try {
    return (await get<AlbumCard[]>(KEY)) ?? []
  } catch {
    return []
  }
}

export async function saveCards(cards: AlbumCard[]): Promise<void> {
  await set(KEY, cards)
}
