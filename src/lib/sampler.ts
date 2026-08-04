import { toHex } from './palette'

/** Résolution de travail : suffisante pour prélever une couleur, instantanée à décoder. */
const SIZE = 600

export type Sampler = (u: number, v: number) => string

/**
 * Prépare un canvas hors écran pour prélever la couleur d'un point de la pochette.
 * `u`/`v` sont normalisés 0→1 dans l'image.
 */
export function createSampler(src: string): Promise<Sampler> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onerror = () => reject(new Error('Pochette illisible'))
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = SIZE
      canvas.height = SIZE
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return reject(new Error('Canvas 2D indisponible'))
      ctx.drawImage(img, 0, 0, SIZE, SIZE)

      resolve((u, v) => {
        const x = Math.max(0, Math.min(SIZE - 1, Math.round(u * SIZE)))
        const y = Math.max(0, Math.min(SIZE - 1, Math.round(v * SIZE)))
        const [r, g, b] = ctx.getImageData(x, y, 1, 1).data
        return toHex([r, g, b])
      })
    }
    img.src = src
  })
}
