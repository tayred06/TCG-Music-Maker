import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/**
 * Sans filet, une erreur de rendu vide la page : sur un téléphone, où la console
 * n'est pas à portée, on n'a qu'un écran noir. On affiche le message à la place.
 */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto max-w-md space-y-3 p-6">
        <h1 className="text-sm font-extrabold">L'application n'a pas pu démarrer</h1>
        <p className="mono break-words text-[var(--text-2)]">{this.state.error.message}</p>
        <button className="btn" onClick={() => location.reload()}>
          Recharger
        </button>
      </div>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </StrictMode>,
)
