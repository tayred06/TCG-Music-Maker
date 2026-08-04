import { useState } from 'react'
import type { Track } from '../types'

type Props = {
  tracks: Track[]
  onChange: (tracks: Track[]) => void
}

/** "01. Forcing 3:00" / "Forcing<TAB>3:00" / "Forcing - 3:00" → { name, duration } */
function parseLine(line: string): Track | null {
  const clean = line.trim().replace(/^\d{1,2}\s*[.)\-–]\s*/, '')
  if (!clean) return null
  const m = /(\d{1,2}:[0-5]\d)\s*$/.exec(clean)
  if (!m) return { name: clean, duration: '' }
  return {
    name: clean.slice(0, m.index).replace(/[\s\-–—.·|]+$/, '').trim(),
    duration: m[1],
  }
}

export function TrackEditor({ tracks, onChange }: Props) {
  const [bulk, setBulk] = useState('')
  const [showBulk, setShowBulk] = useState(false)

  const update = (i: number, patch: Partial<Track>) =>
    onChange(tracks.map((t, idx) => (idx === i ? { ...t, ...patch } : t)))

  const move = (i: number, delta: number) => {
    const target = i + delta
    if (target < 0 || target >= tracks.length) return
    const next = [...tracks]
    ;[next[i], next[target]] = [next[target], next[i]]
    onChange(next)
  }

  const applyBulk = () => {
    const parsed = bulk.split('\n').map(parseLine).filter((t): t is Track => t !== null)
    if (parsed.length) onChange(parsed)
    setBulk('')
    setShowBulk(false)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-widest text-neutral-400 uppercase">
          Tracklist · {tracks.length}
        </span>
        <button
          type="button"
          onClick={() => setShowBulk((v) => !v)}
          className="text-xs text-neutral-400 underline underline-offset-2 hover:text-neutral-200"
        >
          Coller une liste
        </button>
      </div>

      {showBulk && (
        <div className="space-y-2 rounded-md border border-neutral-800 bg-neutral-900/60 p-2">
          <textarea
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            rows={6}
            placeholder={'01. Forcing 3:00\n02. Le Monde A Changé 3:16'}
            className="w-full rounded bg-neutral-950 p-2 font-mono text-xs text-neutral-200 outline-none focus:ring-1 focus:ring-neutral-600"
          />
          <button
            type="button"
            onClick={applyBulk}
            className="rounded bg-neutral-200 px-3 py-1 text-xs font-semibold text-neutral-900 hover:bg-white"
          >
            Remplacer la tracklist
          </button>
        </div>
      )}

      <ul className="space-y-1">
        {tracks.map((t, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="w-6 shrink-0 text-right font-mono text-xs text-neutral-500">
              {String(i + 1).padStart(2, '0')}
            </span>
            <input
              value={t.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Titre"
              className="min-w-0 flex-1 rounded border border-neutral-800 bg-neutral-950 px-2 py-1 text-sm text-neutral-100 outline-none focus:border-neutral-600"
            />
            <input
              value={t.duration}
              onChange={(e) => update(i, { duration: e.target.value })}
              placeholder="3:07"
              className="w-16 shrink-0 rounded border border-neutral-800 bg-neutral-950 px-2 py-1 text-center font-mono text-xs text-neutral-100 outline-none focus:border-neutral-600"
            />
            <div className="flex shrink-0">
              <IconButton label="Monter" onClick={() => move(i, -1)}>
                ↑
              </IconButton>
              <IconButton label="Descendre" onClick={() => move(i, 1)}>
                ↓
              </IconButton>
              <IconButton
                label="Supprimer"
                onClick={() => onChange(tracks.filter((_, idx) => idx !== i))}
              >
                ×
              </IconButton>
            </div>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => onChange([...tracks, { name: '', duration: '' }])}
        className="w-full rounded border border-dashed border-neutral-700 py-1.5 text-xs text-neutral-400 hover:border-neutral-500 hover:text-neutral-200"
      >
        + Ajouter un titre
      </button>
    </div>
  )
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="h-7 w-6 text-neutral-500 hover:text-neutral-100"
    >
      {children}
    </button>
  )
}
