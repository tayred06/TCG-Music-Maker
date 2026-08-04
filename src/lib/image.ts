/** 2000 px : la taille demandée par le handoff pour une impression 300 dpi propre. */
const MAX_SIDE = 2000

/**
 * Lit une pochette (fichier local ou blob téléchargé) et la réduit en data URL JPEG carrée.
 * Redimensionner ici évite de stocker des pochettes de 8 Mo en base.
 */
export function readCoverFile(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Lecture du fichier impossible'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format d’image non reconnu'))
      img.onload = () => {
        const side = Math.min(MAX_SIDE, Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = side
        canvas.height = side
        const ctx = canvas.getContext('2d')
        if (!ctx) return reject(new Error('Canvas 2D indisponible'))

        // Recadrage centré en carré, puis mise à l'échelle.
        const crop = Math.min(img.width, img.height)
        ctx.drawImage(
          img,
          (img.width - crop) / 2,
          (img.height - crop) / 2,
          crop,
          crop,
          0,
          0,
          side,
          side,
        )
        resolve(canvas.toDataURL('image/jpeg', 0.92))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
