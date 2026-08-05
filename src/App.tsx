import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { AlbumCard } from './types'
import { emptyCard } from './types'
import { newId } from './lib/id'
import { loadCards, saveCards } from './lib/storage'
import { useDebounced } from './lib/useDebounced'
import { useIsCompact } from './lib/useMediaQuery'
import { accentVars } from './lib/accent'
import { AlbumCardView } from './components/AlbumCardView'
import { CardEditor, type TabId } from './components/CardEditor'
import { PrintSheet } from './components/PrintSheet'

/**
 * Largeur d'aperçu : la plus petite contrainte gagne — hauteur de fenêtre restante,
 * moitié de la colonne d'aperçu, ou 340 px (la taille de référence du design).
 * Tout est en calc() sans pourcentage, car --w sert aussi à dériver les tailles de police.
 * 760px = les deux colonnes de gauche (220 + 400) plus les gouttières de l'aperçu.
 */
const PREVIEW_W =
  'max(140px, min(340px, calc((100vh - 190px) * 63 / 88), calc((100vw - 760px) / 2)))'

/**
 * En compact, une face occupe l'écran entier : on prend toute la largeur moins les
 * gouttières, bornée par la hauteur libre entre l'en-tête, l'étiquette et la barre du bas.
 */
const COMPACT_PREVIEW_W =
  'max(140px, min(360px, calc(100vw - 64px), calc((100dvh - 240px) * 63 / 88)))'

/** Les trois écrans du mode compact, dans l'ordre de la barre du bas. */
const VIEWS = [
  { id: 'list', label: 'Cartes', icon: '▤' },
  { id: 'edit', label: 'Édition', icon: '✎' },
  { id: 'preview', label: 'Aperçu', icon: '◈' },
] as const

type ViewId = (typeof VIEWS)[number]['id']

export default function App() {
  const [cards, setCards] = useState<AlbumCard[]>([])
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [duplex, setDuplex] = useState(true)
  const [tab, setTab] = useState<TabId>('album')
  const [view, setView] = useState<ViewId>('edit')

  const compact = useIsCompact()

  useEffect(() => {
    void loadCards().then((stored) => {
      const initial = stored.length ? stored : [emptyCard(newId())]
      setCards(initial)
      setCurrentId(initial[0].id)
      setSelected(new Set(initial.map((c) => c.id)))
      setLoaded(true)
    })
  }, [])

  /**
   * Persistance : après le premier chargement seulement, sinon on écraserait la base
   * au démarrage. Débounce car un `set` clone toutes les cartes, pochettes en data URL
   * comprises — plusieurs Mo qu'on ne réécrit pas à chaque frappe ni à chaque pixel de cadrage.
   */
  const settled = useDebounced(cards)
  useEffect(() => {
    if (loaded) void saveCards(settled)
  }, [settled, loaded])

  // Une fermeture d'onglet dans la fenêtre de débounce perdrait le dernier changement.
  const latest = useRef(cards)
  latest.current = cards
  useEffect(() => {
    if (!loaded) return
    const flush = () => void saveCards(latest.current)
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [loaded])

  const current = useMemo(() => cards.find((c) => c.id === currentId) ?? null, [cards, currentId])

  /**
   * Les aperçus sont le rendu le plus lourd de l'app (flou, fusion de calques,
   * ombre portée sur une pochette pleine résolution). En les différant, la frappe
   * et le cadrage restent fluides et les cartes se remettent à jour à la pause.
   */
  const preview = useDeferredValue(current)

  // Tout le chrome de l'app est teinté par la palette de la carte en cours d'édition.
  const theme = useMemo(() => accentVars(current?.colors ?? emptyCard('').colors), [current?.colors])

  const addCard = () => {
    const card = emptyCard(newId())
    setCards((cs) => [...cs, card])
    setSelected((s) => new Set(s).add(card.id))
    setCurrentId(card.id)
    // Une carte neuve est vide : on repart de la saisie de l'album, pas du gabarit.
    setTab('album')
    // En compact, la liste laisse la place à l'éditeur : la carte neuve est à remplir.
    setView('edit')
  }

  const updateCard = (next: AlbumCard) =>
    setCards((cs) => cs.map((c) => (c.id === next.id ? next : c)))

  const deleteCard = (id: string) =>
    setCards((cs) => {
      const next = cs.filter((c) => c.id !== id)
      const fallback = next.length ? next : [emptyCard(newId())]
      setCurrentId(fallback[0].id)
      return fallback
    })

  const toggleSelected = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // En compact, choisir une carte enchaîne sur son édition — c'est le geste attendu.
  const pickCard = (id: string) => {
    setCurrentId(id)
    if (compact) setView('edit')
  }

  const toPrint = cards.filter((c) => selected.has(c.id))

  if (!loaded) return null

  if (printing) {
    return (
      <div className="flex h-[100dvh] flex-col" style={theme}>
        <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-2.5 sm:px-4">
          <button onClick={() => setPrinting(false)} className="btn">
            ← Retour
          </button>
          <button onClick={() => window.print()} className="btn btn--primary order-1 ml-auto">
            Imprimer / PDF
          </button>
          <label className="order-2 flex w-full cursor-pointer items-center gap-2 text-xs text-[var(--text-2)] sm:order-none sm:w-auto">
            <input
              type="checkbox"
              className="check"
              checked={duplex}
              onChange={(e) => setDuplex(e.target.checked)}
            />
            Recto/verso — retournement bord long
          </label>
          <span className="mono order-3 text-[var(--text-3)] sm:order-none">
            {toPrint.length} CARTE{toPrint.length > 1 ? 'S' : ''} · 9 PAR PLANCHE A4
          </span>
        </header>
        <div className="min-h-0 flex-1 overflow-auto bg-[#18181b]">
          <PrintSheet cards={toPrint} duplex={duplex} />
        </div>
      </div>
    )
  }

  const header = (
    <header className="flex shrink-0 items-center gap-3 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-2.5 sm:gap-4 sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Mark />
        <div className="min-w-0 leading-none">
          <h1 className="truncate text-[13px] font-extrabold tracking-tight">Music TCG Maker</h1>
          <span className="mono text-[var(--text-3)]">63 × 88 MM · RFID</span>
        </div>
      </div>

      <button
        onClick={() => setPrinting(true)}
        disabled={toPrint.length === 0}
        className="btn btn--primary ml-auto shrink-0"
      >
        <span className="hidden sm:inline">Planche d'impression</span>
        <span className="sm:hidden">Planche</span>
        <span className="mono rounded bg-black/20 px-1.5 py-0.5 font-bold">{toPrint.length}</span>
      </button>
    </header>
  )

  const cardList = (
    <>
      <div className="flex shrink-0 items-center justify-between px-3 py-2.5">
        <span className="eyebrow">Cartes · {cards.length}</span>
        <button onClick={addCard} className="icon-btn" title="Nouvelle carte" aria-label="Nouvelle carte">
          +
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {cards.map((c) => (
          <div
            key={c.id}
            className="card-row"
            data-active={c.id === currentId}
            style={{ '--row-accent': c.colors[1] } as React.CSSProperties}
          >
            <input
              type="checkbox"
              className="check"
              checked={selected.has(c.id)}
              onChange={() => toggleSelected(c.id)}
              title="Inclure dans la planche"
            />
            <button
              onClick={() => pickCard(c.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <Thumb card={c} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  {c.title || <span className="text-[var(--text-3)] italic">Sans titre</span>}
                </span>
                {c.artist && (
                  <span className="block truncate text-[11px] text-[var(--text-3)]">{c.artist}</span>
                )}
              </span>
            </button>
          </div>
        ))}
      </div>
      <button onClick={addCard} className="btn m-2 shrink-0 justify-center">
        + Nouvelle carte
      </button>
    </>
  )

  if (compact) {
    return (
      <div className="flex h-[100dvh] flex-col overflow-hidden" style={theme}>
        {header}

        <div className="min-h-0 flex-1 overflow-hidden">
          {view === 'list' && (
            <aside className="mx-auto flex h-full min-h-0 w-full max-w-2xl flex-col">{cardList}</aside>
          )}

          {view === 'edit' && current && (
            <main className="mx-auto h-full min-h-0 w-full max-w-2xl">
              <CardEditor
                card={current}
                onChange={updateCard}
                onDelete={() => deleteCard(current.id)}
                tab={tab}
                onTab={setTab}
              />
            </main>
          )}

          {view === 'preview' && (
            <section className="relative h-full overflow-hidden">
              <div className="stage-glow" />
              {preview && (
                /* Une face par écran : on passe du recto au verso en glissant. */
                <div className="relative flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
                  {(['front', 'back'] as const).map((face) => (
                    <div
                      key={face}
                      className="flex w-full shrink-0 snap-center flex-col items-center justify-center gap-3 px-8"
                    >
                      <span className="eyebrow">{face === 'front' ? 'Recto' : 'Verso'}</span>
                      <AlbumCardView card={preview} face={face} width={COMPACT_PREVIEW_W} />
                      <span className="mono text-[var(--text-3)]">
                        {face === 'front' ? 'GLISSER → VERSO' : 'GLISSER ← RECTO'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <nav className="grid shrink-0 grid-cols-3 border-t border-[var(--line)] bg-[var(--surface-1)] pb-[env(safe-area-inset-bottom)]">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-current={view === v.id}
              onClick={() => setView(v.id)}
              className="nav-item"
            >
              <span aria-hidden className="text-base leading-none">
                {v.icon}
              </span>
              {v.label}
            </button>
          ))}
        </nav>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={theme}>
      {header}

      <div className="grid min-h-0 flex-1 grid-cols-[220px_400px_1fr]">
        <aside className="flex min-h-0 flex-col border-r border-[var(--line)] bg-[var(--surface-1)]">
          {cardList}
        </aside>

        <main className="min-h-0 border-r border-[var(--line)] bg-[var(--surface-1)]">
          {current && (
            <CardEditor
              card={current}
              onChange={updateCard}
              onDelete={() => deleteCard(current.id)}
              tab={tab}
              onTab={setTab}
            />
          )}
        </main>

        <section className="relative flex min-h-0 items-center justify-center gap-10 overflow-hidden p-6">
          <div className="stage-glow" />
          {preview && (
            <>
              <Preview label="Recto">
                <AlbumCardView card={preview} face="front" width={PREVIEW_W} interactive />
              </Preview>
              <Preview label="Verso">
                <AlbumCardView card={preview} face="back" width={PREVIEW_W} interactive />
              </Preview>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

/** Losange coupé comme les angles de la carte — le logo est la forme du produit. */
function Mark() {
  return (
    <span
      aria-hidden
      className="h-7 w-7 shrink-0"
      style={{
        background: 'linear-gradient(135deg, var(--glow-1), var(--glow-3) 50%, var(--glow-2))',
        clipPath: 'polygon(28% 0, 100% 0, 100% 72%, 72% 100%, 0 100%, 0 28%)',
      }}
    />
  )
}

/** Miniature de la pochette dans la liste, ou un dégradé de la palette si aucune image. */
function Thumb({ card }: { card: AlbumCard }) {
  return (
    <span
      className="h-7 w-7 shrink-0 rounded ring-1 ring-white/10"
      style={
        card.coverUrl
          ? { backgroundImage: `url("${card.coverUrl}")`, backgroundSize: 'cover' }
          : {
              background: `linear-gradient(135deg, ${card.colors[0]}, ${card.colors[1]})`,
            }
      }
    />
  )
}

function Preview({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col items-center gap-3">
      <span className="eyebrow">{label}</span>
      {children}
    </div>
  )
}
