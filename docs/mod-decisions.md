# Mod decisions

Decisions confirmed on November 25, 2026.

- Remove Linear integration, including its API, CLI, settings, task source, and bundled skills. Retain legacy issue links and source provenance in saved workspaces and automations for history compatibility.
- Simplify onboarding by removing the Explore Orca media tour and demonstration animations. Keep initial setup, the Getting Started checklist, and functional CLI setup guidance.
- Offer Claude Code, OpenCode, Codex, Pi, Antigravity, Cursor, and DSH as agent families. Keep historical session identities readable. Claude Teams remains an internal Claude capability.
- Keep native computer control, browser extensions, browser passwords, external Cookie import, Google services, document viewers and editors, statistics, history search, scheduling, SSH, desktop pairing, and WSL.
- Defer automatic-update changes until product development is further along. Review upstream release URLs, update feeds, channel identity, and signing before publishing this fork.
- Develop outbound network monitoring with domain blocking in stages, with coverage stated in its settings.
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
- On November 26, implement the first bilingual-chat version with an explicitly configured compatible chat-completions endpoint, model, and optional API key. Translation stays off by default. Users request a translation, review it, and explicitly send it. Settings and reading translations support English and Simplified Chinese.
- Protect Markdown code, links, paths, and recognized identifiers with placeholders. Reject incomplete or altered placeholders. Keep translation requests bounded, deduplicated, cached in memory, and subject to a timeout. Configuration changes cancel pending requests and clear the cache.
- Keep original and submitted wording on structured-session messages, including saved history, provider echoes, and unchanged queued messages. Providers receive the submitted message blocks. Edited queued messages lose stale translation provenance. Older remote hosts must advertise translation metadata support before a reviewed translation is sent.
- Restore the original wording after a refused or failed reviewed send while preserving attachments and later draft input. Original/submitted metadata is saved with the session journal on the host storing that conversation.
- Keep reviewed translation available for PTY-backed chats. Persistent original/translation association for PTY history remains future work. The first version excludes first-launch prompts, slash commands, queued-message edits, and goal input from the reviewed-translation control.
- Store translation configuration per profile. Seal optional API keys with protected system storage and refuse plaintext fallback. Changing endpoint origins requires key re-entry or removal. Headless hosts without protected secret storage can use keyless translation endpoints. Authenticated translation on those hosts remains unsupported.
- Save the bilingual switch and reading language for each client. Desktop translation uses the local profile service. Browser translation uses its paired host service, with configuration requests pinned to the captured host and pairing revision. Switching hosts clears service form drafts. Service configuration follows the host's existing account-administration permission policy.
- Finish feature development and verification before further packaging work, as requested on November 26.
- Add profile-owned network monitoring, disabled by default, with exact-domain or domain-and-subdomain blocking. Canonicalize internationalized names and IP addresses, reject URL/port/path rules, and cap configuration at 200 rules. Persist configuration privately and atomically with revision conflict protection.
- Enforce new requests through the active headless host's app HTTP client, the desktop default/updater and app-client partition sessions, and the embedded browser's existing request gate. Validate each headless HTTP redirect before sending it, preserve replayable request bodies, and strip credentials when a redirect crosses origins. Preserve browser extension decisions and proxy readiness checks.
- Hold covered requests while the active profile's policy loads. A damaged policy blocks covered requests until explicitly repaired or reset. A new profile starts with monitoring disabled. Standalone CLI clients without an active host profile have no monitor policy.
- Keep at most 1,000 destination activity records in memory, with manual refresh of the newest 200 and explicit clear. Record domain, port, protocol, request source, time and policy decision. Exclude URL paths, queries, headers and bodies. These records represent policy decisions on request attempts.
- Pin network-monitor settings to the selected local or paired host and pairing revision. Clear form state when the host changes, reject stale configuration writes, and require confirmation before resetting an unreadable configuration.
- Give newly launched agents and persistent terminals an authenticated, loopback HTTP/CONNECT/WebSocket proxy owned by their execution daemon. Include model, command, and CLI-version probes. Keep the proxy alive when the desktop disconnects. Preserve supported upstream HTTP(S)/SOCKS proxies, credentials and explicit bypass rules. Retire route credentials after normal process cleanup. Record the launch source, session identity and proxy byte counts in memory. Synchronizing a new blocking rule waits for matching proxy streams to close before reporting success.
- State process-proxy coverage in settings. Reopen terminals created before this feature. Only clients honoring proxy environment variables pass through it. Native sockets, clients ignoring those variables, and legacy Windows-launched WSL shells can bypass it. SSH/WSL hosts need their own updated daemon. App request gates continue to cover new app/browser requests, while existing app/browser connections retain their original lifecycle. This feature provides no system-wide firewall or HTTPS payload inspection.
- Cap daemon proxy routes at 1,024 per profile and 64 profiles. An application crash or lost release request can leave an orphan route and keep the daemon alive until shutdown. Automatic owner-liveness reclamation remains follow-up work.

Further feature removals require a separate user decision.

The November 26 local macOS arm64 baseline at source `dd154d1445367e1a4099cc17816291fe38922134` measures 549,561,918 logical application bytes (549.56 MB, 524.10 MiB) and 213,888,728 ZIP bytes (213.89 MB, 203.98 MiB). This ad-hoc signed test package omits the bundled SSH/WSL remote template. It predates the bilingual implementation. A complete eight-target release and notarized distribution remain unmeasured. The earlier 630–680 MB installed estimate was a planning range for a different packaging scope.

Electron accounts for 243.27 MB and the terminal helper's dedicated Node runtime for 121.82 MB in the measured package. Other measured components include unpacked app code/assets (91.09 MB), cross-platform ripgrep (30.23 MB), and the native browser driver (17.65 MB). A fresh host-only darwin-arm64 remote template measures 35.33 MB separately. These measurements do not establish startup latency or idle memory.

First-use SSH/WSL downloads still require published, hash-verified resources for all eight standard targets and publisher-owned HTTPS hosting. Current release configuration retains bundled remote resources. The local baseline uses the supported no-template test mode without changing release rules.
