import { memo, useCallback, useRef, type CSSProperties } from 'react'
import type { AlbumCard } from '../types'
import { runtime, trackNumber } from '../lib/duration'
import { coverStyle } from '../lib/framing'
import { backInk, frontScrim, onColor, onDark, titleInk } from '../lib/accent'
import {
  coverAspectOf,
  HORIZON_REFLECT_ASPECT,
  templateOf,
  type TemplateId,
} from '../lib/templates'
import './card.css'

type Face = 'front' | 'back'

type Props = {
  card: AlbumCard
  face: Face
  /** Largeur de la carte, avec unité : "340px" en aperçu, "63mm" à l'impression. */
  width: string
  /** Tilt 3D + ombre portée — écran uniquement, jamais à l'impression. */
  interactive?: boolean
}

const paletteVars = (card: AlbumCard): CSSProperties =>
  ({
    '--c1': card.colors[0],
    '--c2': card.colors[1],
    '--c3': card.colors[2],
    '--ink': backInk(card.colors),
    '--scrim': frontScrim(card.colors),
    // Encres des textes posés sur un aplat de palette — voir `accent.ts`.
    '--on-c2': onColor(card.colors[1]),
    '--on-c3': onColor(card.colors[2]),
    '--on-dark': onDark(card.colors),
    '--title-ink': titleInk(card.colors),
  }) as CSSProperties

function titleClass(title: string): string {
  if (title.length > 34) return 'card__title card__title--xlong'
  if (title.length > 20) return 'card__title card__title--long'
  return 'card__title'
}

/**
 * Pochette cadrée par l'utilisateur, ou le motif de repli quand il n'y en a pas.
 * `aspect` est la forme de la boîte qui l'accueille : elle varie d'un gabarit à
 * l'autre, et le cadrage s'y adapte au lieu de supposer une zone au format carte.
 */
function Cover({
  card,
  aspect,
  className = '',
}: {
  card: AlbumCard
  aspect: number
  className?: string
}) {
  if (!card.coverUrl) return <div className="card__cover-fallback" />
  return <div className={`card__cover ${className}`.trim()} style={coverStyle(card, aspect)} />
}

const FRONTS: Record<TemplateId, (props: { card: AlbumCard }) => React.ReactElement> = {
  prisme: PrismeFront,
  horizon: HorizonFront,
  collage: CollageFront,
  panorama: PanoramaFront,
}

/**
 * Mémoïsé : sans ça, le moindre re-render de l'app relancerait le rendu — donc le
 * repeint — des deux aperçus, et `useDeferredValue` en amont ne servirait à rien.
 */
export const AlbumCardView = memo(function AlbumCardView({
  card,
  face,
  width,
  interactive = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)

  const onMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!interactive || !ref.current) return
      const r = ref.current.getBoundingClientRect()
      const px = (e.clientX - r.left) / r.width
      const py = (e.clientY - r.top) / r.height
      ref.current.style.transform =
        `perspective(1500px) rotateY(${(px - 0.5) * 15}deg) ` +
        `rotateX(${-(py - 0.5) * 15}deg) translateY(-8px) scale(1.03)`
    },
    [interactive],
  )

  const onLeave = useCallback(() => {
    if (!interactive || !ref.current) return
    ref.current.style.transform = 'perspective(1500px)'
  }, [interactive])

  const dense = card.tracks.length > 15
  const template = templateOf(card.template)
  const Front = FRONTS[template]

  return (
    <div
      ref={ref}
      className={[
        'card',
        `card--${face}`,
        `card--t-${template}`,
        interactive ? 'card--interactive' : '',
        dense ? 'card--dense' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ...paletteVars(card), '--w': width } as CSSProperties}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <div className="card__frame">
        <div className="card__inner">
          {face === 'front' ? <Front card={card} /> : <BackFace card={card} />}
        </div>
      </div>
    </div>
  )
})

/* ---- Recto « Prisme » : full-art, colonne latérale verticale ---- */
function PrismeFront({ card }: { card: AlbumCard }) {
  return (
    <>
      <Cover card={card} aspect={coverAspectOf('prisme')} />
      <div className="card__rail">
        <span className="card__genre">{card.genre}</span>
        <span className="card__serial">{card.serial}</span>
      </div>

      <div className="card__titleblock">
        <div className="card__artist">{card.artist}</div>
        <div className={titleClass(card.title)}>{card.title}</div>
        <div className="card__swatches">
          {card.colors.map((c, i) => (
            <i key={i} style={{ background: c }} />
          ))}
        </div>
        <div className="card__meta">
          {[card.year, card.label].filter(Boolean).join(' · ')}
        </div>
      </div>
    </>
  )
}

/* ---- Recto « Horizon or » : pochette en haut, reflet en bas, bandeau incliné ---- */
function HorizonFront({ card }: { card: AlbumCard }) {
  return (
    <>
      <div className="horizon__sky">
        <Cover card={card} aspect={coverAspectOf('horizon')} />
        <div className="card__layer horizon__sky-scrim" />
        <div className="horizon__head card__mono">
          <span>{card.genre}</span>
          <span>{card.serial}</span>
        </div>
      </div>

      <div className="horizon__ground">
        <Cover card={card} aspect={HORIZON_REFLECT_ASPECT} className="horizon__reflect" />
        <div className="card__layer horizon__ground-scrim" />
        <div className="card__layer horizon__ground-tint" />
      </div>

      <div className="horizon__band">
        <div className="horizon__band-name">{card.artist}</div>
        <div className="horizon__band-stripes">
          {card.colors.map((c, i) => (
            <i key={i} style={{ background: c }} />
          ))}
        </div>
      </div>

      <div className="horizon__foot">
        <div className={titleClass(card.title)}>{card.title}</div>
        <div className="horizon__meta card__mono">
          <span>{card.year}</span>
          <span>{card.label}</span>
        </div>
      </div>
    </>
  )
}

/* ---- Recto « Collage XL » : plaques de couleur débordantes sous la pochette ---- */
function CollageFront({ card }: { card: AlbumCard }) {
  return (
    <>
      <div className="collage__plate collage__plate--back" />
      <div className="collage__plate collage__plate--mid" />
      <div className="collage__photo">
        <Cover card={card} aspect={coverAspectOf('collage')} />
      </div>

      <div className="collage__head card__mono">
        <span>{card.genre}</span>
        <span className="collage__serial">{card.serial}</span>
      </div>

      <div className="collage__foot">
        <div className="collage__chip">{card.artist}</div>
        <div className={titleClass(card.title)}>{card.title}</div>
        <div className="collage__meta card__mono">
          <span>{card.year}</span>
          <span>{card.label}</span>
        </div>
      </div>
    </>
  )
}

/* ---- Recto « Panorama XL » : bandeau photo arrondi, bloc titre clair ---- */
function PanoramaFront({ card }: { card: AlbumCard }) {
  return (
    <>
      <div className="panorama__banner">
        <Cover card={card} aspect={coverAspectOf('panorama')} />
        <div className="card__layer panorama__banner-scrim" />
        <div className="panorama__head card__mono">
          <span>{card.genre}</span>
          <span>{card.serial}</span>
        </div>
        <div className="panorama__chip">{card.artist}</div>
      </div>

      <div className="panorama__body">
        <div className={titleClass(card.title)}>{card.title}</div>
        <div className="panorama__bottom">
          <div className="panorama__meta card__mono">
            <span>{[card.year, card.label].filter(Boolean).join(' · ')}</span>
            <span>
              {card.tracks.length} titres · {runtime(card.tracks)}
            </span>
          </div>
          <div className="panorama__dots">
            {card.colors.map((c, i) => (
              <i key={i} style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

function BackFace({ card }: { card: AlbumCard }) {
  return (
    <>
      {card.coverUrl && (
        <div
          className="card__back-cover"
          style={{ backgroundImage: `url("${card.coverUrl}")` }}
        />
      )}
      <div className="card__layer card__back-tint" />
      <div className="card__layer card__back-scrim" />
      <div className="card__layer card__back-edges" />

      <div className="card__backbody">
        <div className="card__backhead">
          <span className="card__backhead-label">Tracklist</span>
          <span className="card__count">{card.tracks.length} titres</span>
        </div>

        <div className="card__tracks">
          {card.tracks.map((t, i) => (
            <div className="card__track" key={i}>
              <span className="card__track-n">{trackNumber(i)}</span>
              <span className="card__track-name">{t.name}</span>
              <span className="card__track-dur">{t.duration}</span>
            </div>
          ))}
        </div>

        <div className="card__backfoot">
          <span>{card.artist}</span>
          <span>
            {runtime(card.tracks)}
            {card.serial && ` · ${card.serial}`}
          </span>
        </div>
      </div>
    </>
  )
}
