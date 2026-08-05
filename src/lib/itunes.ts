import type { Track } from '../types'
import type { ImportedAlbum, MediaHit } from './media'

const API = 'https://itunes.apple.com'

export type AlbumHit = MediaHit & {
  collectionId: number
  genre: string
  label: string
  /** Pochette pleine résolution, dérivée de la vignette */
  coverUrl: string
}

type RawAlbum = {
  wrapperType?: string
  collectionType?: string
  collectionId: number
  collectionName: string
  artistName: string
  releaseDate?: string
  primaryGenreName?: string
  copyright?: string
  trackCount?: number
  artworkUrl100?: string
}

type RawArtist = {
  artistId: number
  artistName: string
}

type RawTrack = {
  wrapperType: string
  kind?: string
  trackName?: string
  trackNumber?: number
  discNumber?: number
  trackTimeMillis?: number
}

/** Les URLs d'artwork iTunes sont des templates : le suffixe porte la taille. */
function artworkAt(url: string | undefined, size: number): string {
  if (!url) return ''
  return url.replace(/\/\d+x\d+bb\.jpg$/, `/${size}x${size}bb.jpg`)
}

/** "℗ 2001 Daft Life Limited" → "Daft Life Limited" */
function parseLabel(copyright: string | undefined): string {
  if (!copyright) return ''
  return copyright.replace(/^[℗©\s]*\d{4}\s*/, '').trim()
}

function msToDuration(ms: number | undefined): string {
  if (!ms) return ''
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function toHit(a: RawAlbum, country: string): AlbumHit {
  const hit: AlbumHit = {
    key: String(a.collectionId),
    collectionId: a.collectionId,
    title: a.collectionName,
    artist: a.artistName,
    year: a.releaseDate?.slice(0, 4) ?? '',
    genre: (a.primaryGenreName ?? '').toUpperCase(),
    label: parseLabel(a.copyright),
    count: a.trackCount ?? 0,
    thumbUrl: a.artworkUrl100 ?? '',
    coverUrl: artworkAt(a.artworkUrl100, 2000),
    resolve: () => resolveAlbum(hit, country),
  }
  return hit
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`iTunes a répondu ${res.status}`)
  // L'API renvoie du text/javascript : res.json() échouerait sur certains navigateurs.
  return JSON.parse(await res.text()) as T
}

/** Une frappe annulée n'est pas une erreur : on ne l'avale pas dans les .catch(). */
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

function rethrowIfAborted(e: unknown): never | [] {
  if (isAbort(e)) throw e
  return []
}

/** Minuscules, sans accents ni ponctuation — pour comparer requête et titres. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Part des mots de la requête présents dans « artiste + titre ». */
function score(term: string, hit: AlbumHit): number {
  const words = normalize(term).split(' ').filter(Boolean)
  if (!words.length) return 0
  const haystack = normalize(`${hit.artist} ${hit.title}`)
  return words.filter((w) => haystack.includes(w)).length / words.length
}

const isSingle = (hit: AlbumHit) => /\bsingle\b|\bep\b/i.test(hit.title)

async function albumsByArtist(
  artistId: number,
  country: string,
  signal?: AbortSignal,
): Promise<AlbumHit[]> {
  const url = `${API}/lookup?id=${artistId}&entity=album&limit=200&country=${country}`
  const data = await getJson<{ results: RawAlbum[] }>(url, signal)
  return data.results.filter((r) => r.wrapperType === 'collection').map((r) => toHit(r, country))
}

/**
 * L'index de `/search?entity=album` est incomplet : beaucoup d'albums existants
 * n'en ressortent pas ("Bitume Caviar", "Labrador bleu"...), alors que
 * `/lookup?id=<artistId>&entity=album` les liste tous.
 * On combine donc la recherche album directe et la discographie des artistes trouvés.
 */
export async function searchAlbums(
  term: string,
  country = 'FR',
  signal?: AbortSignal,
): Promise<AlbumHit[]> {
  if (!term.trim()) return []
  const q = encodeURIComponent(term)

  const [byAlbum, artists] = await Promise.all([
    getJson<{ results: RawAlbum[] }>(
      `${API}/search?term=${q}&entity=album&limit=12&country=${country}`,
      signal,
    )
      .then((d) => d.results.filter((r) => r.collectionId).map((r) => toHit(r, country)))
      .catch(rethrowIfAborted) as Promise<AlbumHit[]>,
    getJson<{ results: RawArtist[] }>(
      `${API}/search?term=${q}&entity=musicArtist&limit=3&country=${country}`,
      signal,
    )
      .then((d) => d.results.filter((a) => a.artistId))
      .catch(rethrowIfAborted) as Promise<RawArtist[]>,
  ])

  const discographies = await Promise.all(
    artists.map(
      (a) =>
        albumsByArtist(a.artistId, country, signal).catch(rethrowIfAborted) as Promise<AlbumHit[]>,
    ),
  )

  // Un même album existe sous plusieurs collectionId (éditions régionales) :
  // on dédoublonne sur artiste + titre + nombre de titres, pas sur l'id.
  const unique = new Map<string, AlbumHit>()
  for (const hit of [...byAlbum, ...discographies.flat()]) {
    const key = `${normalize(hit.artist)}|${normalize(hit.title)}|${hit.count}`
    if (!unique.has(key)) unique.set(key, hit)
  }

  return [...unique.values()]
    .map((hit) => ({ hit, s: score(term, hit) }))
    .filter(({ s }) => s > 0)
    .sort(
      (a, b) =>
        b.s - a.s ||
        Number(isSingle(a.hit)) - Number(isSingle(b.hit)) ||
        b.hit.count - a.hit.count,
    )
    .slice(0, 20)
    .map(({ hit }) => hit)
}

async function fetchTracks(collectionId: number, country: string): Promise<Track[]> {
  const url = `${API}/lookup?id=${collectionId}&entity=song&limit=200&country=${country}`
  const data = await getJson<{ results: RawTrack[] }>(url)
  return data.results
    .filter((r) => r.wrapperType === 'track' && r.kind === 'song' && r.trackName)
    .sort(
      (a, b) =>
        (a.discNumber ?? 1) - (b.discNumber ?? 1) ||
        (a.trackNumber ?? 0) - (b.trackNumber ?? 0),
    )
    .map((r) => ({ name: r.trackName as string, duration: msToDuration(r.trackTimeMillis) }))
}

/** La recherche ne rend pas les titres : ils demandent un `lookup` sur l'album choisi. */
async function resolveAlbum(hit: AlbumHit, country: string): Promise<ImportedAlbum> {
  return {
    title: hit.title,
    artist: hit.artist,
    genre: hit.genre,
    year: hit.year,
    label: hit.label,
    tracks: await fetchTracks(hit.collectionId, country),
    coverUrls: [hit.coverUrl],
  }
}
