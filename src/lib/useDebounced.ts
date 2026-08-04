import { useEffect, useState } from 'react'

/** Renvoie `value` seulement après `delay` ms sans changement. */
export function useDebounced<T>(value: T, delay = 450): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])

  return debounced
}
