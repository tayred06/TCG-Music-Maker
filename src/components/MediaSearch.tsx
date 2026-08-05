import { useEffect, useState } from 'react'
import type { MediaHit } from '../lib/media'
import { searchAlbums } from '../lib/itunes'
import { getApiKey, parseYouTubeUrl, searchYouTube, setApiKey } from '../lib/youtube'
import { useDebounced } from '../lib/useDebounced'

type Props = {
  /** Appelé quand l'utilisateur choisit un résultat. */
  onPick: (hit: MediaHit) => void
  /** true pendant l'import (tracklist + pochette + palette). */
  importing: boolean
}

type Source = 'itunes' | 'youtube'

const SOURCES: { id: Source; label: string; placeholder: string }[] = [
  { id: 'itunes', label: 'iTunes', placeholder: 'Artiste + album' },
  { id: 'youtube', label: 'YouTube', placeholder: 'Lien YouTube, ou artiste + concert' },
]

const COUNTRIES = ['FR', 'US', 'GB', 'BE', 'CA', 'DE', 'JP']
/** Chaque recherche coûte jusqu'à 4 requêtes iTunes — on n'y va pas avant 3 caractères. */
const MIN_CHARS = 3
const CONSOLE_URL = 'https://console.cloud.google.com/apis/credentials'

export function MediaSearch({ onPick, importing }: Props) {
  const [source, setSource] = useState<Source>('itunes')
  const [term, setTerm] = useState('')
  const [country, setCountry] = useState('FR')
  const [apiKey, setKeyState] = useState(getApiKey)
  const [showKey, setShowKey] = useState(false)
  const [hits, setHits] = useState<MediaHit[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const query = useDebounced(term.trim())
  const isUrl = source === 'youtube' && parseYouTubeUrl(query) !== null
  // Un lien identifie déjà la vidéo : ni longueur minimale, ni clé API.
  const ready = isUrl || query.length >= MIN_CHARS
  const needsKey = source === 'youtube' && !isUrl && !apiKey && query.length > 0

  useEffect(() => {
    if (!ready || needsKey) {
      setHits([])
      setError(null)
      setSearching(false)
      return
    }

    // AbortController : une frappe suivante annule la requête en vol,
    // ce qui évite qu'un résultat périmé écrase le plus récent.
    const controller = new AbortController()
    setSearching(true)
    setError(null)

    const run =
      source === 'itunes'
        ? searchAlbums(query, country, controller.signal)
        : searchYouTube(query, apiKey, controller.signal)

    run
      .then((results) => {
        setHits(results)
        setSearching(false)
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setError(e instanceof Error ? e.message : 'Recherche impossible')
        setSearching(false)
      })

    return () => controller.abort()
  }, [query, country, source, apiKey, ready, needsKey])

  const saveKey = (value: string) => {
    setKeyState(value.trim())
    setApiKey(value)
  }

  const switchTo = (next: Source) => {
    setSource(next)
    setHits([])
    setError(null)
  }

  const tooShort = !ready && query.length > 0
  const showEmpty = ready && !needsKey && !searching && !error && hits.length === 0
  const placeholder = SOURCES.find((s) => s.id === source)?.placeholder

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="eyebrow">Importer</span>
        <div role="tablist" className="flex gap-1">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={source === s.id}
              onClick={() => switchTo(s.id)}
              className="tab"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel space-y-2.5 p-3">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={placeholder}
              className="field pr-20 pl-8"
            />
            <span
              aria-hidden
              className="absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-[var(--text-3)]"
            >
              ⌕
            </span>
            <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-[var(--text-3)]">
              {searching ? (
                <span className="text-[var(--accent)]">Recherche…</span>
              ) : (
                term && (
                  <button type="button" className="btn--link" onClick={() => setTerm('')}>
                    Effacer
                  </button>
                )
              )}
            </span>
          </div>
          {source === 'itunes' ? (
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="field mono w-16 shrink-0 px-2"
              title="Catalogue pays"
            >
              {COUNTRIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-pressed={showKey}
              title="Clé API YouTube"
              className={`btn w-16 shrink-0 justify-center px-0 ${apiKey ? '' : 'btn--primary'}`}
            >
              Clé
            </button>
          )}
        </div>

        {source === 'youtube' && showKey && (
          <div className="space-y-1.5 rounded-lg border border-[var(--line)] p-2.5">
            <input
              value={apiKey}
              onChange={(e) => saveKey(e.target.value)}
              placeholder="AIza…"
              className="field mono text-xs"
              autoComplete="off"
              spellCheck={false}
            />
            <p className="text-[11px] leading-relaxed text-[var(--text-3)]">
              Clé YouTube Data API v3, gardée dans ce navigateur. Sans elle, seul le collage d'un
              lien fonctionne — la recherche par mots-clés, l'année, les chapitres et les durées
              passent par l'API.{' '}
              <a href={CONSOLE_URL} target="_blank" rel="noreferrer" className="btn--link">
                Console Google
              </a>
            </p>
          </div>
        )}

        {tooShort && <p className="text-xs text-[var(--text-3)]">Encore un peu…</p>}
        {needsKey && (
          <p className="text-xs text-[var(--text-3)]">
            Colle un lien YouTube, ou ajoute une clé API pour chercher par mots-clés.
          </p>
        )}
        {error && <p className="text-xs text-red-400">{error}</p>}
        {showEmpty && <p className="text-xs text-[var(--text-3)]">Aucun résultat.</p>}

        {hits.length > 0 && (
          <ul className="-mx-1 max-h-64 space-y-0.5 overflow-y-auto px-1">
            {hits.map((h) => (
              <li key={h.key}>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => {
                    // Vider le champ referme la liste et annule la recherche en vol.
                    setTerm('')
                    setHits([])
                    onPick(h)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40"
                >
                  <img
                    src={h.thumbUrl}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded object-cover ring-1 ring-white/10"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px]">{h.title}</span>
                    <span className="block truncate text-[11px] text-[var(--text-3)]">
                      {[h.artist, h.year, h.count ? `${h.count} titres` : h.badge]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {importing && <p className="text-xs text-[var(--accent)]">Import en cours…</p>}
      </div>
    </section>
  )
}
