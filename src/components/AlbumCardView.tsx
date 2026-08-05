import { memo, useCallback, useRef, type CSSProperties } from 'react'
import type { AlbumCard } from '../types'
import { runtime, trackNumber } from '../lib/duration'
import { coverStyle } from '../lib/framing'
import { backInk, frontScrim } from '../lib/accent'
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
  }) as CSSProperties

function titleClass(title: string): string {
  if (title.length > 34) return 'card__title card__title--xlong'
  if (title.length > 20) return 'card__title card__title--long'
  return 'card__title'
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

  return (
    <div
      ref={ref}
      className={[
        'card',
        `card--${face}`,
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
          {face === 'front' ? <FrontFace card={card} /> : <BackFace card={card} />}
        </div>
      </div>
    </div>
  )
})

function FrontFace({ card }: { card: AlbumCard }) {
  return (
    <>
      {card.coverUrl ? (
        <div className="card__cover" style={coverStyle(card)} />
      ) : (
        <div className="card__cover-fallback" />
      )}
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
