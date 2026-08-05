import type { CSSProperties } from 'react'
import type { Palette } from '../types'
import { contrast, fromHex, toHex } from './palette'

type RGB = [number, number, number]

/** Fond de l'interface — sert de référence de contraste pour l'accent. */
const UI_BG: RGB = [10, 10, 13]
/** Couleur du scrim du verso (`.card__back-scrim`), qui recouvre c1. */
const BACK_SCRIM: RGB = [5, 7, 11]
/**
 * Opacité moyenne de ce scrim : le dégradé va de 0.72 en haut à 0.93 en bas.
 * Le pire cas de lisibilité est en haut, d'où la valeur basse de la fourchette.
 */
const BACK_SCRIM_ALPHA = 0.72
/** Contraste minimum accent / fond : seuil WCAG AA pour du texte large et des bordures actives. */
const MIN_CONTRAST = 4.5
/** En dessous, la couleur est un gris : inutile de la saturer, ça virerait au sale. */
const GRAY_S = 0.06

function toHsl([r, g, b]: RGB): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255]
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h =
    max === rn
      ? ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
      : max === gn
        ? ((bn - rn) / d + 2) / 6
        : ((rn - gn) / d + 4) / 6
  return [h, s, l]
}

function toRgb([h, s, l]: [number, number, number]): RGB {
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t: number) => {
    const tt = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  return [
    Math.round(channel(h + 1 / 3) * 255),
    Math.round(channel(h) * 255),
    Math.round(channel(h - 1 / 3) * 255),
  ]
}

/**
 * Remonte la luminosité d'une couleur jusqu'à ce qu'elle soit lisible sur le fond sombre.
 * La teinte est conservée — l'accent reste reconnaissable comme « la couleur de la carte ».
 */
function readable(rgb: RGB): RGB {
  const [h, s0, l0] = toHsl(rgb)
  const s = s0 > GRAY_S ? Math.max(s0, 0.45) : s0
  let l = l0
  let out = toRgb([h, s, l])
  while (contrast(out, UI_BG) < MIN_CONTRAST && l < 0.92) {
    l = Math.min(0.92, l + 0.02)
    out = toRgb([h, s, l])
  }
  return out
}

/** Le presque-noir vers lequel on fonce la dominante pour en faire un voile de recto. */
const FRONT_SCRIM_BASE: RGB = [4, 4, 6]
/** Contraste minimum du blanc sur le voile le plus opaque — le titre et l'artiste sont blancs. */
const SCRIM_MIN_CONTRAST = 8

const mix = (a: RGB, b: RGB, t: number): RGB =>
  [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB

/**
 * Couleur d'encre des accents du verso — « TRACKLIST » et les numéros de piste.
 * L'accent de la carte est utilisé tel quel s'il tient sur le fond du verso ;
 * sinon on bascule sur la couleur claire de la palette, qui elle est faite pour ça.
 * Le fond de référence est c1 recouvert du scrim, pas c1 brut : sur une pochette
 * sombre les deux sont presque identiques, mais sur une pochette claire l'écart
 * décide justement du basculement.
 */
export function backInk(colors: Palette): string {
  const bg = mix(fromHex(colors[0]), BACK_SCRIM, BACK_SCRIM_ALPHA)
  const accent = fromHex(colors[1])
  if (contrast(accent, bg) >= MIN_CONTRAST) return colors[1]
  const light = fromHex(colors[2])
  return contrast(light, bg) > contrast(accent, bg) ? colors[2] : colors[1]
}

/**
 * Voile du recto : la dominante de la palette, foncée juste assez pour que le titre
 * blanc reste lisible par-dessus. On s'arrête dès que le seuil est atteint, ce qui
 * laisse la teinte d'autant plus visible que la dominante est déjà sombre.
 * Rendu en « r g b » pour que le CSS applique ses propres alphas par-dessus.
 */
export function frontScrim(colors: Palette): string {
  const base = fromHex(colors[0])
  let t = 0.35
  let out = mix(base, FRONT_SCRIM_BASE, t)
  while (contrast([255, 255, 255], out) < SCRIM_MIN_CONTRAST && t < 1) {
    t = Math.min(1, t + 0.05)
    out = mix(base, FRONT_SCRIM_BASE, t)
  }
  return out.join(' ')
}

/**
 * Variables CSS de l'interface dérivées de la palette de la carte courante.
 * L'accent part de c2 (la couleur d'accent de la carte), les lueurs de fond gardent
 * les couleurs brutes — elles sont trop diffuses pour poser un problème de lisibilité.
 */
export function accentVars(colors: Palette): CSSProperties {
  const accent = readable(fromHex(colors[1]))
  return {
    '--accent': toHex(accent),
    '--accent-rgb': accent.join(' '),
    '--glow-1': colors[0],
    '--glow-2': colors[1],
    '--glow-3': colors[2],
  } as CSSProperties
}
