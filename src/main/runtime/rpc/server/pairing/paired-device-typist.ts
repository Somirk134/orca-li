import type { DeviceEntry, PairedDeviceTypist } from './device-entry'

export function pairedDeviceTypistOf(
  deviceId: string,
  getDevice: (deviceId: string) => DeviceEntry | null
): PairedDeviceTypist | null {
  const device = getDevice(deviceId)
  if (!device) {
    return null
  }
  if (device.scope !== 'mobile') {
    const computer = computerNameOf(device)
    return computer ? { computer } : null
  }
  const ownerId = device.parentDeviceId ?? device.createdByDeviceId
  const owner = ownerId ? getDevice(ownerId) : null
  const computer = owner ? computerNameOf(owner) : undefined
  const phone = phoneNameOf(device, computer)
  return { ...(computer ? { computer } : {}), ...(phone ? { phone } : {}) }
}

const DATED_PAIRING_NAME = /^(Runtime|CLI) \d/

function computerNameOf(device: DeviceEntry): string | undefined {
  return DATED_PAIRING_NAME.test(device.name) ? undefined : device.name.trim() || undefined
}

function phoneNameOf(device: DeviceEntry, computer: string | undefined): string | undefined {
  const exact = computer ? ` via ${computer}` : null
  const relayed = device.parentDeviceId !== undefined
  const name =
    relayed && exact && device.name.endsWith(exact)
      ? device.name.slice(0, -exact.length)
      : relayed && device.name.lastIndexOf(' via ') > 0
        ? device.name.slice(0, device.name.lastIndexOf(' via '))
        : device.name
  return name.trim() || undefined
}
