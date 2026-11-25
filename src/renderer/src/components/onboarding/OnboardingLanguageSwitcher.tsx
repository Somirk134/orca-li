import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { UI_LANGUAGE_CHOICES, getUiLanguageChoiceLabel } from '@/i18n/supported-languages'
import { normalizeUiLanguage } from '../../../../shared/i18n/ui-language'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'

export function OnboardingLanguageSwitcherButton({
  onOpen
}: {
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button variant="ghost" size="sm" onClick={onOpen}>
      <Languages />
      <span>{t('settings.appearance.language.title', 'Language')}</span>
    </Button>
  )
}

export function OnboardingLanguageSwitcher({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const updateSettings = useAppStore((s) => s.updateSettings)
  return (
    <>
      <OnboardingLanguageSwitcherButton onOpen={() => onOpenChange(true)} />
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t('settings.appearance.language.title', 'Language')}</DialogTitle>
          </DialogHeader>
          <Command>
            <CommandInput
              placeholder={t(
                'auto.components.settings.SettingsSearchableSelect.searchLanguages',
                'Search languages…'
              )}
            />
            <CommandList>
              {UI_LANGUAGE_CHOICES.map((choice) => (
                <CommandItem
                  key={choice.value}
                  value={`${choice.value} ${getUiLanguageChoiceLabel(choice, t)}`}
                  onSelect={() => {
                    void updateSettings({ uiLanguage: normalizeUiLanguage(choice.value) })
                    onOpenChange(false)
                  }}
                >
                  <span lang={choice.value === 'system' ? undefined : choice.value}>
                    {getUiLanguageChoiceLabel(choice, t)}
                  </span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
