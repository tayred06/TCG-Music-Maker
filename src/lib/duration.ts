import type { Track } from '../types'

/** "3:07" -> 187. Renvoie 0 si le format est invalide. */
export function toSeconds(duration: string): number {
  const m = /^(\d+):([0-5]\d)$/.exec(duration.trim())
  if (!m) return 0
  return Number(m[1]) * 60 + Number(m[2])
}

/** Durée totale arrondie, telle qu'affichée au pied du verso. */
export function runtime(tracks: Track[]): string {
  const total = tracks.reduce((s, t) => s + toSeconds(t.duration), 0)
  return `${Math.round(total / 60)} min`
}

export const trackNumber = (i: number) => String(i + 1).padStart(2, '0')
