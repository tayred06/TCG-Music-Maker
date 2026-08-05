import { DEFAULT_TEMPLATE, type TemplateId } from './lib/templates'

export type Track = {
  /** Titre du morceau */
  name: string
  /** Format "m:ss" */
  duration: string
}

export type Palette = [string, string, string]

export type AlbumCard = {
  id: string
  title: string
  artist: string
  genre: string
  year: string
  label: string
  serial: string
  /** Gabarit de recto ; absent sur les cartes enregistrées avant les gabarits */
  template: TemplateId
  /** Data URL de la pochette (stockée en IndexedDB avec la carte) */
  coverUrl: string
  /** Cadrage de la pochette dans la carte, en % de la zone de débordement (50/50 = centré) */
  coverOffset: { x: number; y: number }
  /** Zoom du cadrage : 1 = la pochette remplit la hauteur de la carte */
  coverZoom: number
  /** [dominante c1, accent c2, clair c3] */
  colors: Palette
  /** true = les couleurs ont été fixées à la main, ne pas les recalculer à l'import d'une pochette */
  colorsLocked: boolean
  tracks: Track[]
  updatedAt: number
}

export const emptyCard = (id: string): AlbumCard => ({
  id,
  title: '',
  artist: '',
  genre: '',
  year: '',
  label: '',
  serial: '',
  template: DEFAULT_TEMPLATE,
  coverUrl: '',
  coverOffset: { x: 50, y: 50 },
  coverZoom: 1,
  colors: ['#2c4a66', '#d8a423', '#ece7dd'],
  colorsLocked: false,
  tracks: [{ name: '', duration: '' }],
  updatedAt: Date.now(),
})
