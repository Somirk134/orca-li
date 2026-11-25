import { parsePtyStartupIngressIntent } from '../../../../shared/terminal/pty/ingress/pty-startup-ingress-intent'
import { normalizeColorQueryReplyColors } from '../../../../shared/terminal/pty/ingress/pty-owner-color-query-colors'
import { recognizeAgentLaunchCommand } from '../../../../shared/agent-launch/startup/agent-command-line-intent'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import type { SleepingAgentLaunchConfig } from '../../../../shared/agent-session/lifecycle/agent-session-resume'

function isAgentLaunch(args: {
  launchAgent?: unknown

  command?: string
  launchConfig?: SleepingAgentLaunchConfig
}): boolean {
  if (isTuiAgent(args.launchAgent)) {
    return true
  }
  const command = args.launchConfig?.agentCommand?.trim() || args.command?.trim() || ''
  return recognizeAgentLaunchCommand(command) !== null
}

// jcode queries before TUI input is ready; suppress cooked replies for jcode launches.
export function agentSkipsStartupOscColorQueryReplies(args: {
  launchAgent?: unknown

  command?: string
  launchConfig?: SleepingAgentLaunchConfig
}): boolean {
  if (args.launchAgent === 'jcode') {
    return true
  }
  const command = args.launchConfig?.agentCommand?.trim() || args.command?.trim() || ''
  return command.length > 0 && recognizeAgentLaunchCommand(command)?.agent === 'jcode'
}

export function getStartupTerminalIngressIntent(args: {
  launchAgent?: unknown

  command?: string
  launchConfig?: SleepingAgentLaunchConfig
  terminalColorQueryReplies?: unknown
  launcherColorQueryReplies?: unknown
  launcherViewAttributes?: unknown
  terminalKittyKeyboardProtocol?: boolean
}) {
  const skipColors = agentSkipsStartupOscColorQueryReplies(args)
  // Seed every PTY: agents launched later from plain shells can also query before viewer colors arrive.
  const colors = skipColors
    ? {}
    : (normalizeColorQueryReplyColors(args.terminalColorQueryReplies) ?? {})
  const launcherColors = skipColors
    ? null
    : normalizeColorQueryReplyColors(args.launcherColorQueryReplies)
  return parsePtyStartupIngressIntent({
    kittyKeyboardProtocol: args.terminalKittyKeyboardProtocol === true && isAgentLaunch(args),
    colors,
    ...(launcherColors ? { launcherColors, launcherAttributes: args.launcherViewAttributes } : {}),
    deadlineMs: 5_000
  })
}
