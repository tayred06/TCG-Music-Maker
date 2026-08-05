import { useSyncExternalStore } from 'react'

/**
 * Abonnement à une media query. `useSyncExternalStore` évite le flash de la
 * première frame : la valeur est lue au rendu, pas dans un effet.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/**
 * En dessous de 1024 px, les trois colonnes (liste 220 + éditeur 400 + deux
 * aperçus) ne tiennent plus : l'app bascule sur une vue à la fois.
 */
export function useIsCompact(): boolean {
  return !useMediaQuery('(min-width: 1024px)')
}
