// This host's Google client and the accounts signed in on it.
// Tokens stay on this host; clients see emails and per-service states only.

import { getGoogleConnect, type GoogleConnect } from '../../../google/google-connect'
import type { GoogleStatusView } from '../../../../shared/google/google-connect-types'

import {
  GoogleClientExportParams,
  GoogleClientImportParams,
  GoogleDefaultSetParams,
  GoogleDisconnectParams,
  GoogleFinishSignInParams,
  GoogleSignInFlowParams,
  GoogleSignInStartParams,
  GoogleSignInWaitParams,
  GoogleStatusParams
} from '../../../../shared/rpc-contract/google-params'

import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { rpcCallerOperationKey } from '../callers/rpc-caller-identity'

function google(): GoogleConnect {
  const installed = getGoogleConnect()
  if (!installed) {
    throw new Error('Google is not available on this computer. Update Orca on it.')
  }
  return installed
}

function flowOwner({ caller }: Pick<RpcContext, 'caller'>): string {
  if (!caller) {
    throw new Error('This client cannot sign Google in on this computer.')
  }
  return rpcCallerOperationKey(caller)
}

async function pickAccount(connect: GoogleConnect, wanted: string | undefined): Promise<string> {
  if (wanted) {
    return wanted
  }
  const accounts = await connect.accounts()
  if (accounts.length === 1 && accounts[0]) {
    return accounts[0].email
  }
  throw new InvalidArgumentError(
    accounts.length === 0
      ? 'No Google account is connected on this computer.'
      : `Name the account with --account: ${accounts.map((account) => account.email).join(', ')}.`
  )
}

export const GOOGLE_METHODS = [
  defineMethod({
    name: 'google.status',
    permission: 'workspace',
    params: GoogleStatusParams,
    handler: async ({ check }): Promise<GoogleStatusView> => {
      const connect = google()
      const [accounts, clientKey] = check
        ? await Promise.all([connect.checkAccounts(), connect.checkClient()])
        : [await connect.accounts(), await connect.clientCheck()]
      return {
        client: await connect.client(),
        accounts,
        defaultAccount: await connect.defaultAccount(),
        ...(clientKey ? { clientKey } : {})
      }
    }
  }),
  defineMethod({
    name: 'google.client.import',
    permission: 'workspace',
    params: GoogleClientImportParams,
    handler: async ({ file }) => {
      return { client: await google().importClient(file) }
    }
  }),
  defineMethod({
    name: 'google.client.export',
    permission: 'workspace',
    params: GoogleClientExportParams,
    handler: async () => {
      return { file: await google().exportClient() }
    }
  }),
  defineMethod({
    name: 'google.signIn.start',
    permission: 'workspace',
    params: GoogleSignInStartParams,
    handler: async ({ callerLoopbackPort, account, services, currentApp }, ctx) => {
      // Only a person at this host sees a browser opened here; a paired device opens its own.
      const here = ctx.caller?.kind === 'local-cli' || ctx.caller?.kind === 'desktop'
      return google().startSignIn(flowOwner(ctx), {
        ...(callerLoopbackPort !== undefined ? { callerLoopbackPort } : {}),
        ...(account ? { loginHint: account } : {}),
        ...(services ? { services } : {}),
        ...(currentApp ? { currentApp } : {}),
        openBrowser: here && callerLoopbackPort === undefined
      })
    }
  }),
  defineMethod({
    name: 'google.signIn.wait',
    permission: 'workspace',
    params: GoogleSignInWaitParams,
    handler: async ({ flowId, afterRevision }, ctx) =>
      google().waitSignIn(flowOwner(ctx), flowId, afterRevision, ctx.signal)
  }),
  defineMethod({
    name: 'google.finishSignIn',
    permission: 'workspace',
    params: GoogleFinishSignInParams,
    handler: async ({ flowId, address }, ctx) =>
      google().finishSignIn(flowOwner(ctx), flowId, address)
  }),
  defineMethod({
    name: 'google.signIn.cancel',
    permission: 'workspace',
    params: GoogleSignInFlowParams,
    handler: async ({ flowId }, ctx) => google().cancelSignIn(flowOwner(ctx), flowId)
  }),
  defineMethod({
    name: 'google.disconnect',
    permission: 'workspace',
    params: GoogleDisconnectParams,
    handler: async ({ account, revoke }) => {
      const connect = google()
      return connect.disconnect(await pickAccount(connect, account), revoke === true)
    }
  }),
  defineMethod({
    name: 'google.default.set',
    permission: 'workspace',
    params: GoogleDefaultSetParams,
    handler: async ({ account }) => ({ defaultAccount: await google().setDefaultAccount(account) })
  })
] as const
