import { GoogleConnect, installGoogleConnect } from '../google/google-connect'
import type { BackendServiceCleanup } from '../backend/service-composition'
import { orcadServedProfileId } from './orcad-served-profile'

export function installOrcadGoogleConnect(
  runtime: {
    serveOrcaProfile: (profileId: string) => void
  },
  registerCleanup: (cleanup: BackendServiceCleanup) => void,
  /** The profile orcad serves, chosen at startup. */
  profileId = orcadServedProfileId()
): void {
  if (profileId) {
    runtime.serveOrcaProfile(profileId)
  }
  // No browser here: Google sign-in prints its link and takes the pasted address, or a paired desktop's.
  installGoogleConnect(new GoogleConnect())
  registerCleanup(() => installGoogleConnect(null))
}
