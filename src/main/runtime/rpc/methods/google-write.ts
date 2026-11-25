// google.gmail.draft|send|modify and google.calendar.create|update|delete|respond|suggestTime: changes
import {
  createCalendarEvent,
  deleteCalendarEvent,
  respondToCalendarEvent,
  updateCalendarEvent
} from '../../../google/google-calendar-write'
import { suggestCalendarTime } from '../../../google/google-calendar-free-time'
import { modifyGmail, saveGmailDraft, sendGmailDraft } from '../../../google/google-gmail-write'
import {
  CalendarCreateParams,
  CalendarDeleteParams,
  CalendarRespondParams,
  CalendarSuggestTimeParams,
  CalendarUpdateParams,
  GmailDraftParams,
  GmailModifyParams,
  GmailSendParams
} from '../../../../shared/rpc-contract/google-write-params'
import { defineMethod } from '../core'
import { googleApiForCaller } from '../google-caller-api'

export const GOOGLE_WRITE_METHODS = [
  defineMethod({
    name: 'google.gmail.draft',
    permission: 'workspace',
    params: GmailDraftParams,
    handler: async (params) => {
      const api = await googleApiForCaller(params)
      const body = params.body
      return saveGmailDraft(api, { ...params, ...(body === undefined ? {} : { body }) })
    }
  }),
  defineMethod({
    name: 'google.gmail.send',
    permission: 'workspace',
    params: GmailSendParams,
    handler: async (params) => sendGmailDraft(await googleApiForCaller(params), params.ref)
  }),
  defineMethod({
    name: 'google.gmail.modify',
    permission: 'workspace',
    params: GmailModifyParams,
    handler: async (params) => modifyGmail(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.calendar.create',
    permission: 'workspace',
    params: CalendarCreateParams,
    handler: async (params) => {
      const api = await googleApiForCaller(params)
      const body = params.body
      return createCalendarEvent(api, {
        ...params,
        ...(body === undefined ? {} : { body }),
        now: Date.now()
      })
    }
  }),
  defineMethod({
    name: 'google.calendar.update',
    permission: 'workspace',
    params: CalendarUpdateParams,
    handler: async (params) =>
      updateCalendarEvent(await googleApiForCaller(params), { ...params, now: Date.now() })
  }),
  defineMethod({
    name: 'google.calendar.delete',
    permission: 'workspace',
    params: CalendarDeleteParams,
    handler: async (params) =>
      deleteCalendarEvent(await googleApiForCaller(params), { ...params, now: Date.now() })
  }),
  defineMethod({
    name: 'google.calendar.respond',
    permission: 'workspace',
    params: CalendarRespondParams,
    handler: async (params) =>
      respondToCalendarEvent(await googleApiForCaller(params), {
        ...params,
        now: Date.now()
      })
  }),
  defineMethod({
    name: 'google.calendar.suggestTime',
    permission: 'workspace',
    params: CalendarSuggestTimeParams,
    handler: async (params) =>
      suggestCalendarTime(await googleApiForCaller(params), { ...params, now: Date.now() })
  })
] as const
