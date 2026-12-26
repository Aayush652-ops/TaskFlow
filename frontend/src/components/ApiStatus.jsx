import { useApi } from '../hooks/useApi.js'
import { checkHealth } from '../services/healthService.js'

// Shows whether the backend answered when the app loaded
export default function ApiStatus() {
  const { loading, error } = useApi(checkHealth)
  const [state, label] = loading
    ? ['checking', 'Checking server…']
    : error
      ? ['offline', 'Server unavailable']
      : ['online', 'Server connected']

  return (
    <p className={`api-status api-status-${state}`} role="status">
      {label}
    </p>
  )
}
