import { createOwnerPairingOffer } from './pairing/pairing-offer-requests'
import type { PairingOffersRpcContext } from '../core'
import { RuntimeRpcPairing } from './runtime-rpc-pairing'

export class RuntimeRpcOwnerPairing extends RuntimeRpcPairing {
  protected override ownerPairingOffers(): PairingOffersRpcContext {
    return {
      create: async (params, createdByDeviceId, createdByClientInstanceId) => {
        const offer = await createOwnerPairingOffer(this, params, undefined, createdByDeviceId)
        if (offer.available && createdByClientInstanceId) {
          this.deviceRegistry?.setOriginClientInstance(offer.deviceId, createdByClientInstanceId)
        }
        return offer
      }
    }
  }
}
