// Removing MCP servers from the host: the tools file entry goes, and the agent CLI's own
// sign-in for it is signed out unless another workspace on the same account still uses it.
import { access } from 'node:fs/promises'
import type { McpServerDefinition } from '../../shared/mcp-servers/mcp-server-definition'
import { claudeUnmirrorArgs } from './mcp-server-claude'
import { changeMcpServerServers, readMcpServerServers } from './mcp-server-file'
import {
  hasMcpServersCli,
  runMcpServersCli,
  type McpServersCli,
  type McpServersHome
} from './mcp-server-host'

/** Both CLIs keep one sign-in per account by name and URL, so another workspace's same tool uses it too. */
async function signInShared(
  cli: McpServersCli,
  server: McpServerDefinition | undefined
): Promise<boolean> {
  if (!server || !('url' in server)) {
    return false
  }
  const others = await Promise.all(cli.otherFolders.map((folder) => readMcpServerServers(folder)))
  return others.some((servers) =>
    servers.some(
      (other) => other.name === server.name && 'url' in other && other.url === server.url
    )
  )
}

async function signOut(
  home: McpServersHome,
  name: string,
  server: McpServerDefinition | undefined
) {
  // Relayed (saved values or Orca's own sign-in): the CLI never signed in; removal revokes Orca's.
  // Another agent has no CLI Orca signed it in through.
  if ((server && 'url' in server && server.credential) || !hasMcpServersCli(home)) {
    return
  }
  const cli = home
  const keepSignIn = await signInShared(cli, server)
  if (cli.agent === 'claude') {
    if (
      await access(cli.signInFolder).then(
        () => true,
        () => false
      )
    ) {
      // Signing out while Claude still knows the server drops its stored token.
      if (!keepSignIn) {
        await runMcpServersCli(cli, ['mcp', 'logout', name], cli.signInFolder).catch(() => null)
      }
      await runMcpServersCli(cli, claudeUnmirrorArgs(name), cli.signInFolder).catch(() => null)
    }
  } else if (server && 'url' in server && !keepSignIn) {
    // Codex keeps a sign-in by name and URL, so a later tool of the same name would reuse it.
    const config = `mcp_servers.${name}.url=${JSON.stringify(server.url)}`
    await runMcpServersCli(cli, ['mcp', 'logout', name, '-c', config]).catch(() => null)
  }
}

export async function removeMcpServer(cli: McpServersHome, name: string): Promise<void> {
  const servers = await readMcpServerServers(cli.folder)
  await signOut(
    cli,
    name,
    servers.find((server) => server.name === name)
  )
  await changeMcpServerServers(cli.folder, (current) =>
    current.filter((server) => server.name !== name)
  )
}
