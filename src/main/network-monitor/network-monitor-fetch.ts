import { evaluateNetworkRequest, getActiveNetworkMonitor } from './network-monitor-active'

const REDIRECTS = new Set([301, 302, 303, 307, 308])
const BODY_HEADERS = [
  'content-encoding',
  'content-language',
  'content-location',
  'content-type',
  'content-length'
]
const ORIGIN_HEADERS = ['authorization', 'proxy-authorization', 'cookie', 'cookie2', 'host']

function replayableBody(body: BodyInit): boolean {
  return (
    typeof body === 'string' ||
    body instanceof URLSearchParams ||
    body instanceof Blob ||
    body instanceof FormData ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  )
}

function markRedirected(response: Response): Response {
  const clone = response.clone.bind(response)
  Object.defineProperties(response, {
    redirected: { value: true },
    clone: { value: () => markRedirected(clone()) }
  })
  return response
}

/** Native redirects must return to the policy gate before another destination is contacted. */
export async function fetchWithNetworkMonitor(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  if (!getActiveNetworkMonitor()) {
    return globalThis.fetch(url, init)
  }
  let destination = new URL(url)
  let request = { ...init, headers: new Headers(init.headers) }
  const redirectMode = init.redirect ?? 'follow'
  for (let hop = 0; ; hop += 1) {
    const evaluation = evaluateNetworkRequest(destination.href, 'app-http')
    if (evaluation && evaluation.decision !== 'allowed') {
      throw new TypeError('The network request was blocked by the network monitor.')
    }
    const response = await globalThis.fetch(destination.href, { ...request, redirect: 'manual' })
    const location = REDIRECTS.has(response.status) ? response.headers.get('location') : null
    if (location === null || redirectMode === 'manual') {
      return hop > 0 ? markRedirected(response) : response
    }
    await response.body?.cancel().catch(() => undefined)
    if (redirectMode === 'error') {
      throw new TypeError('The network request encountered a redirect.')
    }
    if (hop >= 20) {
      throw new TypeError('The network request exceeded the redirect limit.')
    }
    const next = new URL(location, destination)
    if (!['http:', 'https:'].includes(next.protocol) || next.username || next.password) {
      throw new TypeError('The network redirect destination is invalid.')
    }
    const method = (request.method ?? 'GET').toUpperCase()
    if (response.status !== 303 && request.body != null && !replayableBody(request.body)) {
      throw new TypeError('The network request body cannot be replayed after a redirect.')
    }
    if (
      ((response.status === 301 || response.status === 302) && method === 'POST') ||
      (response.status === 303 && method !== 'GET' && method !== 'HEAD')
    ) {
      request = { ...request, method: 'GET', body: undefined }
      for (const header of BODY_HEADERS) {
        request.headers.delete(header)
      }
    }
    if (next.origin !== destination.origin) {
      for (const header of ORIGIN_HEADERS) {
        request.headers.delete(header)
      }
    }
    destination = next
  }
}
