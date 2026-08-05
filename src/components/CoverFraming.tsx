import { useEffect, useRef, useState } from 'react'
import type { AlbumCard } from '../types'
import type { Offset } from '../lib/framing'
import {
  DEFAULT_OFFSET,
  MAX_ZOOM,
  MIN_ZOOM,
  imageOrigin,
  offsetOf,
  panBy,
  pointToUV,
  zoomOf,
} from '../lib/framing'
import { coverAspectOf } from '../lib/templates'
import { createSampler, type Sampler } from '../lib/sampler'

type Props = {
  card: AlbumCard
  onChange: (patch: { coverOffset?: Offset; coverZoom?: number }) => void
  /** Index de la couleur en cours de prélèvement, ou null si on est en mode déplacement. */
  picking: number | null
  onPicked: (hex: string) => void
}

/**
 * Le cadreur prend la forme de la zone photo du gabarit — portrait sur « Prisme »,
 * carrée sur « Collage », paysage sur les autres — pour montrer ce qui sera vraiment
 * visible. Ces bornes gardent la boîte dans le panneau quelle que soit l'orientation.
 */
const MAX_BOX_W = 200
const MAX_BOX_H = 235

function boxSize(aspect: number): { width: number; height: number } {
  const width = Math.round(Math.min(MAX_BOX_W, MAX_BOX_H * aspect))
  return { width, height: Math.round(width / aspect) }
}

/** Filet de sécurité pour les gestes qui n'émettent pas d'événement de fin exploitable. */
const IDLE = 200

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

type Point = { x: number; y: number }
type Framing = { coverOffset: Offset; coverZoom: number }

export function CoverFraming({ card, onChange, picking, onPicked }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  /**
   * Tous les doigts posés sur la boîte, à leur dernière position connue. Au doigt,
   * un deuxième point de contact est vite arrivé : sans les suivre, le second appui
   * écrasait l'origine du premier et l'image sautait.
   */
  const pointersRef = useRef(new Map<number, Point>())
  /** Écart entre les deux doigts au dernier événement — sert au pincement. */
  const pinchRef = useRef<number | null>(null)
  /**
   * Cadrage courant du geste, tenu en ref : `pointermove` est un événement continu,
   * dont React peut regrouper les rendus. Lire le cadrage dans l'état exposerait à
   * une valeur d'un cran en retard, et le déplacement partirait en escalier.
   */
  const liveRef = useRef<Framing | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [sampler, setSampler] = useState<Sampler | null>(null)
  const [hoverColor, setHoverColor] = useState<string | null>(null)
  /**
   * Le cadrage vit en local pendant le geste. Chaque remontée vers la carte repeint
   * les deux aperçus — flou et ombre portée compris — et réécrit la base : on ne la
   * fait qu'une fois le geste terminé.
   */
  const [draft, setDraft] = useState<Framing | null>(null)

  const offset = draft?.coverOffset ?? offsetOf(card)
  const zoom = draft?.coverZoom ?? zoomOf(card)

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
  }

  const commit = (next: Framing) => {
    clearTimer()
    setDraft(null)
    onChange(next)
  }

  /** Aperçu immédiat en local, remontée différée si aucun événement de fin n'arrive. */
  const preview = (next: Framing) => {
    setDraft(next)
    clearTimer()
    timerRef.current = setTimeout(() => commit(next), IDLE)
  }

  // Changer de carte abandonne le cadrage en cours : le reporter viserait la nouvelle.
  useEffect(() => {
    const pointers = pointersRef.current
    return () => {
      clearTimer()
      setDraft(null)
      pointers.clear()
      pinchRef.current = null
      liveRef.current = null
    }
  }, [card.id])

  useEffect(() => {
    if (!card.coverUrl) {
      setSampler(null)
      return
    }
    let alive = true
    void createSampler(card.coverUrl).then((s) => {
      if (alive) setSampler(() => s)
    })
    return () => {
      alive = false
    }
  }, [card.coverUrl])

  if (!card.coverUrl) return null

  const sampleAt = (clientX: number, clientY: number): string | null => {
    const rect = boxRef.current?.getBoundingClientRect()
    if (!rect || !sampler) return null
    const uv = pointToUV(clientX, clientY, rect, zoom, offset)
    return uv ? sampler(uv.u, uv.v) : null
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (picking !== null) {
      const hex = sampleAt(e.clientX, e.clientY)
      if (hex) onPicked(hex)
      return
    }
    const pointers = pointersRef.current
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // Le premier doigt fige le point de départ ; les suivants s'ajoutent au geste en cours.
    if (pointers.size === 1) liveRef.current = { coverOffset: offset, coverZoom: zoom }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pinchRef.current = distance(a, b)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (picking !== null) {
      setHoverColor(sampleAt(e.clientX, e.clientY))
      return
    }
    const pointers = pointersRef.current
    const previous = pointers.get(e.pointerId)
    const live = liveRef.current
    if (!previous || !live) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    const points = [...pointers.values()]
    let nextZoom = live.coverZoom
    // À deux doigts, l'écartement pilote le zoom — le geste attendu sur un cadrage.
    if (points.length >= 2) {
      const spread = distance(points[0], points[1])
      const before = pinchRef.current ?? spread
      pinchRef.current = spread
      if (before > 0) nextZoom = clamp((live.coverZoom * spread) / before, MIN_ZOOM, MAX_ZOOM)
    }

    /* Un seul doigt bouge par événement : diviser son déplacement par le nombre de
       contacts donne celui de leur barycentre, sinon le cadrage file deux fois trop vite. */
    const rect = e.currentTarget.getBoundingClientRect()
    const next: Framing = {
      coverOffset: panBy(
        live.coverOffset,
        (e.clientX - previous.x) / points.length,
        (e.clientY - previous.y) / points.length,
        rect.width,
        rect.height,
        nextZoom,
      ),
      coverZoom: nextZoom,
    }
    liveRef.current = next
    // Aucune remontée pendant le geste : elle repeint les deux aperçus, ce qui
    // saccadait le déplacement dès que le doigt marquait une pause.
    clearTimer()
    setDraft(next)
  }

  /** Fin d'un contact — `pointercancel` compris : iOS l'émet dès qu'il reprend le geste. */
  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current
    if (!pointers.delete(e.pointerId)) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (pointers.size < 2) pinchRef.current = null
    if (pointers.size > 0) return

    // Dernier doigt levé : le cadrage remonte enfin à la carte.
    const live = liveRef.current
    liveRef.current = null
    if (live) commit(live)
  }

  const box = boxSize(coverAspectOf(card.template))
  const { left, top, size } = imageOrigin(box.width, box.height, zoom, offset)

  return (
    /* Sous 420 px, la boîte de cadrage (200 px) et ses réglages ne tiennent plus
       côte à côte : on les empile, boîte centrée. */
    <div className="flex flex-col items-center gap-3 min-[420px]:flex-row min-[420px]:items-stretch">
      <div
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={() => setHoverColor(null)}
        style={box}
        className={`relative shrink-0 touch-none overflow-hidden rounded-lg ring-1 ring-[var(--line-strong)] ${
          picking !== null ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <img
          src={card.coverUrl}
          alt=""
          draggable={false}
          style={{
            position: 'absolute',
            left,
            top,
            width: size,
            height: size,
            // Sans quoi un appui long sur iOS ouvre le menu « Enregistrer l'image »
            // au milieu du geste, qui se termine alors par un `pointercancel`.
            WebkitTouchCallout: 'none',
          }}
          className="pointer-events-none max-w-none select-none"
        />
        {/* Repère de la zone de sécurité : 4 mm depuis le bord rogné. */}
        <div className="pointer-events-none absolute inset-[6%] border border-dashed border-white/30" />
      </div>

      <div className="flex w-full min-w-0 flex-1 flex-col justify-center gap-3 min-[420px]:w-auto">
        <label className="space-y-2">
          <span className="eyebrow flex items-baseline justify-between">
            Zoom
            <span className="mono text-[var(--text-2)]">{zoom.toFixed(2)}×</span>
          </span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => preview({ coverOffset: offset, coverZoom: Number(e.target.value) })}
            onPointerUp={() => draft && commit(draft)}
            onKeyUp={() => draft && commit(draft)}
            onBlur={() => draft && commit(draft)}
            className="slider"
          />
        </label>

        <button
          type="button"
          onClick={() => commit({ coverOffset: DEFAULT_OFFSET, coverZoom: MIN_ZOOM })}
          className="btn--link self-start"
        >
          Recentrer
        </button>

        <p className="text-[11px] leading-snug text-[var(--text-3)]">
          {picking !== null ? (
            'Clique sur la pochette pour prélever la couleur.'
          ) : (
            <>
              Glisse la pochette pour choisir le cadrage.
              <span className="hidden [@media(pointer:coarse)]:inline"> Pince pour zoomer.</span>
            </>
          )}
        </p>

        {picking !== null && hoverColor && (
          <span className="mono flex items-center gap-2 text-[var(--text-2)]">
            <i
              className="inline-block h-4 w-4 rounded-sm ring-1 ring-white/20"
              style={{ background: hoverColor }}
            />
            {hoverColor.toUpperCase()}
          </span>
        )}
      </div>
    </div>
  )
}
