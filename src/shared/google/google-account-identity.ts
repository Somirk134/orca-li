export function googleEmailKey(email: string): string {
  return email.trim().toLowerCase()
}

export type GoogleDefaultRead = { email: string | null } | { unreadable: string }
