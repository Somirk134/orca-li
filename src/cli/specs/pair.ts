import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const PAIR_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['pair'],
    summary: 'Pair another Orca with the Orca already running here, without restarting it',
    usage: 'orca pair [--address <host>] [--grant-desktop-control] [--rotate] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'address', 'grant-desktop-control', 'rotate'],
    notes: [
      'Asks the Orca running for this profile (desktop app, `orca serve`, or its service) for a pairing offer. Nothing restarts and existing clients stay connected.',
      'Prints an access link for another Orca (Settings → Remote Orca Servers → Add Server).',
      '--address is the host or IP the client should dial, such as a Tailscale address. Without it Orca picks this machine’s default LAN address.',
      'The first network pairing makes a loopback-only Orca listen on every interface, as pairing from the desktop app does.',
      'An unused offer is reused until --rotate replaces it. After Orca restarts it can’t be printed again, so a new one is made and the earlier link keeps working until --rotate. Clients that already paired keep their access.',
      "--grant-desktop-control lets Orca drive this machine's desktop (orca computer) for the paired Orca. Off, Orca won't do it for the client; anything with a terminal here can.",
      'Paired clients can’t create offers through Orca, but anything with a terminal here can. Revoking a paired client also revokes links made from terminals it opened.'
    ],
    examples: ['orca pair --address 100.64.1.20', 'orca pair --rotate --json']
  }
]
