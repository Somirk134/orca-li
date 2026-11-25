import { useMemo } from 'react'
import type { BridgeNativeVerb } from '../mobile-web-shell/bridge/native-capabilities/bridge-native-verbs'
import type { BRIDGE_STORE_VERB } from '../mobile-web-shell/bridge/native-capabilities/bridge-store-verb'
import type { BRIDGE_DEFERRED_CODE_VERB } from '../mobile-web-shell/bridge/protocol/bridge-frame-fields'
import { useMediaHandleRegistry } from '../mobile-web-shell/native-capabilities/use-media-handle-registry'
import { serveNativeClipboardVerb } from './clipboard/native-clipboard'
import { serveNativeAnnounceVerb } from './accessibility/native-accessibility-announce'
import { serveNativeLinkOpenVerb } from './external-links/native-link-open-verb'
import { createNativeMediaVerbServer } from './media-picking/native-media'
import { discardStagedMedia, nativeMediaDeviceDeps } from './media-picking/native-media-device'

export type NativeDeviceVerb = Exclude<
  BridgeNativeVerb,
  | 'native.storage.read'
  | 'native.pdf.view'
  | 'native.image.act'
  | typeof BRIDGE_STORE_VERB
  | typeof BRIDGE_DEFERRED_CODE_VERB
>

// Tie staged media handles to their page session.
export function useNativeDeviceVerbs(
  sessionId: string | null
): (verb: NativeDeviceVerb, params: unknown) => Promise<unknown> {
  const registry = useMediaHandleRegistry({ sessionId, discard: discardStagedMedia })
  const serveMedia = useMemo(
    () => createNativeMediaVerbServer(nativeMediaDeviceDeps(registry)),
    [registry]
  )
  return useMemo(
    () => (verb, params) => {
      if (verb === 'native.clipboard.write' || verb === 'native.clipboard.read') {
        return serveNativeClipboardVerb(verb, params)
      }
      if (verb === 'native.a11y.announce') {
        return Promise.resolve(serveNativeAnnounceVerb(params))
      }
      if (verb === 'native.link.open') {
        return serveNativeLinkOpenVerb(params)
      }
      return serveMedia(verb, params)
    },
    [serveMedia]
  )
}
