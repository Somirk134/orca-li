import { fetchActiveClaudeRateLimits } from '../providers/claude/claude-active-usage-fetch'
import { fetchCodexRateLimits } from '../providers/codex/codex-fetcher'
import { fetchCursorRateLimits } from '../providers/cursor/cursor-fetcher'
import { readCursorAuthSession } from '../providers/cursor/cursor-auth'
import { fetchAntigravityRateLimits } from '../providers/antigravity/antigravity-usage-fetcher'
import { antigravityUsageDisabledSnapshot } from '../providers/antigravity/antigravity-usage-snapshot'
import { createHash } from 'node:crypto'
import { fetchOpenCodeGoUsage } from '../providers/opencode-go/opencode-go-usage-source-selection'
import { RateLimitServiceAntigravityAccounts } from './service-antigravity-accounts'
import type { FetchAllCyclePrepared } from './full-cycle-prepared'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'

export abstract class RateLimitServiceFullCyclePreparation extends RateLimitServiceAntigravityAccounts {
  protected async prepareFetchAllCycle(
    signal: AbortSignal,
    options?: { force?: boolean }
  ): Promise<FetchAllCyclePrepared | null> {
    if (signal.aborted) {
      return null
    }
    const opencodeCredentialGeneration = this.opencodeFetchGeneration
    // Capture identities before awaits so a switch cannot reattribute the old credentials.
    const claudeTarget = this.claudeFetchTarget
    const claudeGeneration = this.claudeFetchGeneration
    const claudeAuthPreparation = await this.claudeAuthPreparationResolver?.(claudeTarget)
    if (signal.aborted) {
      return null
    }
    this.rememberClaudeAuthSnapshot(claudeAuthPreparation, claudeGeneration, claudeTarget)
    const claudeProvenance = claudeAuthPreparation?.provenance ?? 'system'
    const codexTarget = this.codexFetchTarget
    const codexGeneration = this.codexFetchGeneration
    // Gate only Codex, never siblings, when its runtime is skipped (#STA-4422).
    const codexHome = await this.resolveCodexHome(codexTarget)
    const antigravityFetchAllowed =
      (this.antigravityUsageEnabledResolver?.() ?? true) &&
      (options?.force || !this.shouldSkipAutomatedFetch('antigravity', this.state.antigravity))
    // A login change seen here invalidates before the baseline below, so this read still counts.
    const recorder = antigravityFetchAllowed ? this.antigravityAccountUsageRecorder : null
    const antigravityRead = recorder ? await this.beginAntigravityAccountRead(recorder) : null
    if (signal.aborted) {
      return null
    }
    const antigravityGeneration = this.antigravityFetchGeneration
    const antigravityTarget = this.antigravityFetchTarget
    const codexFetchGated = codexHome.skip
    const codexHomePath = codexHome.homePath
    const codexProvenance = codexFetchGated
      ? null
      : this.getCodexProvenance(codexTarget, codexHomePath)
    const openCodeGoConfig = await this.resolveOpenCodeGoConfig()
    const cookie = openCodeGoConfig.sessionCookie
    const workspaceIdOverride = openCodeGoConfig.workspaceIdOverride
    const openCodeGoApiKey = openCodeGoConfig.apiKey
    const openCodeGoApiKeyError = openCodeGoConfig.apiKeyError
    const openCodeGoApiKeyReadSkipped = openCodeGoConfig.apiKeyReadSkipped
    if (signal.aborted) {
      return null
    }
    if (
      claudeGeneration !== this.claudeFetchGeneration ||
      codexGeneration !== this.codexFetchGeneration ||
      antigravityGeneration !== this.antigravityFetchGeneration ||
      opencodeCredentialGeneration !== this.opencodeFetchGeneration
    ) {
      // Retry through the existing queue with current account homes and credentials.
      this.fullFetchQueued ??= { force: options?.force ?? false }
      return null
    }
    // Preserve live usage received while credentials were loading.
    const previousState = this.state
    const codexStateBeforeFetch =
      previousState.codex?.status === 'fetching' ? null : previousState.codex
    // Config changes discard old-account usage; hash credentials because only identity changes matter.
    const apiKeyFingerprint = openCodeGoApiKey
      ? createHash('sha256').update(openCodeGoApiKey).digest('hex')
      : ''
    const currentConfigHash = `${cookie}|${workspaceIdOverride}|${apiKeyFingerprint}|${openCodeGoApiKeyError ?? ''}`
    const opencodeConfigChanged = currentConfigHash !== this.lastOpencodeConfigHash
    if (opencodeConfigChanged) {
      this.lastOpencodeConfigHash = currentConfigHash
      this.opencodeFetchGeneration += 1
    }
    const opencodeGeneration = this.opencodeFetchGeneration
    this.updateState({
      ...previousState,
      claude: this.claudeStateAtCycleStart(previousState.claude),
      // A gated slot makes no attempt and cannot settle a fetching chip.
      codex: codexFetchGated
        ? codexStateBeforeFetch
        : this.withFetchingStatus(previousState.codex, 'codex'),
      opencodeGo: opencodeConfigChanged
        ? this.withFetchingStatus(null, 'opencode-go')
        : this.withFetchingStatus(previousState.opencodeGo, 'opencode-go'),
      antigravity: antigravityFetchAllowed
        ? this.withFetchingStatus(previousState.antigravity, 'antigravity')
        : (previousState.antigravity ?? antigravityUsageDisabledSnapshot()),
      cursor: this.withFetchingStatus(previousState.cursor, 'cursor')
    })
    // Async Keychain/worker DB reads must not delay other providers.
    const cursorResultPromise = readCursorAuthSession()
      .then((authReadResult) => {
        this.cursorAuthConfigured = authReadResult.status === 'ok'
        return fetchCursorRateLimits({ signal, authReadResult })
      })
      .then(
        (value) => ({ status: 'fulfilled', value }) as const,
        (reason) => ({ status: 'rejected', reason }) as const
      )
    // Hidden meters avoid the CLI spawn; the separate promise keeps other providers responsive.
    const antigravityResultPromise = (
      antigravityFetchAllowed
        ? fetchAntigravityRateLimits({
            signal,
            target: antigravityTarget,
            networkProxySettings: this.networkProxySettingsResolver?.()
          }).then((limits) =>
            this.attributeAntigravityReading(antigravityRead, antigravityGeneration, limits)
          )
        : Promise.resolve(previousState.antigravity ?? antigravityUsageDisabledSnapshot())
    ).then(
      (value) => ({ status: 'fulfilled', value }) as const,
      (reason) => ({ status: 'rejected', reason }) as const
    )
    const missingWslCodexHome =
      codexFetchGated || codexHomePath ? null : this.getMissingWslCodexHomeResult(codexTarget)
    // Live display does not waive automated Retry-After gates.
    const claudeFetchGated =
      !this.isClaudeOAuthUsageEnabled() ||
      claudeGeneration !== this.claudeFetchGeneration ||
      (!options?.force && this.shouldSkipAutomatedFetch('claude', previousState.claude))
    const [claudeResult, codexResult, opencodeGoResult] = await Promise.allSettled([
      claudeFetchGated
        ? Promise.resolve(previousState.claude as ProviderRateLimits)
        : fetchActiveClaudeRateLimits({
            authPreparation: claudeAuthPreparation,
            allowPtyFallback: this.shouldAllowClaudePtyFallback(claudeAuthPreparation),
            allowUsagePanelSupplement: this.shouldAllowClaudeUsagePanelSupplement(),
            networkProxySettings: this.networkProxySettingsResolver?.(),
            signal: this.claudeUsageFetchSignal(signal)
          }),
      codexFetchGated
        ? Promise.resolve(previousState.codex as ProviderRateLimits)
        : (missingWslCodexHome ??
          fetchCodexRateLimits({
            codexHomePath,
            readingAccount: codexHome.readingAccount,
            networkProxySettings: this.networkProxySettingsResolver?.(),
            signal
          })),
      fetchOpenCodeGoUsage({
        settingsApiKey: openCodeGoApiKey,
        // Store/env keys become known only when the fetch resolves them.
        onApiKeyResolved: (resolution) => {
          // A credential change invalidates stale in-flight presence results.
          if (opencodeGeneration !== this.opencodeFetchGeneration) {
            return
          }
          // An undecryptable or briefly unreadable saved key still counts, so the bar stays up.
          this.openCodeGoApiKeyConfigured =
            resolution.status === 'found' ||
            openCodeGoApiKeyError !== null ||
            openCodeGoApiKeyReadSkipped
        },
        cookie,
        workspaceIdOverride: workspaceIdOverride || undefined,
        networkProxySettings: this.networkProxySettingsResolver?.(),
        signal
      })
    ])
    if (signal.aborted) {
      return null
    }
    // Decryption diagnosis fills only an otherwise undiagnosed empty result; preserve actual cookie failures.
    if (
      openCodeGoApiKeyError &&
      opencodeGoResult.status === 'fulfilled' &&
      opencodeGoResult.value.status === 'unavailable'
    ) {
      opencodeGoResult.value = {
        ...opencodeGoResult.value,
        error: openCodeGoApiKeyError,
        status: 'error'
      }
    }
    return {
      claudeTarget,
      claudeGeneration,
      claudeAuthPreparation,
      claudeProvenance,
      codexTarget,
      previousState,
      codexFetchGated,
      codexStateBeforeFetch,
      codexProvenance,
      codexHomePath,
      codexGeneration,
      opencodeConfigChanged,
      opencodeGeneration,
      antigravityGeneration,
      claudeFetchGated,
      results: [claudeResult, codexResult, opencodeGoResult],
      cursorResultPromise,
      antigravityResultPromise
    }
  }
}
