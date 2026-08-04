import { useEffect, useMemo, useState } from 'react'
import type { AlbumCard } from './types'
import { emptyCard } from './types'
import { loadCards, saveCards } from './lib/storage'
import { AlbumCardView } from './components/AlbumCardView'
import { CardEditor } from './components/CardEditor'
import { PrintSheet } from './components/PrintSheet'

/**
 * Largeur d'aperçu : la plus petite contrainte gagne — hauteur de fenêtre restante,
 * moitié de la colonne d'aperçu, ou 340 px (la taille de référence du design).
 * Tout est en calc() sans pourcentage, car --w sert aussi à dériver les tailles de police.
 */
const PREVIEW_W =
  'max(140px, min(340px, calc((100vh - 150px) * 63 / 88), calc((100vw - 700px) / 2)))'

export default function App() {
  const [cards, setCards] = useState<AlbumCard[]>([])
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [duplex, setDuplex] = useState(true)

  useEffect(() => {
    void loadCards().then((stored) => {
      const initial = stored.length ? stored : [emptyCard(crypto.randomUUID())]
      setCards(initial)
      setCurrentId(initial[0].id)
      setSelected(new Set(initial.map((c) => c.id)))
      setLoaded(true)
    })
  }, [])

  // Persistance : après le premier chargement seulement, sinon on écraserait la base au démarrage.
  useEffect(() => {
    if (loaded) void saveCards(cards)
  }, [cards, loaded])

  const current = useMemo(() => cards.find((c) => c.id === currentId) ?? null, [cards, currentId])

  const addCard = () => {
    const card = emptyCard(crypto.randomUUID())
    setCards((cs) => [...cs, card])
    setSelected((s) => new Set(s).add(card.id))
    setCurrentId(card.id)
  }

  const updateCard = (next: AlbumCard) =>
    setCards((cs) => cs.map((c) => (c.id === next.id ? next : c)))

  const deleteCard = (id: string) =>
    setCards((cs) => {
      const next = cs.filter((c) => c.id !== id)
      const fallback = next.length ? next : [emptyCard(crypto.randomUUID())]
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

  const toPrint = cards.filter((c) => selected.has(c.id))

  if (!loaded) return null

  if (printing) {
    return (
      <div className="flex h-screen flex-col bg-neutral-950">
        <div className="flex shrink-0 items-center gap-3 border-b border-neutral-800 p-3">
          <button
            onClick={() => setPrinting(false)}
            className="rounded border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:border-neutral-500"
          >
            ← Retour
          </button>
          <label className="flex items-center gap-2 text-xs text-neutral-300">
            <input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} />
            Recto/verso (retournement bord long)
          </label>
          <button
            onClick={() => window.print()}
            className="ml-auto rounded bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white"
          >
            Imprimer / PDF
          </button>
          <span className="text-xs text-neutral-500">
            {toPrint.length} carte{toPrint.length > 1 ? 's' : ''} · 9 par planche A4
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <PrintSheet cards={toPrint} duplex={duplex} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      <header className="flex shrink-0 items-center gap-3 border-b border-neutral-800 px-4 py-2.5">
        <h1 className="text-sm font-extrabold tracking-tight">Music TCG Maker</h1>
        <button
          onClick={addCard}
          className="rounded border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:border-neutral-500 hover:text-white"
        >
          + Nouvelle carte
        </button>
        <button
          onClick={() => setPrinting(true)}
          disabled={toPrint.length === 0}
          className="ml-auto rounded bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white disabled:opacity-40"
        >
          Planche d'impression ({toPrint.length})
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[200px_380px_1fr]">
        <aside className="min-h-0 space-y-0.5 overflow-y-auto border-r border-neutral-800 p-2">
          {cards.map((c) => (
            <div
              key={c.id}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm ${
                c.id === currentId ? 'bg-neutral-800' : 'hover:bg-neutral-900'
              }`}
            >
              <input
                type="checkbox"
                checked={selected.has(c.id)}
                onChange={() => toggleSelected(c.id)}
                title="Inclure dans la planche"
              />
              <button
                onClick={() => setCurrentId(c.id)}
                className="min-w-0 flex-1 truncate text-left"
              >
                {c.title || <span className="text-neutral-500">Sans titre</span>}
              </button>
            </div>
          ))}
        </aside>

        <main className="min-h-0 border-r border-neutral-800">
          {current && (
            <CardEditor
              card={current}
              onChange={updateCard}
              onDelete={() => deleteCard(current.id)}
            />
          )}
        </main>

        <section className="flex min-h-0 items-center justify-center gap-8 p-4">
          {current && (
            <>
              <Preview label="RECTO">
                <AlbumCardView card={current} face="front" width={PREVIEW_W} interactive />
              </Preview>
              <Preview label="VERSO">
                <AlbumCardView card={current} face="back" width={PREVIEW_W} interactive />
              </Preview>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Preview({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="font-mono text-[10px] tracking-[0.16em] text-neutral-500">{label}</span>
      {children}
    </div>
  )
}
