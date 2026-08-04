import { get, set } from 'idb-keyval'
import type { AlbumCard } from '../types'

const KEY = 'music-tcg-cards'

/** IndexedDB plutôt que localStorage : les pochettes en data URL dépassent vite les 5 Mo. */
export async function loadCards(): Promise<AlbumCard[]> {
  return (await get<AlbumCard[]>(KEY)) ?? []
}

export async function saveCards(cards: AlbumCard[]): Promise<void> {
  await set(KEY, cards)
}
