import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'

import { OrcaAccountService } from '../orca-profiles/orca-account-service'
import { flushUnsavedCloudSessions } from '../orca-profiles/cloud-session/profile-cloud-session-owner'
import { installOrcaServerSignIn, OrcaServerSignIn } from '../orca-profiles/orca-server-sign-in'
import { GoogleConnect, installGoogleConnect } from '../google/google-connect'

import type { BackendServiceCleanup } from '../backend/service-composition'
import { orcadServedProfileId } from './orcad-served-profile'
import { scheduleTeamPolicyRefresh } from '../orca-profiles/cloud-auth/team-policy-refresh'

/** orcad's Orca account: signed in only through a client that relays the code, never a browser here. */
export function installOrcadOrcaAccount(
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
  const account = new OrcaAccountService({
    openBrowser: async () => {
      throw new Error(
        'This server has no browser. Sign it in from a paired client or `orca auth login`.'
      )
    }
  })
  const server = new OrcaServerSignIn({ account })
  installOrcaServerSignIn(server)
  server.startDailyRefresh()
  registerCleanup(scheduleTeamPolicyRefresh(account))
  // A rotation saved only in memory would be replayed after restart and end the session family.
  getAppEnvironment().onWillQuit(flushUnsavedCloudSessions)
  registerCleanup(() => installOrcaServerSignIn(null))
  // No browser here: Google sign-in prints its link and takes the pasted address, or a paired desktop's.
  installGoogleConnect(new GoogleConnect())
  registerCleanup(() => installGoogleConnect(null))
}
