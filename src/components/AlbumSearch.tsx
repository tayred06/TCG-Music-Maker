import { useEffect, useState } from 'react'
import type { AlbumHit } from '../lib/itunes'
import { searchAlbums } from '../lib/itunes'
import { useDebounced } from '../lib/useDebounced'

type Props = {
  /** Appelé quand l'utilisateur choisit un album dans les résultats. */
  onPick: (hit: AlbumHit) => void
  /** true pendant l'import (tracklist + pochette + palette). */
  importing: boolean
}

const COUNTRIES = ['FR', 'US', 'GB', 'BE', 'CA', 'DE', 'JP']
/** Chaque recherche coûte jusqu'à 4 requêtes iTunes — on n'y va pas avant 3 caractères. */
const MIN_CHARS = 3

export function AlbumSearch({ onPick, importing }: Props) {
  const [term, setTerm] = useState('')
  const [country, setCountry] = useState('FR')
  const [hits, setHits] = useState<AlbumHit[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const query = useDebounced(term.trim())
  const tooShort = query.length > 0 && query.length < MIN_CHARS

  useEffect(() => {
    if (query.length < MIN_CHARS) {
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

    searchAlbums(query, country, controller.signal)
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
  }, [query, country])

  const showEmpty = query.length >= MIN_CHARS && !searching && !error && hits.length === 0

  return (
    <section className="space-y-2 rounded-md border border-neutral-800 bg-neutral-900/40 p-3">
      <span className="text-xs font-semibold tracking-widest text-neutral-400 uppercase">
        Importer depuis iTunes
      </span>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Artiste + album"
            className="w-full rounded border border-neutral-800 bg-neutral-950 py-1.5 pr-16 pl-2 text-sm text-neutral-100 outline-none focus:border-neutral-600"
          />
          <span className="absolute top-1/2 right-2 -translate-y-1/2 text-xs text-neutral-500">
            {searching ? (
              'Recherche…'
            ) : (
              term && (
                <button type="button" onClick={() => setTerm('')}>
                  Effacer
                </button>
              )
            )}
          </span>
        </div>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="rounded border border-neutral-800 bg-neutral-950 px-1.5 text-xs text-neutral-300 outline-none"
          title="Catalogue pays"
        >
          {COUNTRIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {tooShort && <p className="text-xs text-neutral-500">Encore un peu…</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {showEmpty && <p className="text-xs text-neutral-500">Aucun album trouvé.</p>}

      {hits.length > 0 && (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {hits.map((h) => (
            <li key={h.collectionId}>
              <button
                type="button"
                disabled={importing}
                onClick={() => {
                  // Vider le champ referme la liste et annule la recherche en vol.
                  setTerm('')
                  setHits([])
                  onPick(h)
                }}
                className="flex w-full items-center gap-2 rounded p-1.5 text-left hover:bg-neutral-800 disabled:opacity-40"
              >
                <img src={h.thumbUrl} alt="" className="h-10 w-10 shrink-0 rounded" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-neutral-100">{h.title}</span>
                  <span className="block truncate text-xs text-neutral-500">
                    {h.artist} · {h.year} · {h.trackCount} titres
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {importing && <p className="text-xs text-neutral-400">Import en cours…</p>}
    </section>
  )
}
