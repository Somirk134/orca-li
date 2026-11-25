export type JiraProjectReference = { id: string; key: string; name: string; siteId: string }

export function normalizeJiraProjectReference(
  value: unknown
): JiraProjectReference | null | undefined {
  if (value === null) {
    return null
  }
  if (
    !value ||
    typeof value !== 'object' ||
    !('id' in value) ||
    !('key' in value) ||
    !('name' in value) ||
    !('siteId' in value)
  ) {
    return undefined
  }
  const { id, key, name, siteId } = value
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    typeof key !== 'string' ||
    !key.trim() ||
    typeof name !== 'string' ||
    !name.trim() ||
    typeof siteId !== 'string' ||
    !siteId.trim()
  ) {
    return undefined
  }
  return { id: id.trim(), key: key.trim(), name: name.trim(), siteId: siteId.trim() }
}
