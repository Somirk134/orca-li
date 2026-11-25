// google.gmail.*, google.calendar.*, google.contacts.*: reads as a Google account signed in on this
import {
  getCalendarEvent,
  listCalendarEvents,
  listCalendars
} from '../../../google/google-calendar-read'
import { findContacts } from '../../../google/google-contacts-read'
import { downloadGmailAttachment, readGmail, searchGmail } from '../../../google/google-gmail-read'
import {
  CalendarCalendarsParams,
  CalendarGetParams,
  CalendarListParams,
  ContactsFindParams,
  GmailAttachmentParams,
  GmailReadParams,
  GmailSearchParams
} from '../../../../shared/rpc-contract/google-read-params'
import { defineMethod } from '../core'
import { googleApiForCaller } from '../google-caller-api'

export const GOOGLE_READ_METHODS = [
  defineMethod({
    name: 'google.gmail.search',
    permission: 'workspace',
    params: GmailSearchParams,
    handler: async (params) => searchGmail(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.gmail.read',
    permission: 'workspace',
    params: GmailReadParams,
    handler: async (params) => readGmail(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.gmail.attachment',
    permission: 'workspace',
    params: GmailAttachmentParams,
    handler: async (params) => downloadGmailAttachment(await googleApiForCaller(params), params.ref)
  }),
  defineMethod({
    name: 'google.calendar.list',
    permission: 'workspace',
    params: CalendarListParams,
    handler: async (params) =>
      listCalendarEvents(await googleApiForCaller(params), { ...params, now: Date.now() })
  }),
  defineMethod({
    name: 'google.calendar.calendars',
    permission: 'workspace',
    params: CalendarCalendarsParams,
    handler: async (params) => listCalendars(await googleApiForCaller(params), Date.now())
  }),
  defineMethod({
    name: 'google.calendar.get',
    permission: 'workspace',
    params: CalendarGetParams,
    handler: async (params) =>
      getCalendarEvent(await googleApiForCaller(params), { ...params, now: Date.now() })
  }),
  defineMethod({
    name: 'google.contacts.find',
    permission: 'workspace',
    params: ContactsFindParams,
    handler: async (params) => findContacts(await googleApiForCaller(params), params.query)
  })
] as const
