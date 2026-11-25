import { BROWSER_EXTENSION_API_CUSTOM_SCHEME } from '../../browser/extensions/api-runtime/browser-extension-api-scheme'
import { CONNECTOR_AVATAR_CUSTOM_SCHEME } from '../../connector-avatars/connector-avatar-protocol'
import { JIRA_IMAGE_CUSTOM_SCHEME } from '../../jira/attachments/image-protocol'
import { MEDIA_PREVIEW_CUSTOM_SCHEME } from '../../media/media-preview-protocol'

/** Registered with doc preview's in one call: each registerSchemesAsPrivileged call replaces the last. */
export const PRIVILEGED_CUSTOM_SCHEMES: Electron.CustomScheme[] = [
  MEDIA_PREVIEW_CUSTOM_SCHEME,
  JIRA_IMAGE_CUSTOM_SCHEME,
  BROWSER_EXTENSION_API_CUSTOM_SCHEME,
  CONNECTOR_AVATAR_CUSTOM_SCHEME
]
