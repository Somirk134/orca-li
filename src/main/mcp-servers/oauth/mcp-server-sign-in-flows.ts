// Connect for a tool Orca signs in to: Orca's own page on 127.0.0.1 waits for the browser, one
// attempt per workspace and tool at a time, and says "Signed in" only once the tokens are stored.
import { resolve } from 'node:path'
import type {
  McpServerSignInFailure,
  McpServerSignInProblem,
  McpServerSignInProgress
} from '../../../shared/mcp-servers/mcp-server-sign-in'
import { commitMcpServerOAuth, readMcpServerOAuth } from '../mcp-server-credentials'
import { onMcpServerCredentialEnded } from '../mcp-server-credential-ended'
import { serveLoopbackCallback } from '../../orca-profiles/cloud-auth/loopback-callback'
import {
  orcaCallbackOutcome,
  orcaCallbackReceivedPage
} from '../../orca-profiles/cloud-auth/profile-cloud-callback-page'
import {
  ATTEMPT_TTL_MS,
  McpServerSignInError,
  inTransaction,
  keyOf,
  type McpServerOAuthKey
} from './mcp-server-oauth'
import { beginMcpServerSignIn, type McpServerSignInAttempt } from './mcp-server-oauth-sign-in'

export const MCP_SERVER_CALLBACK_PATH = '/callback'

export type McpServerSignInFlow = {
  controller: AbortController
  progress: McpServerSignInProgress
  /** The code exchange is running: the commit it makes ends the old sign-in, not this attempt. */
  completing: boolean
}

// The latest Connect per workspace and tool, kept after it ends so a row can show how it went.
const flows = new Map<string, McpServerSignInFlow>()
const flowKey = (key: McpServerOAuthKey): string => keyOf({ ...key, folder: resolve(key.folder) })

let openBrowser: ((url: string) => Promise<void>) | null = null

/** Installed by the desktop app; a host without it (a server) signs in nowhere. */
export function setMcpServerSignInBrowser(open: ((url: string) => Promise<void>) | null): void {
  openBrowser = open
}

// A removed tool, a deleted workspace or a sign-out ends its Connect; a finished one is forgotten.
onMcpServerCredentialEnded((ended) => {
  const id = flowKey(ended)
  const flow = flows.get(id)
  if (flow && !flow.completing) {
    flow.controller.abort(new McpServerSignInError('no-tool'))
    flows.delete(id)
  }
})

/** The tool's one open sign-in, from this computer or any device: the newest start ends the last. */
export function claimMcpServerSignIn(key: McpServerOAuthKey): McpServerSignInFlow {
  const id = flowKey(key)
  flows.get(id)?.controller.abort(new McpServerSignInError('superseded'))
  const flow: McpServerSignInFlow = {
    controller: new AbortController(),
    progress: { state: 'idle' },
    completing: false
  }
  flows.set(id, flow)
  return flow
}

const FLOW_ERRORS = {
  timeout: 'expired',
  cancelled: 'cancelled',
  unavailable: 'unavailable',
  failed: 'refused'
} satisfies Record<string, McpServerSignInFailure>

export const failureOf = (error: unknown): McpServerSignInFailure => {
  if (error instanceof McpServerSignInError) {
    return error.code
  }
  const message = error instanceof Error ? error.message : ''
  return Object.values(FLOW_ERRORS).find((code) => code === message) ?? 'unavailable'
}

const FAILED_LINES: Partial<Record<McpServerSignInFailure, string>> = {
  denied: 'Access wasn’t allowed. You can close this tab.',
  expired: 'This sign-in expired. Start again in Orca.'
}

/**
 * Spends `attempt` on a returned query, marking `flow` as exchanging meanwhile (its commit ends the
 * old sign-in, not this attempt). Resolves with why it failed, or null once the tokens are stored.
 */
export async function completeFlowSignIn(
  flow: McpServerSignInFlow,
  attempt: McpServerSignInAttempt,
  query: URLSearchParams
): Promise<McpServerSignInFailure | null> {
  flow.completing = true
  try {
    await attempt.completeFromCallback(query)
    flow.progress = { state: 'done' }
    return null
  } catch (error) {
    const { signal } = flow.controller
    const code = signal.aborted ? endedBy(signal) : failureOf(error)
    flow.progress = { state: 'failed', code }
    return code
  } finally {
    flow.completing = false
  }
}

/** The page's second part, after the exchange: "Signed in" only once the tokens are stored. */
function outcomePage(failure: McpServerSignInFailure | null): string {
  return failure
    ? orcaCallbackOutcome({
        ok: false,
        heading: 'Couldn’t sign in',
        line: FAILED_LINES[failure] ?? 'Return to Orca and try again.'
      })
    : orcaCallbackOutcome({
        ok: true,
        heading: 'Signed in',
        line: 'You can close this tab and return to Orca.'
      })
}

/**
 * Keeps why the tool's sign-in couldn't start, or clears it, while `flow` is still the tool's latest
 * Connect and the sign-in is still the one it began on: a cancelled, replaced or signed-out attempt
 * leaves the status alone. Only the status field changes, so a refresh under way keeps its tokens.
 */
function keepProblem(
  key: McpServerOAuthKey,
  flow: McpServerSignInFlow,
  started: { url: string; grant: number },
  problem: McpServerSignInProblem | undefined
): Promise<void> {
  return inTransaction(key, () => {
    if (!flow.controller.signal.aborted && flows.get(flowKey(key)) === flow) {
      commitMcpServerOAuth(
        key.folder,
        key.credentialId,
        (current) => {
          if (
            !current ||
            current.url !== started.url ||
            current.grant !== started.grant ||
            current.record.problem === problem
          ) {
            return undefined
          }
          const { problem: _old, ...record } = current.record
          return { ...current, record: problem ? { ...record, problem } : record }
        },
        { statusOnly: true }
      )
    }
  })
}

export const mcpServerRedirectUri = (port: number): string =>
  `http://127.0.0.1:${port}${MCP_SERVER_CALLBACK_PATH}`

/**
 * Begins `flow`'s attempt for `redirectUri`, keeping why it couldn't start on the tool's status, or
 * clearing that once it does. Throws `McpServerSignInError`; an ended flow throws why it ended.
 */
export async function beginFlowSignIn(
  key: McpServerOAuthKey,
  flow: McpServerSignInFlow,
  begun: { url: string; grant: number },
  redirectUri: string
): Promise<McpServerSignInAttempt> {
  const { signal } = flow.controller
  const attempt = await beginMcpServerSignIn(key, { redirectUri, signal }).catch(
    async (error: unknown) => {
      const code = signal.aborted ? endedBy(signal) : failureOf(error)
      if (code === 'unsupported' || code === 'unavailable') {
        await keepProblem(key, flow, begun, code === 'unsupported' ? 'unsupported' : 'unreachable')
      }
      throw new McpServerSignInError(code)
    }
  )
  await keepProblem(key, flow, begun, undefined)
  if (signal.aborted) {
    attempt.cancel()
    throw new McpServerSignInError(endedBy(signal))
  }
  flow.progress = {
    state: 'waiting',
    attemptId: attempt.id,
    authorizationOrigin: new URL(attempt.authorizationUrl).origin,
    expiresAt: attempt.expiresAt
  }
  return attempt
}

/** Why a flow's signal ended it: replaced, its tool gone, expired, or (no reason) cancelled. */
export const endedBy = (signal: AbortSignal): McpServerSignInFailure =>
  signal.reason instanceof McpServerSignInError ? signal.reason.code : 'cancelled'

/**
 * Serves `flow`'s return on this host's 127.0.0.1 and begins its attempt for that address; answers
 * once the page is ready to open. The listener holds its page until `finish` settles, closes at the
 * deadline or when the flow ends, and never reserves its port as Orca's, so a page Orca's browser
 * routes to this host from another device reaches it. Throws `McpServerSignInError`.
 */
export async function serveFlowSignIn(
  key: McpServerOAuthKey,
  flow: McpServerSignInFlow,
  entry: { url: string; grant: number },
  finish: (
    attempt: McpServerSignInAttempt,
    query: URLSearchParams
  ) => Promise<McpServerSignInFailure | null>
): Promise<McpServerSignInAttempt> {
  let attempt: McpServerSignInAttempt | null = null
  const { signal } = flow.controller
  signal.addEventListener('abort', () => attempt?.cancel(), { once: true })
  const opened = Promise.withResolvers<McpServerSignInAttempt>()
  const returned = serveLoopbackCallback<URLSearchParams>({
    path: MCP_SERVER_CALLBACK_PATH,
    timeoutMs: ATTEMPT_TTL_MS,
    errors: FLOW_ERRORS,
    signal,
    // Only this attempt's `state` is its return; any other hit ends nothing.
    read: (url) =>
      attempt?.owns(url.searchParams)
        ? { kind: 'accept', value: url.searchParams }
        : { kind: 'stray', message: 'Nothing to finish here. Return to Orca.' },
    successPage: {
      received: orcaCallbackReceivedPage(),
      finish: async (query) => outcomePage(await finish(attempt!, query))
    },
    onListening: async (port) => {
      attempt = await beginFlowSignIn(key, flow, entry, mcpServerRedirectUri(port))
      opened.resolve(attempt)
    }
  })
  returned.catch((error: unknown) => {
    if (flow.progress.state !== 'done' && flow.progress.state !== 'failed') {
      flow.progress = { state: 'failed', code: failureOf(error) }
    }
  })
  const ready = await Promise.race([opened.promise, returned.then(() => null)]).catch(
    (error: unknown) => {
      throw new McpServerSignInError(failureOf(error))
    }
  )
  if (!ready) {
    throw new McpServerSignInError('refused')
  }
  return ready
}

/**
 * Starts a sign-in to the tool in the desktop browser; any earlier Connect for it ends. Answers
 * once the browser is open. Throws `McpServerSignInError`.
 */
export async function connectMcpServerSignIn(
  key: McpServerOAuthKey
): Promise<{ attemptId: string; authorizationOrigin: string }> {
  const open = openBrowser
  if (!open) {
    throw new McpServerSignInError('desktop-only')
  }
  const entry = readMcpServerOAuth(key.folder, key.credentialId)
  if (!entry) {
    throw new McpServerSignInError('no-tool')
  }
  const flow = claimMcpServerSignIn(key)
  const attempt = await serveFlowSignIn(key, flow, entry, (begun, query) =>
    completeFlowSignIn(flow, begun, query)
  )
  try {
    await open(attempt.authorizationUrl)
  } catch (error) {
    flow.controller.abort()
    throw new McpServerSignInError(failureOf(error))
  }
  return { attemptId: attempt.id, authorizationOrigin: new URL(attempt.authorizationUrl).origin }
}

/** How the tool's latest Connect stands; idle when none ran since Orca started. */
export function mcpServerSignInProgress(key: McpServerOAuthKey): McpServerSignInProgress {
  return flows.get(flowKey(key))?.progress ?? { state: 'idle' }
}

/** Ends the tool's Connect if it still waits on the browser. */
export function cancelMcpServerSignIn(key: McpServerOAuthKey, attemptId?: string): void {
  const flow = flows.get(flowKey(key))
  if (
    flow &&
    !flow.completing &&
    (attemptId === undefined ||
      (flow.progress.state === 'waiting' && flow.progress.attemptId === attemptId))
  ) {
    flow.controller.abort()
  }
}
