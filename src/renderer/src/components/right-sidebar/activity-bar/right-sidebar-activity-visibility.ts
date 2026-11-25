import type { ActivityBarItem } from './activity-bar-buttons'

type RightSidebarActivityVisibilityState = {
  isFolder: boolean
  isFolderWorkspace: boolean
  hasRemoteHost: boolean
  hasChatWorkers?: boolean
}

export function getVisibleRightSidebarActivityItems(
  items: ActivityBarItem[],
  {
    isFolder,
    isFolderWorkspace,
    hasRemoteHost,
    hasChatWorkers = false
  }: RightSidebarActivityVisibilityState
): ActivityBarItem[] {
  return items.filter(
    (item) =>
      (!item.chatWorkersOnly || hasChatWorkers) &&
      (!item.gitOnly || !isFolder || (isFolderWorkspace && item.id === 'source-control')) &&
      (!item.folderOnly || isFolderWorkspace) &&
      (!item.remoteHostOnly || hasRemoteHost)
  )
}
