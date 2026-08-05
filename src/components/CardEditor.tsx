import { useState } from 'react'
import type { AlbumCard, Palette } from '../types'
import { readCoverFile } from '../lib/image'
import { extractPalette } from '../lib/palette'
import { DEFAULT_OFFSET, MIN_ZOOM, visibleCrop } from '../lib/framing'
import type { MediaHit } from '../lib/media'
import { fetchCover } from '../lib/media'
import { coverAspectOf, TEMPLATES, templateOf } from '../lib/templates'
import { AlbumCardView } from './AlbumCardView'
import { MediaSearch } from './MediaSearch'
import { CoverFraming } from './CoverFraming'
import { TrackEditor } from './TrackEditor'

type Props = {
  card: AlbumCard
  onChange: (card: AlbumCard) => void
  onDelete: () => void
  /**
   * L'onglet vit dans App : passer d'une carte à l'autre le conserve — pratique pour
   * comparer deux visuels — mais créer une carte le ramène sur « Album », là où on
   * saisit ce qu'elle est.
   */
  tab: TabId
  onTab: (tab: TabId) => void
}

const PALETTE_LABELS = ['Dominante', 'Accent', 'Clair']
const TABS = [
  { id: 'album', label: 'Album' },
  { id: 'visuel', label: 'Visuel' },
  { id: 'titres', label: 'Titres' },
] as const

export type TabId = (typeof TABS)[number]['id']

export function CardEditor({ card, onChange, onDelete, tab, onTab }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [picking, setPicking] = useState<number | null>(null)

  const patch = (p: Partial<AlbumCard>) => onChange({ ...card, ...p, updatedAt: Date.now() })

  // La palette ne s'extrait que sur la portion visible — qui dépend du gabarit.
  const aspect = coverAspectOf(card.template)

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
        : await extractPalette(coverUrl, visibleCrop(framed, aspect))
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
        colors: await extractPalette(card.coverUrl, visibleCrop(card, aspect)),
        colorsLocked: false,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extraction impossible')
    } finally {
      setBusy(false)
    }
  }

  /**
   * Import iTunes ou YouTube : remplit tout sauf le numéro de série,
   * propre à l'exemplaire physique et jamais fourni par une API.
   */
  const importMedia = async (hit: MediaHit) => {
    setImporting(true)
    setError(null)
    setNotice(null)
    try {
      const album = await hit.resolve()
      // Un live YouTube en cours n'a pas de vignette figée : les métadonnées valent
      // d'être importées quand même, la pochette se choisit alors à la main.
      const blob = await fetchCover(album.coverUrls).catch(() => null)
      const cover = blob
        ? { coverUrl: await readCoverFile(blob), coverOffset: DEFAULT_OFFSET, coverZoom: MIN_ZOOM }
        : null
      const colors =
        cover && !card.colorsLocked
          ? await extractPalette(cover.coverUrl, visibleCrop({ ...card, ...cover }, aspect))
          : card.colors
      patch({
        title: album.title,
        artist: album.artist,
        genre: album.genre,
        year: album.year,
        label: album.label,
        colors,
        ...cover,
        tracks: album.tracks.length ? album.tracks : card.tracks,
      })
      if (!cover) setNotice('Métadonnées importées — pochette indisponible, à choisir à la main.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import impossible')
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
      <nav
        role="tablist"
        className="flex shrink-0 gap-1 border-b border-[var(--line)] px-3"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className="tab"
          >
            {t.label}
            {t.id === 'titres' && (
              <span className="mono ml-1.5 text-[var(--text-3)]">{card.tracks.length}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3 sm:p-4">
        {error && (
          <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {notice}
          </p>
        )}

        {tab === 'album' && (
          <>
            <MediaSearch onPick={(hit) => void importMedia(hit)} importing={importing} />
            <Section title="Métadonnées">
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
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
            </Section>
          </>
        )}

        {tab === 'visuel' && (
          <>
            <Section title="Gabarit">
              <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.hint}
                    aria-pressed={templateOf(card.template) === t.id}
                    onClick={() => patch({ template: t.id })}
                    className={`flex flex-col items-center gap-2 rounded-md border p-2 ${
                      templateOf(card.template) === t.id
                        ? 'border-[var(--glow-2)] bg-white/5'
                        : 'border-[var(--line)] hover:bg-white/5'
                    }`}
                  >
                    <AlbumCardView card={{ ...card, template: t.id }} face="front" width="56px" />
                    <span className="text-center text-[10px] leading-tight text-[var(--text-2)]">
                      {t.label}
                    </span>
                  </button>
                ))}
              </div>
            </Section>

            <Section
              title="Pochette"
              action={
                <label className="btn--link cursor-pointer">
                  {card.coverUrl ? 'Remplacer' : 'Choisir une image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void onCover(e.target.files?.[0])}
                  />
                </label>
              }
            >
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
                <p className="text-xs text-[var(--text-3)]">
                  Aucune pochette — importe un album ou choisis une image.
                </p>
              )}
              {busy && <p className="mt-2 text-xs text-[var(--text-3)]">Traitement…</p>}
            </Section>

            <Section
              title="Palette"
              action={
                <button
                  type="button"
                  onClick={() => void reextract()}
                  disabled={!card.coverUrl || busy}
                  className="btn--link"
                >
                  Réextraire
                </button>
              }
            >
              <div className="grid grid-cols-3 gap-2">
                {card.colors.map((c, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="color"
                        value={c}
                        onChange={(e) => setColor(i, e.target.value)}
                        className="swatch"
                        aria-label={PALETTE_LABELS[i]}
                      />
                      <button
                        type="button"
                        disabled={!card.coverUrl}
                        title="Prélever sur la pochette"
                        aria-pressed={picking === i}
                        onClick={() => setPicking(picking === i ? null : i)}
                        className={`btn h-[34px] w-9 shrink-0 justify-center px-0 text-base ${
                          picking === i ? 'btn--primary' : ''
                        }`}
                      >
                        ⌖
                      </button>
                    </div>
                    <span className="mono block text-[var(--text-3)]">
                      {PALETTE_LABELS[i].toUpperCase()}
                      <br />
                      {c.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
              {card.colorsLocked && (
                <p className="mt-2.5 text-[11px] text-[var(--text-3)]">
                  Palette fixée à la main — plus recalculée à l'import d'une pochette.
                </p>
              )}
            </Section>
          </>
        )}

        {tab === 'titres' && (
          <TrackEditor tracks={card.tracks} onChange={(tracks) => patch({ tracks })} />
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-between border-t border-[var(--line)] px-4 py-2.5">
        <span className="mono text-[var(--text-3)]">
          {new Date(card.updatedAt).toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          })}
          {' · ENREGISTRÉ'}
        </span>
        <button type="button" onClick={onDelete} className="btn btn--danger">
          Supprimer
        </button>
      </footer>
    </div>
  )
}

/** Bloc de réglages : titre, action optionnelle à droite, contenu encadré. */
function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="eyebrow">{title}</span>
        {action}
      </div>
      <div className="panel p-3">{children}</div>
    </section>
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
    <label className="block">
      <span className="eyebrow mb-1.5 block">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="field"
      />
    </label>
  )
}
