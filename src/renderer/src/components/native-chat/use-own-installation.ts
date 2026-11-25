import { useEffect, useState } from 'react'
import { z } from 'zod'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'

const OwnStatus = z.object({
  hostDescriptor: z.looseObject({ installationId: z.string() }).nullish()
})

let ownInstallation: Promise<string | null> | null = null

function readOwnInstallation(): Promise<string | null> {
  ownInstallation ??= callRuntimeRpc({ kind: 'local' }, 'status.get', {})
    .then((status) => OwnStatus.safeParse(status).data?.hostDescriptor?.installationId ?? null)
    .catch(() => {
      ownInstallation = null
      return null
    })
  return ownInstallation
}

export function useOwnInstallation(): string | null {
  const [own, setOwn] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void readOwnInstallation().then((id) => {
      if (live) {
        setOwn(id)
      }
    })
    return () => {
      live = false
    }
  }, [])
  return own
}
