import type { Session } from 'electron'
import { getProxySessionApplicationReadiness } from './proxy-settings'
import { evaluateNetworkRequest } from '../network-monitor/network-monitor-active'

const guardedSessions = new WeakSet<Session>()

/** Hold default-session requests until the newest app-wide proxy transition settles. */
export function installElectronProxyRequestGuard(proxySession: Session): void {
  if (guardedSessions.has(proxySession)) {
    return
  }
  proxySession.webRequest.onBeforeRequest((details, callback) => {
    const decide = (): void => {
      const readiness = getProxySessionApplicationReadiness(proxySession)
      if (readiness === true) {
        const evaluation = evaluateNetworkRequest(details.url, 'desktop')
        callback(evaluation && evaluation.decision !== 'allowed' ? { cancel: true } : {})
      } else if (readiness === false) {
        callback({ cancel: true })
      } else {
        void readiness.then((ready) => (ready ? decide() : callback({ cancel: true })))
      }
    }
    decide()
  })
  guardedSessions.add(proxySession)
}
