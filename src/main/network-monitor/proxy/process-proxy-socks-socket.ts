import { separateElectronProxyCredentials } from '../../network/electron-proxy-credentials'
import {
  ProxyHandshakeSocket,
  type ProxyHandshakeTransport
} from '../../browser/network/tunnels/proxy-handshake-socket'
import type { ProcessProxyTarget } from './process-proxy-routes'

export class AuthenticatedSocksSocket extends ProxyHandshakeSocket {
  private readonly greeting: Buffer
  private readonly authentication: Buffer
  private readonly request: Buffer
  private buffered: Buffer = Buffer.alloc(0)
  private phase: 'method' | 'auth' | 'connect' = 'method'

  constructor(
    proxy: URL,
    target: ProcessProxyTarget,
    openTransport: (signal: AbortSignal) => Promise<ProxyHandshakeTransport>
  ) {
    super()
    const { credentials } = separateElectronProxyCredentials(proxy.toString())
    const username = Buffer.from(credentials?.username ?? '')
    const password = Buffer.from(credentials?.password ?? '')
    const domain = Buffer.from(target.domain)
    if (username.length > 255 || password.length > 255 || domain.length > 255) {
      throw new Error('Invalid upstream SOCKS credentials or destination')
    }
    this.greeting = Buffer.from(credentials ? [5, 1, 2] : [5, 1, 0])
    this.authentication = Buffer.concat([
      Buffer.from([1, username.length]),
      username,
      Buffer.from([password.length]),
      password
    ])
    this.request = Buffer.concat([
      Buffer.from([5, 1, 0, 3, domain.length]),
      domain,
      Buffer.from([target.port >>> 8, target.port & 255])
    ])
    this.start(openTransport)
  }

  protected begin(): void {
    this.send(this.greeting)
  }

  protected onHandshakeData(bytes: Buffer): void {
    this.buffered = Buffer.concat([this.buffered, bytes])
    if (this.buffered.length > 4096) {
      this.fail(new Error('Upstream SOCKS handshake is too large'))
      return
    }
    if (this.phase === 'method' && this.buffered.length >= 2) {
      const method = this.buffered[1]
      if (this.buffered[0] !== 5 || method !== this.greeting[2]) {
        this.fail(new Error('Upstream SOCKS authentication refused'))
        return
      }
      this.buffered = this.buffered.subarray(2)
      this.phase = method === 2 ? 'auth' : 'connect'
      this.send(method === 2 ? this.authentication : this.request)
    }
    if (this.phase === 'auth' && this.buffered.length >= 2) {
      if (this.buffered[0] !== 1 || this.buffered[1] !== 0) {
        this.fail(new Error('Upstream SOCKS authentication refused'))
        return
      }
      this.buffered = this.buffered.subarray(2)
      this.phase = 'connect'
      this.send(this.request)
    }
    if (this.phase !== 'connect' || this.buffered.length < 5) {
      return
    }
    const kind = this.buffered[3]
    const length = kind === 1 ? 10 : kind === 4 ? 22 : kind === 3 ? 7 + this.buffered[4]! : -1
    if (
      length === -1 ||
      this.buffered[0] !== 5 ||
      this.buffered[1] !== 0 ||
      this.buffered[2] !== 0
    ) {
      this.fail(new Error('Upstream SOCKS connection refused'))
      return
    }
    if (this.buffered.length < length) {
      return
    }
    const remaining = this.buffered.subarray(length)
    this.buffered = Buffer.alloc(0)
    this.finishHandshake(remaining)
  }
}
