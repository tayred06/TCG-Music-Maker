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
    <section>
      <div className="mb-2 flex items-center justify-between">
        <span className="eyebrow">Tracklist · {tracks.length}</span>
        <button type="button" onClick={() => setShowBulk((v) => !v)} className="btn--link">
          {showBulk ? 'Fermer' : 'Coller une liste'}
        </button>
      </div>

      {showBulk && (
        <div className="panel mb-2 space-y-2 p-2.5">
          <textarea
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            rows={6}
            placeholder={'01. Forcing 3:00\n02. Le Monde A Changé 3:16'}
            className="field font-mono text-xs"
          />
          <button type="button" onClick={applyBulk} className="btn btn--primary">
            Remplacer la tracklist
          </button>
        </div>
      )}

      <ul className="panel divide-y divide-[var(--line)] overflow-hidden">
        {tracks.map((t, i) => (
          <li key={i} className="group flex items-center gap-2 px-2.5 py-1.5">
            <span className="mono w-5 shrink-0 text-right text-[var(--text-3)]">
              {String(i + 1).padStart(2, '0')}
            </span>
            <input
              value={t.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Titre"
              className="field h-9 min-w-0 flex-1 border-transparent bg-transparent px-1.5 hover:border-[var(--line)] lg:h-7"
            />
            <input
              value={t.duration}
              onChange={(e) => update(i, { duration: e.target.value })}
              placeholder="3:07"
              className="field mono h-9 w-16 shrink-0 border-transparent bg-transparent px-1 text-center hover:border-[var(--line)] lg:h-7 lg:w-14"
            />
            {/* Sans survol, les actions de ligne resteraient introuvables : elles sont
                toujours visibles au doigt, révélées au survol à la souris. */}
            <div className="flex shrink-0 transition-opacity focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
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
        className="mt-2 w-full rounded-lg border border-dashed border-[var(--line-strong)] py-2 text-xs font-semibold text-[var(--text-3)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        + Ajouter un titre
      </button>
    </section>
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
      className="icon-btn"
    >
      {children}
    </button>
  )
}
