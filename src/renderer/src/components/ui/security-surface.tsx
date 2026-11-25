import type React from 'react'
import * as Slot from 'radix-ui/slot'

/** Host-owned contrast for trust decisions. */
export const SECURITY_SURFACE_CLASS = 'security-chrome'

/** Apply host-owned tokens to non-dialog trust decisions; dialogs use surface="security". */
export function SecuritySurface({ children }: { children: React.ReactElement }): React.JSX.Element {
  return (
    <Slot.Root data-slot="security-surface" className={SECURITY_SURFACE_CLASS}>
      {children}
    </Slot.Root>
  )
}
