import { googleApi, type GoogleApi } from '../../google/google-api-client'

export async function googleApiForCaller(params: { account?: string }): Promise<GoogleApi> {
  return googleApi(params.account)
}
