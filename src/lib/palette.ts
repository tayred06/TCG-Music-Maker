import type { Palette } from '../types'
import type { Crop } from './framing'

type RGB = [number, number, number]

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)))

export const toHex = ([r, g, b]: RGB) =>
  '#' + [r, g, b].map((c) => clamp255(c).toString(16).padStart(2, '0')).join('')

export function fromHex(hex: string): RGB {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

/** Saturation HSL, 0 → 1. */
function saturation([r, g, b]: RGB): number {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  if (max === min) return 0
  const l = (max + min) / 2
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min)
}

/** Luminance relative WCAG, 0 → 1. */
export function luminance([r, g, b]: RGB): number {
  const f = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** Ratio de contraste WCAG entre deux couleurs, 1 → 21. */
export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const dist2 = (a: RGB, b: RGB) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/**
 * k-means déterministe (init par quantiles de luminance, pas de Math.random)
 * pour que la même pochette donne toujours la même palette.
 */
function kmeans(pixels: RGB[], k: number, iterations = 12): { color: RGB; weight: number }[] {
  const sorted = [...pixels].sort((a, b) => luminance(a) - luminance(b))
  let centroids: RGB[] = Array.from({ length: k }, (_, i) => {
    const idx = Math.floor(((i + 0.5) / k) * (sorted.length - 1))
    return sorted[idx]
  })
  let buckets: RGB[][] = []

  for (let it = 0; it < iterations; it++) {
    buckets = Array.from({ length: k }, () => [] as RGB[])
    for (const p of pixels) {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < k; c++) {
        const d = dist2(p, centroids[c])
        if (d < bestD) {
          bestD = d
          best = c
        }
      }
      buckets[best].push(p)
    }
    centroids = buckets.map((bucket, c) => {
      if (bucket.length === 0) return centroids[c]
      const sum = bucket.reduce<RGB>(
        (acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]],
        [0, 0, 0],
      )
      return [sum[0] / bucket.length, sum[1] / bucket.length, sum[2] / bucket.length] as RGB
    })
  }

  return centroids
    .map((color, c) => ({
      color: color.map(clamp255) as RGB,
      weight: buckets[c]?.length ?? 0,
    }))
    .filter((c) => c.weight > 0)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Pochette illisible'))
    img.src = src
  })
}

const FULL_CROP: Crop = { u0: 0, v0: 0, u1: 1, v1: 1 }

/**
 * Échantillonne l'image sur une grille 64 × 64 : assez pour la couleur, instantané.
 * `crop` restreint le prélèvement à la portion visible sur la carte.
 */
async function samplePixels(src: string, crop: Crop, size = 64): Promise<RGB[]> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D indisponible')

  const sx = crop.u0 * img.width
  const sy = crop.v0 * img.height
  const sw = Math.max(1, (crop.u1 - crop.u0) * img.width)
  const sh = Math.max(1, (crop.v1 - crop.v0) * img.height)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const pixels: RGB[] = []
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue // pixel trop transparent
    pixels.push([data[i], data[i + 1], data[i + 2]])
  }
  return pixels
}

/**
 * Extrait les 3 couleurs d'accent selon le handoff design :
 * c1 = la plus saturée (dominante), c2 = la plus contrastée avec c1 (accent), c3 = la plus claire.
 */
export async function extractPalette(src: string, crop: Crop = FULL_CROP): Promise<Palette> {
  const pixels = await samplePixels(src, crop)
  if (pixels.length === 0) throw new Error('Pochette vide')

  const clusters = kmeans(pixels, 5)
  const pool = [...clusters]

  const take = (score: (c: RGB) => number): RGB => {
    let bestIdx = 0
    let bestScore = -Infinity
    pool.forEach((c, i) => {
      const s = score(c.color)
      if (s > bestScore) {
        bestScore = s
        bestIdx = i
      }
    })
    return pool.splice(bestIdx, 1)[0].color
  }

  const c1 = take((c) => saturation(c) * Math.log2(1 + pixelWeight(clusters, c)))
  const c2 = pool.length ? take((c) => contrast(c, c1)) : c1
  const c3 = pool.length ? take((c) => luminance(c)) : c2

  return [toHex(c1), toHex(c2), toHex(c3)]
}

/** Poids du cluster correspondant à cette couleur (pondère la saturation par la surface occupée). */
function pixelWeight(clusters: { color: RGB; weight: number }[], color: RGB): number {
  return clusters.find((c) => c.color.every((v, i) => v === color[i]))?.weight ?? 1
}
