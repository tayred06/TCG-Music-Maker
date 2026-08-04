import { useState } from 'react'
import type { AlbumCard, Palette } from '../types'
import { readCoverFile } from '../lib/image'
import { extractPalette } from '../lib/palette'
import { DEFAULT_OFFSET, MIN_ZOOM, visibleCrop } from '../lib/framing'
import type { AlbumHit } from '../lib/itunes'
import { fetchCover, fetchTracks } from '../lib/itunes'
import { AlbumSearch } from './AlbumSearch'
import { CoverFraming } from './CoverFraming'
import { TrackEditor } from './TrackEditor'

type Props = {
  card: AlbumCard
  onChange: (card: AlbumCard) => void
  onDelete: () => void
}

const PALETTE_LABELS = ['Dominante', 'Accent', 'Clair']
const TABS = [
  { id: 'album', label: 'Album' },
  { id: 'visuel', label: 'Visuel' },
  { id: 'titres', label: 'Titres' },
] as const

type TabId = (typeof TABS)[number]['id']

export function CardEditor({ card, onChange, onDelete }: Props) {
  const [tab, setTab] = useState<TabId>('album')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [picking, setPicking] = useState<number | null>(null)

  const patch = (p: Partial<AlbumCard>) => onChange({ ...card, ...p, updatedAt: Date.now() })

  const onCover = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const coverUrl = await readCoverFile(file)
      const framed = { ...card, coverUrl, coverOffset: DEFAULT_OFFSET, coverZoom: MIN_ZOOM }
      // On ne recalcule la palette que si l'utilisateur ne l'a pas verrouillée à la main.
      const colors = card.colorsLocked
        ? card.colors
        : await extractPalette(coverUrl, visibleCrop(framed))
      patch({ ...framed, colors })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import impossible')
    } finally {
      setBusy(false)
    }
  }

  const reextract = async () => {
    if (!card.coverUrl) return
    setBusy(true)
    setError(null)
    try {
      patch({
        colors: await extractPalette(card.coverUrl, visibleCrop(card)),
        colorsLocked: false,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extraction impossible')
    } finally {
      setBusy(false)
    }
  }

  /**
   * Import iTunes : remplit tout sauf le numéro de série,
   * propre à l'exemplaire physique et jamais fourni par l'API.
   */
  const importAlbum = async (hit: AlbumHit) => {
    setImporting(true)
    setError(null)
    try {
      const tracks = await fetchTracks(hit.collectionId)
      const coverUrl = await readCoverFile(await fetchCover(hit.coverUrl))
      const framed = { ...card, coverUrl, coverOffset: DEFAULT_OFFSET, coverZoom: MIN_ZOOM }
      const colors = card.colorsLocked
        ? card.colors
        : await extractPalette(coverUrl, visibleCrop(framed))
      patch({
        title: hit.title,
        artist: hit.artist,
        genre: hit.genre,
        year: hit.year,
        label: hit.label,
        coverUrl,
        colors,
        coverOffset: DEFAULT_OFFSET,
        coverZoom: MIN_ZOOM,
        tracks: tracks.length ? tracks : card.tracks,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import iTunes impossible')
    } finally {
      setImporting(false)
    }
  }

  const setColor = (i: number, value: string) => {
    const colors = [...card.colors] as Palette
    colors[i] = value
    patch({ colors, colorsLocked: true })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <nav className="flex shrink-0 gap-1 border-b border-neutral-800 px-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-xs font-semibold tracking-wide uppercase ${
              tab === t.id
                ? 'border-neutral-200 text-neutral-100'
                : 'border-transparent text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {t.label}
            {t.id === 'titres' && (
              <span className="ml-1.5 font-mono text-[10px] text-neutral-500">
                {card.tracks.length}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {error && <p className="text-xs text-red-400">{error}</p>}

        {tab === 'album' && (
          <>
            <AlbumSearch onPick={(hit) => void importAlbum(hit)} importing={importing} />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Titre de l'album"
                value={card.title}
                onChange={(v) => patch({ title: v })}
              />
              <Field label="Artiste" value={card.artist} onChange={(v) => patch({ artist: v })} />
              <Field
                label="Genre"
                value={card.genre}
                onChange={(v) => patch({ genre: v.toUpperCase() })}
              />
              <Field label="Année" value={card.year} onChange={(v) => patch({ year: v })} />
              <Field label="Label" value={card.label} onChange={(v) => patch({ label: v })} />
              <Field
                label="Numéro de série"
                value={card.serial}
                placeholder="003/150"
                onChange={(v) => patch({ serial: v })}
              />
            </div>
          </>
        )}

        {tab === 'visuel' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Pochette</Label>
                <label className="cursor-pointer text-xs text-neutral-400 underline underline-offset-2 hover:text-neutral-200">
                  {card.coverUrl ? 'Remplacer' : 'Choisir une image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void onCover(e.target.files?.[0])}
                  />
                </label>
              </div>
              {card.coverUrl ? (
                <CoverFraming
                  card={card}
                  onChange={patch}
                  picking={picking}
                  onPicked={(hex) => {
                    if (picking !== null) setColor(picking, hex)
                    setPicking(null)
                  }}
                />
              ) : (
                <p className="text-xs text-neutral-500">
                  Aucune pochette — importe un album ou choisis une image.
                </p>
              )}
              {busy && <p className="text-xs text-neutral-500">Traitement…</p>}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Palette</Label>
                <button
                  type="button"
                  onClick={() => void reextract()}
                  disabled={!card.coverUrl || busy}
                  className="text-xs text-neutral-400 underline underline-offset-2 hover:text-neutral-200 disabled:opacity-40 disabled:no-underline"
                >
                  Réextraire
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {card.colors.map((c, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex gap-1">
                      <input
                        type="color"
                        value={c}
                        onChange={(e) => setColor(i, e.target.value)}
                        className="h-9 min-w-0 flex-1 cursor-pointer rounded border border-neutral-800 bg-neutral-950"
                      />
                      <button
                        type="button"
                        disabled={!card.coverUrl}
                        title="Prélever sur la pochette"
                        aria-pressed={picking === i}
                        onClick={() => setPicking(picking === i ? null : i)}
                        className={`h-9 w-8 shrink-0 rounded border text-sm disabled:opacity-30 ${
                          picking === i
                            ? 'border-neutral-300 bg-neutral-200 text-neutral-900'
                            : 'border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-neutral-100'
                        }`}
                      >
                        ⌖
                      </button>
                    </div>
                    <span className="block font-mono text-[10px] text-neutral-500">
                      {PALETTE_LABELS[i]} {c}
                    </span>
                  </div>
                ))}
              </div>
              {card.colorsLocked && (
                <p className="text-[11px] text-neutral-500">
                  Palette fixée à la main — plus recalculée à l'import d'une pochette.
                </p>
              )}
            </section>
          </>
        )}

        {tab === 'titres' && (
          <TrackEditor tracks={card.tracks} onChange={(tracks) => patch({ tracks })} />
        )}
      </div>

      <footer className="shrink-0 border-t border-neutral-800 px-3 py-2">
        <button
          type="button"
          onClick={onDelete}
          className="text-xs text-red-400/80 hover:text-red-300"
        >
          Supprimer cette carte
        </button>
      </footer>
    </div>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs font-semibold tracking-widest text-neutral-400 uppercase">
      {children}
    </span>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <label className="block space-y-1">
      <Label>{label}</Label>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100 outline-none focus:border-neutral-600"
      />
    </label>
  )
}
