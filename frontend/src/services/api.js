// The one place that talks to the backend. Other services build on request().
const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
const TIMEOUT_MS = 10000

let authToken = null
let onUnauthorized = () => {}

// Whether the last request got an answer from a working backend (null before the first)
let reachable = null
const listeners = new Set()

function setReachable(value) {
  reachable = value
  listeners.forEach((listener) => listener())
}

export const getReachable = () => reachable

export function subscribeReachable(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Call after login (or with null on logout)
export function setAuthToken(token) {
  authToken = token
}

// Called when the server no longer accepts the token, for example after it expires
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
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
  const sentToken = authToken

  let response
  try {
    response = await fetch(`${BASE_URL}${path}${query ? `?${query}` : ''}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(sentToken && { Authorization: `Bearer ${sentToken}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw error // the caller cancelled; not a failure
    setReachable(false)
    throw new ApiError('Cannot reach the server', 0)
  }

  // A 401 for the current token ends the session. Login failures are also 401, and a
  // late reply to an old token must not sign out a newer session.
  if (response.status === 401 && sentToken && sentToken === authToken && !path.startsWith('/auth/')) {
    onUnauthorized()
  }

  // A proxy or host error page may not be JSON
  const data = await response.json().catch(() => null)
  // 503 is the health check reporting that the database is down
  setReachable(response.status !== 503 && (data !== null || response.status < 500))
  if (!response.ok || !data?.success) {
    // The API always answers in JSON. A 5xx without it comes from a proxy or host that
    // could not get an answer from the backend (Vite's dev proxy does this).
    const fallback = response.status >= 500 ? 'Cannot reach the server' : 'Something went wrong'
    throw new ApiError(data?.message ?? fallback, response.status)
  }
  return data
}
