import type {
  ConnectCurrentOrcaProfileResult,
  CreateCloudLinkedOrcaProfileArgs,
  CreateCloudLinkedOrcaProfileResult,
  OrcaProfileAuthStatus,
  RefreshCurrentOrcaProfileAuthResult,
  SelectOrcaProfileOrgResult,
  SignOutCurrentOrcaProfileResult
} from '../../shared/orca-profiles/orca-profiles'
import { getProfileUserDataPath } from './profile-storage-paths'
import {
  connectCurrentOrcaProfile,
  createCloudLinkedOrcaProfile,
  getCurrentOrcaProfileAuthStatus,
  selectCurrentOrcaProfileOrg,
  signOutCurrentOrcaProfile
} from './cloud-auth/profile-cloud-service'
import { refreshCurrentOrcaProfileAuth } from './cloud-auth/profile-cloud-capability-refresh'
import { openOrcaCloudConsole } from './cloud-console/cloud-console-link'
import type {
  OrcaCloudConsoleOpenResult,
  OrcaCloudConsoleSection
} from '../../shared/orca-cloud-console'
import type { OrcaCloudAuthConfig } from './cloud-auth/profile-cloud-auth-config'
import { signInCurrentOrcaProfileWithCode } from './cloud-auth/profile-cloud-code-sign-in'
import type { OrcaCloudAuthorizationCode } from './cloud-auth/profile-cloud-pkce'
import type { CloudSessionCommitGuards } from './cloud-session/profile-cloud-session-commit'

/** Side effects every account change must run, whichever caller (window or runtime RPC) made it. */
export type OrcaAccountLifecycleHooks = {
  /** After a sign-in, org change or capability refresh succeeds. */
  onAuthMutation?: () => void
  /** After `onAuthMutation`, for a completed sign-in only (never a refresh), even as the same account. */
  onSignedIn?: () => void
  /** Before sign-out touches the network, so nothing keeps running as the old account. */
  onBeforeSignOut?: () => void
  onAfterSignOut?: () => void
}

export type OrcaAccountServicePorts = {
  /** Hosts without a browser (orcad) never start the loopback flow, so they pass a refusing opener. */
  openBrowser: (url: string) => Promise<void>
  userDataPath?: () => string
  hooks?: OrcaAccountLifecycleHooks
}

/** One Orca account per host; Electron-free so desktop and orcad share it. */
export class OrcaAccountService {
  private readonly openBrowser: (url: string) => Promise<void>
  private readonly userDataPath: () => string
  private readonly hooks: OrcaAccountLifecycleHooks
  private readonly signOutListeners = new Set<() => void>()

  constructor(ports: OrcaAccountServicePorts) {
    this.openBrowser = ports.openBrowser
    this.userDataPath = ports.userDataPath ?? getProfileUserDataPath
    this.hooks = ports.hooks ?? {}
  }

  getAuthStatus(): OrcaProfileAuthStatus {
    return getCurrentOrcaProfileAuthStatus(this.userDataPath())
  }

  signInContext(): { previous: { userId: string; email: string } | null } {
    const cloud = this.getAuthStatus().cloud
    return { previous: cloud ? { userId: cloud.userId, email: cloud.email } : null }
  }

  async connect(): Promise<ConnectCurrentOrcaProfileResult> {
    const result = await connectCurrentOrcaProfile(this.userDataPath(), this.openBrowser)
    if (result.status === 'connected') {
      this.hooks.onAuthMutation?.()
      this.hooks.onSignedIn?.()
    }
    return result
  }

  /** Finishes a sign-in whose browser leg ran on another device. */
  async signInWithCode(
    config: OrcaCloudAuthConfig,
    code: OrcaCloudAuthorizationCode,
    guards: Pick<
      CloudSessionCommitGuards,
      'signal' | 'requireSealedStorage' | 'expectedLinkEpoch'
    > = {}
  ): Promise<ConnectCurrentOrcaProfileResult> {
    const result = await signInCurrentOrcaProfileWithCode(this.userDataPath(), config, code, {
      ...guards
    })
    if (result.status === 'connected') {
      this.hooks.onAuthMutation?.()
      this.hooks.onSignedIn?.()
    }
    return result
  }

  /** `onCreated` runs before the account hooks, for per-profile setup the caller owns. */
  async createCloudLinked(
    args: CreateCloudLinkedOrcaProfileArgs,
    onCreated?: (profileId: string) => void
  ): Promise<CreateCloudLinkedOrcaProfileResult> {
    const result = await createCloudLinkedOrcaProfile(this.userDataPath(), args)
    if (result.status === 'created') {
      onCreated?.(result.profile.id)
      this.hooks.onAuthMutation?.()
    }
    return result
  }

  openConsole(section: OrcaCloudConsoleSection): Promise<OrcaCloudConsoleOpenResult> {
    return openOrcaCloudConsole(this.userDataPath(), section, this.openBrowser)
  }

  async refreshAuth(options?: {
    notifyUnchanged?: boolean
  }): Promise<RefreshCurrentOrcaProfileAuthResult> {
    const previous = options?.notifyUnchanged === false ? this.getAuthStatus() : undefined
    const result = await refreshCurrentOrcaProfileAuth(this.userDataPath())
    if (result.status === 'refreshed' && (!previous || authPolicyChanged(previous, result.auth))) {
      this.hooks.onAuthMutation?.()
    }
    return result
  }

  async selectOrg(orgId: string): Promise<SelectOrcaProfileOrgResult> {
    const result = await selectCurrentOrcaProfileOrg(this.userDataPath(), orgId)
    if (result.status === 'selected') {
      this.hooks.onAuthMutation?.()
    }
    return result
  }

  /** Every sign-out, whichever caller (window or runtime RPC) made it. */
  onSignOutStarted(listener: () => void): () => void {
    this.signOutListeners.add(listener)
    return () => {
      this.signOutListeners.delete(listener)
    }
  }

  async signOut(): Promise<SignOutCurrentOrcaProfileResult> {
    for (const listener of this.signOutListeners) {
      listener()
    }
    this.hooks.onBeforeSignOut?.()
    return signOutCurrentOrcaProfile(this.userDataPath()).finally(this.hooks.onAfterSignOut)
  }
}

function authPolicyChanged(previous: OrcaProfileAuthStatus, next: OrcaProfileAuthStatus): boolean {
  return (
    previous.cloud?.activeOrgId !== next.cloud?.activeOrgId ||
    previous.state !== next.state ||
    JSON.stringify(previous.capabilities?.flags) !== JSON.stringify(next.capabilities?.flags) ||
    JSON.stringify(previous.capabilities?.teamPolicy) !==
      JSON.stringify(next.capabilities?.teamPolicy)
  )
}
