import { describe, expect, it } from 'vitest'
import { createPairingRedactor } from './serve-pairing-redaction'

const READY = [
  'Orca server ready',
  'Bound endpoint: ws://0.0.0.0:6768',
  'Web client URL: https://host/web#pairing=secret',
  'Mobile pairing QR:',
  '█▀▀▀▀▀█ secret-qr',
  '█ ███ █',
  'Pairing URL: orca://pair?code=secret',
  '[serve] later log line'
]

describe('supervised pairing redaction', () => {
  it('drops every line that carries the offer and keeps the rest', () => {
    const redact = createPairingRedactor()
    const kept = READY.map(redact).filter((line) => line !== null)
    expect(kept.join('\n')).not.toContain('secret')
  })

  it('blanks the pairing offer in the JSON readiness line', () => {
    const line = JSON.stringify({
      type: 'orca_server_ready',
      endpoint: 'ws://x',
      pairing: { available: true, url: 'orca://pair?code=secret' }
    })
    const kept = createPairingRedactor()(line)
    expect(kept).not.toContain('secret')
    expect(JSON.parse(kept ?? '{}')).toMatchObject({
      endpoint: 'ws://x',
      pairing: { available: false }
    })
  })
})
