import type {
  McpServerProblem,
  McpServerDefinition
} from '../../shared/mcp-servers/mcp-server-definition'

export function redactMcpServerText(text: string, servers: readonly McpServerDefinition[]): string {
  const secrets = servers
    .flatMap((server) => Object.values(('url' in server ? server.headers : server.env) ?? {}))
    .filter(Boolean)
  return secrets
    .sort((a, b) => b.length - a.length)
    .reduce((value, secret) => value.split(secret).join('[redacted]'), text)
}

export function redactMcpServerProblems(
  problems: Map<string, McpServerProblem>,
  servers: readonly McpServerDefinition[]
): Record<string, McpServerProblem> {
  return Object.fromEntries(
    [...problems].map(([name, problem]) => [
      name,
      problem.detail
        ? { ...problem, detail: redactMcpServerText(problem.detail, servers) }
        : problem
    ])
  )
}
