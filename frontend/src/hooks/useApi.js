import { useCallback, useEffect, useState } from 'react'

// Runs an API call and tracks its progress. Pass a stable function (defined outside the
// component, or wrapped in useCallback). The previous data stays available while a new
// request is running, so lists do not flash empty.
export function useApi(apiCall) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState({ data: null, error: null, call: null, version: 0 })
  const reload = useCallback(() => setVersion((current) => current + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    const settle = (data, error) => {
      if (!controller.signal.aborted) {
        setResult((previous) => ({ data: data ?? previous.data, error, call: apiCall, version }))
      }
    }

    apiCall({ signal: controller.signal }).then(
      (data) => settle(data, null),
      (error) => settle(null, error),
    )

    return () => controller.abort()
  }, [apiCall, version])

  const loading = result.call !== apiCall || result.version !== version
  return { data: result.data, error: loading ? null : result.error, loading, reload }
}
