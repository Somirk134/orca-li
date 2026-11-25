/** Keep desktop --serve and orcad readiness stdout consistent. */
export async function renderServePairingQr(pairingUrl: string): Promise<string | null> {
  // Defer qrcode parsing until pairing is actually used.
  const QRCode = await import('qrcode')
  try {
    return await QRCode.toString(pairingUrl, { type: 'terminal', small: true })
  } catch {
    try {
      return await QRCode.toString(pairingUrl, { type: 'utf8' })
    } catch {
      return null
    }
  }
}
