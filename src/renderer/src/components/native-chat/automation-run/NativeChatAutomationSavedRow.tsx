import { useRef } from 'react'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAutomation } from '@/components/automations/automations-page-navigation'
import { formatUiAutomationSchedule } from '@/components/automations/details/automation-schedule-label'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import {
  useNativeChatVisualOwner,
  type NativeChatVisualOwner
} from '../media/visuals/native-chat-visual-owner'
import { useNativeChatDisclosure } from '../messages/disclosure/native-chat-disclosure-store'
import { NativeChatAutomationCardDetails } from '../NativeChatAutomationCardDetails'
import { structuredAgentSessionTabId } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { requestNativeChatComposerFocus } from '../composer/focus/native-chat-composer-focus-intent'
import { NativeChatAutomationRowFrame, ROW_NOTE } from './NativeChatAutomationRowFrame'
import { RUN_LINK_BUTTON } from './automation-run-link-button'

// Every automation card in a chat shares this prefix, so opening one closes the rest.
const AUTOMATION_CARD_DISCLOSURE = 'automation-card:'

type AutomationSaved = NonNullable<NativeChatMessage['automationSaved']>

/** Adds "Change “<name>” so that " to this chat's unsent message, with the caret after it. */
function draftChangeInChat(owner: NativeChatVisualOwner, name: string): void {
  requestNativeChatComposerFocus(owner.tabId ?? structuredAgentSessionTabId(owner.sessionId), {
    append: translate(
      'components.native-chat.automationSaved.editDraft',
      'Change “{{name}}” so that ',
      {
        name
      }
    )
  })
}

/** The automation this chat's agent created or edited, as its row: what it saved; opens in place to
 *  its live settings. */
export function NativeChatAutomationSavedRow({
  saved,
  timestamp,
  disclosureId
}: {
  saved: AutomationSaved
  timestamp: number | null
  /** The transcript row's id, so the row stays open while it scrolls out of view. */
  disclosureId?: string
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const owner = useNativeChatVisualOwner()
  const { automation } = saved
  const { open, setOpen } = useNativeChatDisclosure(
    disclosureId === undefined ? undefined : `${AUTOMATION_CARD_DISCLOSURE}${disclosureId}`,
    false,
    AUTOMATION_CARD_DISCLOSURE
  )
  const toggle = useRef<HTMLButtonElement>(null)
  const when = formatUiAutomationSchedule(automation.rrule, t, intlLocale)
  const facts = [
    when,
    t('components.native-chat.automationSaved.resultsInRuns', 'results in each run'),
    ...(automation.enabled ? [] : [t('components.native-chat.automationSaved.paused', 'paused')])
  ].filter(Boolean)
  const label =
    saved.change === 'updated'
      ? t('components.native-chat.automationRun.updatedAutomation', 'Updated automation')
      : t('components.native-chat.automationRun.createdAutomation', 'Created automation')
  const status = automation.enabled
    ? when
    : t('components.native-chat.automationSaved.paused', 'paused')
  return (
    <div
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <NativeChatAutomationRowFrame
        lead={label}
        name={automation.name}
        status={status}
        timestamp={timestamp}
        open={open}
        onToggle={() => setOpen(!open)}
        toggleRef={toggle}
        // Live settings and controls, never cut.
        clampDetails={false}
      >
        <>
          <p className={ROW_NOTE}>{facts.join(' · ')}</p>
          {open ? (
            <NativeChatAutomationCardDetails
              automationId={automation.id}
              environmentId={
                owner?.target.kind === 'environment' ? owner.target.environmentId : null
              }
              onEditInChat={owner ? () => draftChangeInChat(owner, automation.name) : null}
            />
          ) : null}
          <div className="mt-2">
            <button
              type="button"
              className={RUN_LINK_BUTTON}
              onClick={() =>
                openAutomation(
                  getRuntimeTargetHostId(owner?.target ?? { kind: 'local' }),
                  automation.id,
                  null
                )
              }
            >
              {t('components.native-chat.automationRun.openAutomation', 'Open automation')}
            </button>
          </div>
        </>
      </NativeChatAutomationRowFrame>
    </div>
  )
}
