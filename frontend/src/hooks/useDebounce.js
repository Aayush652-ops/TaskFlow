import { useEffect, useState } from 'react'

// Follows value only after it has stopped changing, so typing does not send a request
// for every key (the API limits how many it accepts). Clearing to "" applies at once,
// so "Clear filters" sends one request rather than one with the old text and another.
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)

  if (value === '' && debounced !== '') setDebounced('')

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return value === '' ? value : debounced
}
