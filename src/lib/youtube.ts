import type { Track } from '../types'
import type { ImportedAlbum, MediaHit } from './media'
import { secondsToDuration } from './media'

const API = 'https://www.googleapis.com/youtube/v3'
const OEMBED = 'https://www.youtube.com/oembed'
const KEY_STORAGE = 'music-tcg-youtube-key'

/**
 * La clé API est celle de l'utilisateur, stockée en clair côté navigateur :
 * elle n'ouvre que le quota de lecture YouTube, à restreindre par référent
 * dans la console Google.
 */
export const getApiKey = (): string => localStorage.getItem(KEY_STORAGE) ?? ''

export function setApiKey(key: string): void {
  const k = key.trim()
  if (k) localStorage.setItem(KEY_STORAGE, k)
  else localStorage.removeItem(KEY_STORAGE)
}

// ---------------------------------------------------------------- URL

export type YouTubeRef = { kind: 'video' | 'playlist'; id: string }

const HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i
const PATH_IDS = ['shorts', 'live', 'embed', 'v']
const isVideoId = (s: string) => /^[\w-]{11}$/.test(s)

/**
 * Reconnaît les formes de lien YouTube : `watch?v=`, `youtu.be/`, `/live/`,
 * `/shorts/`, `/embed/`, `playlist?list=`. Une vidéo ouverte depuis une playlist
 * (`watch?v=…&list=…`) est traitée comme la vidéo — c'est ce qui est à l'écran.
 */
export function parseYouTubeUrl(input: string): YouTubeRef | null {
  const s = input.trim()
  if (!s || /\s/.test(s)) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  if (!HOSTS.test(u.hostname)) return null

  const seg = u.pathname.split('/').filter(Boolean)
  const fromPath = u.hostname.endsWith('youtu.be')
    ? seg[0]
    : PATH_IDS.includes(seg[0])
      ? seg[1]
      : undefined
  const v = u.searchParams.get('v')
  const list = u.searchParams.get('list')

  if (fromPath && isVideoId(fromPath)) return { kind: 'video', id: fromPath }
  if (v && isVideoId(v)) return { kind: 'video', id: v }
  if (list) return { kind: 'playlist', id: list }
  return null
}

// ---------------------------------------------------------------- API brute

type Thumbs = Record<string, { url?: string } | undefined>

type RawSnippet = {
  title: string
  description?: string
  channelTitle?: string
  publishedAt?: string
  tags?: string[]
  thumbnails?: Thumbs
  resourceId?: { videoId?: string }
}

type RawSearchItem = {
  id?: { kind?: string; videoId?: string; playlistId?: string }
  snippet?: RawSnippet
}

type RawVideo = {
  id?: string
  snippet?: RawSnippet
  contentDetails?: { duration?: string }
}

type RawPlaylist = {
  snippet?: RawSnippet
  contentDetails?: { itemCount?: number }
}

type RawPlaylistItem = {
  snippet?: RawSnippet
  contentDetails?: { videoId?: string }
}

type Page<T> = { items?: T[]; nextPageToken?: string }

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const message = (data as { error?: { message?: string } } | null)?.error?.message
    throw new Error(message ?? `YouTube a répondu ${res.status}`)
  }
  return data as T
}

function requireKey(key: string): string {
  if (!key.trim()) throw new Error('Clé API YouTube manquante')
  return key.trim()
}

// ---------------------------------------------------------------- Pochettes

/**
 * Les vignettes ne sont pas toutes générées : une vidéo récente ou un live en cours
 * n'a pas de `maxresdefault`. On liste du plus défini au plus sûr, `fetchCover` tranche.
 */
function apiThumbs(thumbs?: Thumbs): string[] {
  return ['maxres', 'standard', 'high', 'medium', 'default']
    .map((k) => thumbs?.[k]?.url)
    .filter((u): u is string => Boolean(u))
}

function thumbCandidates(videoId: string, thumbs?: Thumbs): string[] {
  const guessed = ['maxresdefault', 'sddefault', 'hq720', 'hqdefault'].map(
    (n) => `https://i.ytimg.com/vi/${videoId}/${n}.jpg`,
  )
  return [...new Set([...apiThumbs(thumbs), ...guessed])]
}

// ---------------------------------------------------------------- Métadonnées

/** "PT1H12M30S" → 4350. Un live en cours renvoie "P0D" → 0. */
function isoSeconds(iso: string | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso ?? '')
  if (!m) return 0
  const [, d, h, min, s] = m
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0)
}

const GENRE_HINTS: [RegExp, string][] = [
  [/\b(dj[ -]?set|boiler room|essential mix)\b/i, 'DJ SET'],
  [/\b(live|en concert|concert|full show|festival|tour)\b/i, 'LIVE'],
  [/\b(session|sessions|acoustic|unplugged|tiny desk)\b/i, 'SESSION'],
  [/\b(mix|mixtape|radio|playlist|beats)\b/i, 'MIX'],
]

/** Le genre n'est pas exposé par l'API : on le déduit du titre et des tags. */
function guessGenre(text: string): string {
  return GENRE_HINTS.find(([re]) => re.test(text))?.[1] ?? ''
}

/**
 * « Daft Punk - Alive 2007 » → artiste + titre, la chaîne devenant le label.
 * Sinon la chaîne est l'artiste, ce qui est le cas des chaînes-labels (Lofi Girl).
 */
function splitTitle(raw: string, channel: string) {
  const clean = raw.trim()
  const m = /^(.{2,40}?)\s+[-–—]\s+(.{2,})$/.exec(clean)
  if (m) return { artist: m[1].trim(), title: m[2].trim(), label: channel }
  return { artist: channel, title: clean, label: '' }
}

// ---------------------------------------------------------------- Chapitres

const LEADING = /^\s*(?:\d{1,2}\s*[.)]\s*)?[[(]?\s*(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\s*[\])]?\s*[-–—:.|]?\s*(.{2,})$/
const TRAILING = /^\s*(?:\d{1,2}\s*[.)]\s*)?(.{2,}?)\s*[-–—:.|[(]*\s*(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\s*[\])]?\s*$/

const cleanName = (s: string) => s.replace(/^[\s\-–—:.|]+|[\s\-–—:.|]+$/g, '').trim()

function chapterAt(line: string): { at: number; name: string } | null {
  const lead = LEADING.exec(line)
  if (lead) {
    const [, h, m, s, name] = lead
    return { at: Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s), name: cleanName(name) }
  }
  const tail = TRAILING.exec(line)
  if (tail) {
    const [, name, h, m, s] = tail
    return { at: Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s), name: cleanName(name) }
  }
  return null
}

/**
 * Les descriptions de concerts et de sets listent les morceaux avec leur horodatage
 * (« 00:00 Intro », « 3:12 - Around the World », « Encore 1:02:30 »). La durée de chaque
 * titre se déduit de l'écart avec le suivant, la dernière de la durée totale.
 *
 * On exige des horodatages strictement croissants et au moins deux entrées : sans ça,
 * n'importe quelle date ou mention de durée dans la description passerait pour un titre.
 */
export function parseChapters(description: string, totalSeconds: number): Track[] {
  const found: { at: number; name: string }[] = []
  for (const line of description.split('\n')) {
    const chapter = chapterAt(line.trim())
    if (!chapter || !chapter.name) continue
    if (found.length && chapter.at <= found[found.length - 1].at) continue
    if (totalSeconds > 0 && chapter.at >= totalSeconds) continue
    found.push(chapter)
  }
  if (found.length < 2) return []
  return found.map((c, i) => ({
    name: c.name,
    duration: secondsToDuration((found[i + 1]?.at ?? totalSeconds) - c.at),
  }))
}

// ---------------------------------------------------------------- Résolution

async function oembed(ref: YouTubeRef, signal?: AbortSignal) {
  const target =
    ref.kind === 'video'
      ? `https://www.youtube.com/watch?v=${ref.id}`
      : `https://www.youtube.com/playlist?list=${ref.id}`
  const res = await fetch(`${OEMBED}?url=${encodeURIComponent(target)}&format=json`, { signal })
  if (!res.ok) throw new Error('Lien YouTube introuvable ou vidéo privée')
  return (await res.json()) as { title: string; author_name?: string; thumbnail_url?: string }
}

/** Sans clé API : oEmbed donne le titre, la chaîne et une vignette — ni année ni tracklist. */
async function fromOEmbed(ref: YouTubeRef): Promise<ImportedAlbum> {
  const d = await oembed(ref)
  const { title, artist, label } = splitTitle(d.title, d.author_name ?? '')
  return {
    title,
    artist,
    label,
    genre: guessGenre(d.title),
    year: '',
    tracks: [],
    coverUrls: [
      ...(ref.kind === 'video' ? thumbCandidates(ref.id) : []),
      ...(d.thumbnail_url ? [d.thumbnail_url] : []),
    ],
  }
}

async function resolveVideo(id: string, key: string): Promise<ImportedAlbum> {
  if (!key) return fromOEmbed({ kind: 'video', id })
  const { items } = await getJson<Page<RawVideo>>(
    `${API}/videos?part=snippet,contentDetails&id=${id}&key=${requireKey(key)}`,
  )
  const v = items?.[0]
  if (!v?.snippet) throw new Error('Vidéo introuvable')

  const total = isoSeconds(v.contentDetails?.duration)
  const { title, artist, label } = splitTitle(v.snippet.title, v.snippet.channelTitle ?? '')
  const chapters = parseChapters(v.snippet.description ?? '', total)

  return {
    title,
    artist,
    label,
    genre: guessGenre(`${v.snippet.title} ${(v.snippet.tags ?? []).join(' ')}`),
    year: v.snippet.publishedAt?.slice(0, 4) ?? '',
    // Sans chapitres, la vidéo elle-même fait office de piste unique :
    // la durée totale du verso reste juste.
    tracks: chapters.length ? chapters : [{ name: title, duration: secondsToDuration(total) }],
    coverUrls: thumbCandidates(id, v.snippet.thumbnails),
  }
}

/** L'API plafonne à 50 éléments par page — on remonte 4 pages, soit 200 titres. */
async function playlistVideoIds(playlistId: string, key: string): Promise<RawPlaylistItem[]> {
  const items: RawPlaylistItem[] = []
  let token: string | undefined
  for (let page = 0; page < 4; page++) {
    const url =
      `${API}/playlistItems?part=snippet,contentDetails&maxResults=50` +
      `&playlistId=${playlistId}&key=${key}${token ? `&pageToken=${token}` : ''}`
    const data = await getJson<Page<RawPlaylistItem>>(url)
    items.push(...(data.items ?? []))
    token = data.nextPageToken
    if (!token) break
  }
  return items
}

/** Les durées ne sont pas dans `playlistItems` : un aller-retour `videos` par lot de 50. */
async function durationsOf(ids: string[], key: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50).join(',')
    const data = await getJson<Page<RawVideo>>(
      `${API}/videos?part=contentDetails&id=${chunk}&key=${key}`,
    )
    for (const v of data.items ?? []) {
      if (v.id) out.set(v.id, secondsToDuration(isoSeconds(v.contentDetails?.duration)))
    }
  }
  return out
}

async function resolvePlaylist(id: string, key: string): Promise<ImportedAlbum> {
  if (!key) return fromOEmbed({ kind: 'playlist', id })
  const k = requireKey(key)

  const [meta, items] = await Promise.all([
    getJson<Page<RawPlaylist>>(`${API}/playlists?part=snippet,contentDetails&id=${id}&key=${k}`),
    playlistVideoIds(id, k),
  ])
  const pl = meta.items?.[0]?.snippet
  if (!pl) throw new Error('Playlist introuvable ou privée')

  // Les vidéos supprimées restent dans la playlist sous le titre « Deleted video ».
  const live = items.filter(
    (it) => it.contentDetails?.videoId && !/^(deleted|private) video$/i.test(it.snippet?.title ?? ''),
  )
  const durations = await durationsOf(
    live.map((it) => it.contentDetails?.videoId as string),
    k,
  )

  const tracks: Track[] = live.map((it) => {
    const videoId = it.contentDetails?.videoId as string
    const raw = it.snippet?.title ?? ''
    // Dans une playlist d'un seul artiste, « Artiste - Titre » se répète : on garde le titre.
    return { name: splitTitle(raw, '').title, duration: durations.get(videoId) ?? '' }
  })

  const firstId = live[0]?.contentDetails?.videoId
  const { title, artist, label } = splitTitle(pl.title, pl.channelTitle ?? '')

  return {
    title,
    artist,
    label,
    genre: guessGenre(pl.title),
    year: pl.publishedAt?.slice(0, 4) ?? '',
    tracks,
    // La vignette de playlist est celle de sa première vidéo, mais en meilleure
    // définition côté `i.ytimg` que ce que renvoie l'API.
    coverUrls: firstId ? thumbCandidates(firstId, pl.thumbnails) : apiThumbs(pl.thumbnails),
  }
}

const resolveRef = (ref: YouTubeRef, key: string) =>
  ref.kind === 'video' ? resolveVideo(ref.id, key) : resolvePlaylist(ref.id, key)

// ---------------------------------------------------------------- Recherche

const BADGE = { video: 'VIDÉO', playlist: 'PLAYLIST' } as const

function toHit(item: RawSearchItem, key: string): MediaHit | null {
  const kind = item.id?.videoId ? 'video' : item.id?.playlistId ? 'playlist' : null
  const id = item.id?.videoId ?? item.id?.playlistId
  const snippet = item.snippet
  if (!kind || !id || !snippet) return null
  const ref: YouTubeRef = { kind, id }
  return {
    key: `${kind}:${id}`,
    title: snippet.title,
    artist: snippet.channelTitle ?? '',
    year: snippet.publishedAt?.slice(0, 4) ?? '',
    count: 0,
    thumbUrl: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? '',
    badge: BADGE[kind],
    resolve: () => resolveRef(ref, key),
  }
}

/** Un lien collé : l'aperçu passe par oEmbed, gratuit en quota et sans clé. */
async function lookupUrl(ref: YouTubeRef, key: string, signal?: AbortSignal): Promise<MediaHit[]> {
  const d = await oembed(ref, signal)
  return [
    {
      key: `${ref.kind}:${ref.id}`,
      title: d.title,
      artist: d.author_name ?? '',
      year: '',
      count: 0,
      thumbUrl: d.thumbnail_url ?? '',
      badge: BADGE[ref.kind],
      resolve: () => resolveRef(ref, key),
    },
  ]
}

/**
 * Deux entrées possibles : un lien YouTube, qui marche sans clé API, ou des mots-clés,
 * qui passent par `search` et consomment 100 unités de quota par requête — d'où la clé
 * fournie par l'utilisateur plutôt qu'une clé embarquée dans le build.
 */
export async function searchYouTube(
  term: string,
  key: string,
  signal?: AbortSignal,
): Promise<MediaHit[]> {
  const ref = parseYouTubeUrl(term)
  if (ref) return lookupUrl(ref, key, signal)
  if (!term.trim()) return []

  const url =
    `${API}/search?part=snippet&type=video,playlist&maxResults=20` +
    `&q=${encodeURIComponent(term)}&key=${requireKey(key)}`
  const data = await getJson<Page<RawSearchItem>>(url, signal)
  return (data.items ?? []).map((i) => toHit(i, key)).filter((h): h is MediaHit => h !== null)
}
