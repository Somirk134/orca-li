import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ProjectHostSetupOption } from '@/lib/workspace/creation/project-host-setup-options'
import WorkspaceRunTargetCombobox from './WorkspaceRunTargetCombobox'

const options: ProjectHostSetupOption[] = [
  {
    id: 'mac',
    kind: 'ready',
    projectId: 'p',
    hostId: 'local',
    repoId: 'mac',
    label: 'Local Mac',
    detail: 'desktop-app',
    path: '/private/tmp/orca-38669/desktop-app'
  },
  {
    id: 'remote',
    kind: 'ready',
    projectId: 'p',
    hostId: 'runtime:remote',
    repoId: 'remote',
    label: 'Development server',
    detail: 'desktop-app',
    path: '/work/desktop-app'
  },
  ...['devbox', 'gpu-box', 'staging', 'bastion', 'build-01', 'build-02', 'pi'].map(
    (name): ProjectHostSetupOption => ({
      id: `needs-setup:ssh:${name}`,
      kind: 'needs-setup',
      projectId: 'p',
      hostId: `ssh:${name}`,
      label: name,
      detail: 'Project location not set',
      isAvailable: true,
      attention: false,
      canSetLocation: true
    })
  )
]

function Preview({ remoteSelected }: { remoteSelected: boolean }): React.JSX.Element {
  return (
    <div className="h-[460px] p-4">
      <WorkspaceRunTargetCombobox
        hostOptions={options}
        hostValue={remoteSelected ? 'remote' : 'mac'}
        hostExecutionHostId={remoteSelected ? 'runtime:remote' : 'local'}
        onHostChange={() => {}}
        onAddSshHost={() => {}}
        onAddRemoteServer={() => {}}
        onConnectHost={async () => {}}
        onSetLocation={() => {}}
      />
    </div>
  )
}

const open = (frame: HTMLElement): void => {
  frame.querySelector<HTMLInputElement>('[aria-label="Run on"][role="combobox"]')?.focus()
}
export const remoteSelectedClosed = defineFixture({
  width: 420,
  render: () => <Preview remoteSelected />
})
export const remoteSelected = defineFixture({ ...remoteSelectedClosed, interact: open })
export const localSelected = defineFixture({
  width: 420,
  render: () => <Preview remoteSelected={false} />,
  interact: open
})
