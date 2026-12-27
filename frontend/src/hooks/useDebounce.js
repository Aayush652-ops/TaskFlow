import { useEffect, useState } from 'react'

// Follows value only after it has stopped changing, so typing does not send a request
// for every key (the API limits how many it accepts)
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}
