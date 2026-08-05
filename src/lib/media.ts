import type { Track } from '../types'

/**
 * Résultat de recherche, quelle que soit la source — c'est tout ce que la liste
 * de résultats sait afficher. Chaque source ajoute ses propres champs derrière `resolve`.
 */
export type MediaHit = {
  /** Clé React, unique au sein d'une même source */
  key: string
  title: string
  artist: string
  /** Vide quand la source ne la connaît pas encore (recherche YouTube sans détail) */
  year: string
  /** Nombre de titres connu dès la recherche, 0 si la source ne le dit pas */
  count: number
  /** Vignette de la liste de résultats */
  thumbUrl: string
  /** Nature du contenu, affichée à la place du nombre de titres quand `count` vaut 0 */
  badge?: string
  /** Charge le détail : métadonnées complètes, tracklist, pochettes candidates */
  resolve: () => Promise<ImportedAlbum>
}

/** Ce qu'une source rend à l'éditeur. Le numéro de série reste propre à l'exemplaire physique. */
export type ImportedAlbum = {
  title: string
  artist: string
  genre: string
  year: string
  label: string
  /** Vide = la source n'a pas de tracklist, l'éditeur conserve celle de la carte */
  tracks: Track[]
  /** Pochettes candidates, de la meilleure à la plus sûre — la première qui répond gagne */
  coverUrls: string[]
}

/**
 * Télécharge la première pochette disponible. YouTube publie les vignettes à des
 * résolutions variables selon la vidéo (pas de `maxresdefault` sur un live en cours) :
 * on descend la liste jusqu'à en trouver une.
 */
export async function fetchCover(urls: string[]): Promise<Blob> {
  for (const url of urls.filter(Boolean)) {
    try {
      const res = await fetch(url)
      if (res.ok) return await res.blob()
    } catch {
      // Réseau ou CORS sur ce candidat : on tente le suivant.
    }
  }
  throw new Error('Pochette indisponible')
}

/** 187 → "3:07". Renvoie "" pour 0 (live en cours, durée inconnue). */
export function secondsToDuration(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return ''
  const s = Math.round(total)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
