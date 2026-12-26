// The one place that talks to the backend. Other services build on request().
const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
const TIMEOUT_MS = 10000

let authToken = null

// Call after login (or with null on logout). Kept in memory only, so a reload forgets it.
export function setAuthToken(token) {
  authToken = token
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status // 0 when no response arrived
  }
}

// Sends a request and returns the parsed JSON, or throws an ApiError
export async function request(path, { method = 'GET', body, params, signal } = {}) {
  // Leave out empty filters: the API rejects values such as status=""
  const query = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, value]) => value !== undefined && value !== ''),
  ).toString()
  const timeout = AbortSignal.timeout(TIMEOUT_MS)

  let response
  try {
    response = await fetch(`${BASE_URL}${path}${query ? `?${query}` : ''}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(authToken && { Authorization: `Bearer ${authToken}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw error // the caller cancelled; not a failure
    throw new ApiError('Cannot reach the server', 0)
  }

  // A proxy or host error page may not be JSON
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.success) {
    throw new ApiError(data?.message ?? 'Something went wrong', response.status)
  }
  return data
}
