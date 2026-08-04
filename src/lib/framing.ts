import type { CSSProperties } from 'react'
import type { AlbumCard } from '../types'

export type Offset = { x: number; y: number }

export const DEFAULT_OFFSET: Offset = { x: 50, y: 50 }
export const MIN_ZOOM = 1
export const MAX_ZOOM = 3

/** Les cartes enregistrées avant l'ajout du cadrage n'ont pas ces champs. */
export const offsetOf = (card: AlbumCard): Offset => card.coverOffset ?? DEFAULT_OFFSET
export const zoomOf = (card: AlbumCard): number => card.coverZoom ?? MIN_ZOOM

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/**
 * La pochette est carrée et la carte au format 63:88 : à zoom 1 la hauteur
 * remplit la carte et le débordement est purement horizontal. `background-size: cover`
 * ne serait pas réglable — d'où `auto <hauteur>%`, qui laisse le zoom piloter le cadrage.
 */
export function coverStyle(card: AlbumCard): CSSProperties {
  const { x, y } = offsetOf(card)
  return {
    backgroundImage: `url("${card.coverUrl}")`,
    backgroundSize: `auto ${zoomOf(card) * 100}%`,
    backgroundPosition: `${x}% ${y}%`,
    backgroundRepeat: 'no-repeat',
  }
}

/** Taille affichée de la pochette (carrée) dans une boîte de cadrage donnée. */
export function displayedSize(boxHeight: number, zoom: number): number {
  return boxHeight * zoom
}

/** Coin haut-gauche de l'image dans la boîte, en px (négatif quand ça déborde). */
export function imageOrigin(boxW: number, boxH: number, zoom: number, offset: Offset) {
  const size = displayedSize(boxH, zoom)
  return {
    left: ((boxW - size) * offset.x) / 100,
    top: ((boxH - size) * offset.y) / 100,
    size,
  }
}

/** Déplacement souris (px) → nouvel offset (%), borné à la zone visible. */
export function panBy(
  offset: Offset,
  dx: number,
  dy: number,
  boxW: number,
  boxH: number,
  zoom: number,
): Offset {
  const size = displayedSize(boxH, zoom)
  const spanX = boxW - size
  const spanY = boxH - size
  return {
    x: spanX === 0 ? offset.x : clamp(offset.x + (dx * 100) / spanX, 0, 100),
    y: spanY === 0 ? offset.y : clamp(offset.y + (dy * 100) / spanY, 0, 100),
  }
}

/** Rectangle normalisé 0→1 dans la pochette source. */
export type Crop = { u0: number; v0: number; u1: number; v1: number }

/** Ratio de la carte : la zone visible en dépend, pas de la taille d'affichage. */
const CARD_RATIO = 63 / 88

/**
 * Portion de la pochette réellement visible sur la carte, compte tenu du cadrage.
 * Sert à n'extraire la palette que sur ce qu'on voit.
 */
export function visibleCrop(card: AlbumCard): Crop {
  const zoom = zoomOf(card)
  const offset = offsetOf(card)
  const { left, top, size } = imageOrigin(CARD_RATIO, 1, zoom, offset)
  return {
    u0: clamp(-left / size, 0, 1),
    v0: clamp(-top / size, 0, 1),
    u1: clamp((CARD_RATIO - left) / size, 0, 1),
    v1: clamp((1 - top) / size, 0, 1),
  }
}

/** Point cliqué dans la boîte → coordonnées normalisées 0→1 dans la pochette. */
export function pointToUV(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  zoom: number,
  offset: Offset,
): { u: number; v: number } | null {
  const { left, top, size } = imageOrigin(rect.width, rect.height, zoom, offset)
  const u = (clientX - rect.left - left) / size
  const v = (clientY - rect.top - top) / size
  if (u < 0 || u > 1 || v < 0 || v > 1) return null
  return { u, v }
}
