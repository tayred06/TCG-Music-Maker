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
import { createSampler, type Sampler } from '../lib/sampler'

type Props = {
  card: AlbumCard
  onChange: (patch: { coverOffset?: Offset; coverZoom?: number }) => void
  /** Index de la couleur en cours de prélèvement, ou null si on est en mode déplacement. */
  picking: number | null
  onPicked: (hex: string) => void
}

const BOX_W = 168
const BOX_H = Math.round((BOX_W * 88) / 63)
/** Filet de sécurité pour les gestes qui n'émettent pas d'événement de fin exploitable. */
const IDLE = 200

type Framing = { coverOffset: Offset; coverZoom: number }

export function CoverFraming({ card, onChange, picking, onPicked }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ x: number; y: number } | null>(null)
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
    return () => {
      clearTimer()
      setDraft(null)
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
    dragRef.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (picking !== null) {
      setHoverColor(sampleAt(e.clientX, e.clientY))
      return
    }
    const start = dragRef.current
    if (!start) return
    const rect = e.currentTarget.getBoundingClientRect()
    preview({
      coverOffset: panBy(
        offset,
        e.clientX - start.x,
        e.clientY - start.y,
        rect.width,
        rect.height,
        zoom,
      ),
      coverZoom: zoom,
    })
    dragRef.current = { x: e.clientX, y: e.clientY }
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasDragging = dragRef.current !== null
    dragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (wasDragging && draft) commit(draft)
  }

  const { left, top, size } = imageOrigin(BOX_W, BOX_H, zoom, offset)

  return (
    <div className="flex gap-3">
      <div
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={(e) => {
          endDrag(e)
          setHoverColor(null)
        }}
        style={{ width: BOX_W, height: BOX_H }}
        className={`relative shrink-0 touch-none overflow-hidden rounded-lg ring-1 ring-[var(--line-strong)] ${
          picking !== null ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <img
          src={card.coverUrl}
          alt=""
          draggable={false}
          style={{ position: 'absolute', left, top, width: size, height: size }}
          className="max-w-none select-none"
        />
        {/* Repère de la zone de sécurité : 4 mm depuis le bord rogné. */}
        <div className="pointer-events-none absolute inset-[6%] border border-dashed border-white/30" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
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
          {picking !== null
            ? 'Clique sur la pochette pour prélever la couleur.'
            : 'Glisse la pochette pour choisir le cadrage.'}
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
