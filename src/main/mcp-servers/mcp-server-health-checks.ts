// The checks that start a workspace's servers to see what needs signing in: one per workspace, agent and scope
// at a time, shared by whoever asks meanwhile, and stopped when the window that asked lets go.

import type { McpServerProblem } from '../../shared/mcp-servers/mcp-server-definition'

type Problems = Record<string, McpServerProblem>
type Check = { ownerId: string; controller: AbortController; result: Promise<Problems> }

const checks = new Map<string, Check>()

/** Runs `run`, or joins the same check already under way. */
export function sharedMcpServerHealthCheck(
  ownerId: string,
  key: string,
  run: (signal: AbortSignal) => Promise<Problems>
): Promise<Problems> {
  const id = `${ownerId}\0${key}`
  const running = checks.get(id)
  if (running) {
    return running.result
  }
  const controller = new AbortController()
  const result = run(controller.signal).finally(() => {
    if (checks.get(id)?.controller === controller) {
      checks.delete(id)
    }
  })
  checks.set(id, { ownerId, controller, result })
  return result
}

/** Stops the workspace's checks under way; their servers and CLI session close with them. */
export function cancelMcpServerHealthChecks(ownerId: string): void {
  for (const [id, check] of checks) {
    if (check.ownerId === ownerId) {
      check.controller.abort()
      checks.delete(id)
    }
  }
}
