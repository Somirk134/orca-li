// What a bot's Codex chat adds to a structured launch.

export type CodexSessionLaunchOptions = {
  /** Given to a new thread only: a resumed one keeps those it started with. */
  developerInstructions?: string
  /** Read-only sessions' config: MCP servers, plugins and web search off. */
  threadConfig?: Record<string, unknown>
  /** The bot's linked-skills folder, an extra root Codex rereads as Orca updates it;
   *  developerInstructions says how to use its skills. */
  linkedSkillsRoot?: string
  /** Codex turned the roots down, so the bot's turns list the skills, with paths, instead. */
  linkedSkillsRefused?: () => void
}
