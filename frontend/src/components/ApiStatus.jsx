import { useEffect, useSyncExternalStore } from 'react'
import { getReachable, subscribeReachable } from '../services/api.js'
import { checkHealth } from '../services/healthService.js'

// Checks the backend when the app loads, then follows the outcome of later requests
export default function ApiStatus() {
  const reachable = useSyncExternalStore(subscribeReachable, getReachable)

  useEffect(() => {
    checkHealth().catch(() => {}) // the failure is already recorded by the API service
  }, [])

  const [state, label] =
    reachable === null
      ? ['checking', 'Checking server…']
      : reachable
        ? ['online', 'Server connected']
        : ['offline', 'Server unavailable']

  return (
    <p className={`api-status api-status-${state}`} role="status">
      {label}
    </p>
  )
}
