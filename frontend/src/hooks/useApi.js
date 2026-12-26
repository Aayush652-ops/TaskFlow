import { useEffect, useState } from 'react'

// Runs an API call when the component appears and tracks its progress.
// Pass a stable function (defined outside the component, or wrapped in useCallback).
export function useApi(apiCall) {
  const [state, setState] = useState({ data: null, error: null, loading: true })

  useEffect(() => {
    const controller = new AbortController()

    apiCall({ signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data, error: null, loading: false })
      },
      (error) => {
        if (!controller.signal.aborted) setState({ data: null, error, loading: false })
      },
    )

    return () => controller.abort()
  }, [apiCall])

  return state
}
