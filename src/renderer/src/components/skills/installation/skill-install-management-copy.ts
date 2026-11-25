import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export function skillInstallManagementCopy(t: Translate = translate) {
  return {
    title: t('auto.components.skills.SkillInstallManagementDialog.44d118a8f7', 'Installed by Orca'),
    description: t(
      'auto.components.skills.SkillInstallManagementDialog.localDescription',
      'Inspect and remove skills installed by Orca on this machine.'
    ),
    localMachine: t(
      'auto.components.skills.SkillInstallManagementDialog.6cb1fbe039',
      'This computer'
    ),
    noInstalls: t(
      'auto.components.skills.SkillInstallManagementDialog.64c71cf7b9',
      'Orca has not installed any skills on this machine yet.'
    ),
    close: t('auto.components.skills.SkillInstallManagementDialog.8095927ff3', 'Close')
  }
}
