export type CodexAppServerInvocation = {
  command: string
  args: string[]
  cwd?: string
  /** Pairs the CLI with its Node runtime to avoid NODE_MODULE_VERSION mismatches; null only for guest launchers. */
  cliPath: string | null
  /** Overlay applied on top of the inherited environment (e.g. CODEX_HOME). */
  env?: Record<string, string>
  /** Keys stripped after the overlay, e.g. CODEX_HOME when targeting the real ~/.codex. */
  envToDelete?: readonly string[]
  timeoutMs: number | null
  signal?: AbortSignal
  experimentalApi?: boolean
  /** Kill unsupervised plugin trees before stdin EOF; root exit leaves children behind and blocks tree killing. */
  treeKillOnFinish?: boolean
  allowHost?: boolean
}

export type CodexAppServerRpc = {
  signal?: AbortSignal
  /** Per-call deadline within the session deadline; absent/null uses only the session deadline. */
  request: (
    method: string,
    params?: Record<string, unknown>,
    options?: { timeoutMs?: number | null }
  ) => Promise<unknown>
  notify: (method: string, params?: Record<string, unknown>) => void
}
