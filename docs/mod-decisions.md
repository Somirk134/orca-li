# Mod decisions

Decisions confirmed on November 25, 2026.

- Remove Linear integration, including its API, CLI, settings, task source, and bundled skills. Retain legacy issue links and source provenance in saved workspaces and automations for history compatibility.
- Simplify onboarding by removing the Explore Orca media tour and demonstration animations. Keep initial setup, the Getting Started checklist, and functional CLI setup guidance.
- Offer Claude Code, OpenCode, Codex, Pi, Antigravity, Cursor, and DSH as agent families. Keep historical session identities readable. Claude Teams remains an internal Claude capability.
- Keep native computer control, browser extensions, browser passwords, external Cookie import, Google services, document viewers and editors, statistics, history search, scheduling, SSH, desktop pairing, and WSL.
- Defer automatic-update changes until product development is further along. Review upstream release URLs, update feeds, channel identity, and signing before publishing this fork.
- Bilingual conversation translation and outbound network monitoring with blocking remain planned product work.
- On November 26, remove Warp theme YAML import and automatic theme discovery. Retain already-imported custom themes, external-editor launch adaptations, and floating workspaces.

Further feature removals require a separate user decision.

The current macOS arm64 planning estimate is 700–780 MB installed and 270–330 MB compressed. This estimate uses current package matchers and build artifacts. A clean release application and DMG have not been packaged or measured.
