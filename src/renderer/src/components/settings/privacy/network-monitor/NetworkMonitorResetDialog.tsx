import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'

export function NetworkMonitorResetDialog({
  open,
  onClose,
  onConfirm
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="confirm" surface="security" initialFocus="cancel">
        <DialogHeader>
          <DialogTitle>
            {t('settings.networkMonitor.resetTitle', 'Reset network monitoring settings?')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'settings.networkMonitor.resetDescription',
              'This replaces the unreadable configuration on this host, turns monitoring off and removes all blocked-domain rules. Activity records are kept.'
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>
            {t('settings.networkMonitor.reset', 'Reset network settings')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
