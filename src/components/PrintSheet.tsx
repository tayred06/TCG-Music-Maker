import type { CSSProperties } from 'react'
import type { AlbumCard } from '../types'
import { AlbumCardView } from './AlbumCardView'
import './print.css'

const PER_PAGE = 9
const COLS = 3

type Props = {
  cards: AlbumCard[]
  /** true = une page recto puis une page verso par planche (retournement bord long). */
  duplex: boolean
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/**
 * Retourne la planche horizontalement : au recto/verso bord long, la colonne 1
 * du recto se retrouve en face de la colonne 3 du verso.
 */
function mirror(page: (AlbumCard | null)[]): (AlbumCard | null)[] {
  const rows = chunk(page, COLS)
  return rows.flatMap((row) => {
    const padded = [...row, ...Array<AlbumCard | null>(COLS - row.length).fill(null)]
    return padded.reverse()
  })
}

export function PrintSheet({ cards, duplex }: Props) {
  const pages = chunk<AlbumCard | null>(cards, PER_PAGE)

  return (
    <div className="sheet-preview print-root">
      {pages.map((page, i) => (
        <div key={i}>
          <Sheet cells={page} face="front" />
          {duplex && <Sheet cells={mirror(page)} face="back" />}
        </div>
      ))}
    </div>
  )
}

function Sheet({ cells, face }: { cells: (AlbumCard | null)[]; face: 'front' | 'back' }) {
  return (
    <div className="sheet">
      {cells.map((card, i) => (
        <div className="sheet__cell" key={i}>
          {card && (
            <>
              <div
                className={`sheet__bleed sheet__bleed--${face}`}
                style={
                  {
                    '--c1': card.colors[0],
                    '--c2': card.colors[1],
                    '--c3': card.colors[2],
                  } as CSSProperties
                }
              >
                <AlbumCardView card={card} face={face} width="63mm" />
              </div>
              <span className="sheet__mark sheet__mark--tl" />
              <span className="sheet__mark sheet__mark--tr" />
              <span className="sheet__mark sheet__mark--bl" />
              <span className="sheet__mark sheet__mark--br" />
            </>
          )}
        </div>
      ))}
    </div>
  )
}
