export function browserFileUrlToAbsolutePath(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'file:') {
      return null
    }
    const hostPrefix =
      parsed.hostname && parsed.hostname !== 'localhost' ? `//${parsed.hostname}` : ''
    const absolutePath = `${hostPrefix}${decodeURIComponent(parsed.pathname)}`
    const filePath = /^\/[A-Za-z]:\//.test(absolutePath) ? absolutePath.slice(1) : absolutePath
    return /^[A-Za-z]:[\\/]/.test(filePath) || /^[\\/]{2}/.test(filePath)
      ? filePath.replaceAll('/', '\\')
      : filePath
  } catch {
    return null
  }
}

export function getBrowserHtmlFilePath(url: string): string | null {
  const filePath = browserFileUrlToAbsolutePath(url)
  return filePath && /\.html?$/i.test(filePath) ? filePath : null
}
