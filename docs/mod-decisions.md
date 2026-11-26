# Mod decisions

Decisions confirmed on November 25, 2026.

- Remove Linear integration, including its API, CLI, settings, task source, and bundled skills. Retain legacy issue links and source provenance in saved workspaces and automations for history compatibility.
- Simplify onboarding by removing the Explore Orca media tour and demonstration animations. Keep initial setup, the Getting Started checklist, and functional CLI setup guidance.
- Offer Claude Code, OpenCode, Codex, Pi, Antigravity, Cursor, and DSH as agent families. Keep historical session identities readable. Claude Teams remains an internal Claude capability.
- Keep native computer control, browser extensions, browser passwords, external Cookie import, Google services, document viewers and editors, statistics, history search, scheduling, SSH, desktop pairing, and WSL.
- Defer automatic-update changes until product development is further along. Review upstream release URLs, update feeds, channel identity, and signing before publishing this fork.
- Bilingual conversation translation and outbound network monitoring with blocking remain planned product work.
- On November 26, remove Warp theme YAML import and automatic theme discovery. Retain already-imported custom themes, external-editor launch adaptations, and floating workspaces.
- Keep English and Simplified Chinese interface catalogs. Map saved Traditional Chinese preferences and Chinese system locales to Simplified Chinese. Retired language preferences return to system detection with an English fallback.
- Package one native browser driver in Resources, with its matching skills and data. Exclude duplicate npm driver payloads from app.asar.
- Prepare SSH/WSL resource downloads for first use with pinned hashes, atomic caching, and offline cache reuse. Keep bundled remote resources until this fork publishes and verifies matching download assets.
- Remove Ghostty and Kitty configuration/theme import. Retain previously imported custom themes, the Ghostty terminal runtime, and external-editor launch support.
- Remove subsequent feature tours and new-feature teaching popups. Keep initial setup, Getting Started progress, functional help, and configuration/compatibility notices.
- Defer custom notification-sound changes.
- On November 26, simplify repository icons by removing automatic file, homepage, and GitHub-avatar discovery and background avatar rewriting. New projects use name initials. Keep built-in icon choices, explicit user customization, and saved icon compatibility.
- Keep AI-generated conversation titles, branch names, commit messages, and pull request text.

- On November 26, make rich link previews explicit. Hovering or focusing links does not fetch cards. Keep the preview setting, existing URL safety checks, and ordinary link navigation.
- Keep automatic port scanning at its current default.
- Remove the independent agent dashboard window and its renderer/build entry. Keep the main-window agent board, keyboard access, and terminal previews.
- Remove sparse-checkout presets and new sparse-workspace creation from UI, IPC, and RPC. Preserve legacy profile data and the low-level restore path for existing archived sparse workspaces. Reject obsolete sparse creation requests before creating a full checkout.
- Keep terminal inline images and font ligatures for coding output compatibility.
- Save a monochrome orca-fin and terminal-chevron application-icon concept in `docs/branding/app-icon-concept-v1.png`. Product naming and activation of the final application icon remain pending.

Further feature removals require a separate user decision.

The November 26 macOS arm64 planning estimate is 630–680 MB installed and 245–285 MB compressed. The current package-matcher inventory is approximately 632.9 MB, including a stale 57.8 MB single-target remote template. The range accounts for a fresh eight-target template with shared ripgrep, omitted duplicate browser drivers, native helpers, and packaging overhead. A qualified release application and DMG have not been packaged or measured.

The conditional first-use-download inventory is approximately 575.1 MB before descriptor and final packaging overhead. That delivery mode requires published, signed, hash-verified resources for all eight standard targets and publisher-owned HTTPS hosting. It is not enabled for current releases. Electron and the terminal helper's dedicated Node runtime remain substantial package components.
