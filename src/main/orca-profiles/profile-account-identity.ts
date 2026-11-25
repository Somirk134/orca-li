import { ensureActiveOrcaProfile } from './profile-index-store'

export function activeProfileAccountId(userDataPath: string): string | null {
  return ensureActiveOrcaProfile(userDataPath).profile.cloud?.userId ?? null
}

export function activeProfileAccountName(userDataPath: string): string {
  const cloud = ensureActiveOrcaProfile(userDataPath).profile.cloud
  return cloud?.displayName?.trim() || cloud?.email.split('@')[0] || ''
}
