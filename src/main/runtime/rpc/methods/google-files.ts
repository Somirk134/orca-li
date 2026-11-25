// google.drive.*, google.docs.*, google.sheets.*: files as a Google account signed in on this host,
import {
  makeFolder,
  moveDrive,
  searchDrive,
  shareDrive,
  uploadDrive
} from '../../../google/google-drive'
import { downloadDrive, readDrive } from '../../../google/google-drive-read'
import {
  appendDoc,
  commentOnDoc,
  createDoc,
  readDoc,
  replaceInDoc
} from '../../../google/google-docs'
import {
  appendSheet,
  createSheet,
  readSheet,
  upsertSheet,
  writeSheet
} from '../../../google/google-sheets'
import {
  DocsAppendParams,
  DocsCommentParams,
  DocsCreateParams,
  DocsReadParams,
  DocsReplaceParams,
  DriveDownloadParams,
  DriveListParams,
  DriveMkdirParams,
  DriveMoveParams,
  DriveReadParams,
  DriveSearchParams,
  DriveShareParams,
  DriveUploadParams,
  SheetsAppendParams,
  SheetsCreateParams,
  SheetsReadParams,
  SheetsUpsertParams,
  SheetsWriteParams
} from '../../../../shared/rpc-contract/google-files-params'
import { defineMethod } from '../core'
import { googleApiForCaller } from '../google-caller-api'

export const GOOGLE_FILES_METHODS = [
  defineMethod({
    name: 'google.drive.search',
    permission: 'workspace',
    params: DriveSearchParams,
    handler: async (params) => searchDrive(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.drive.list',
    permission: 'workspace',
    params: DriveListParams,
    handler: async (params) =>
      searchDrive(await googleApiForCaller(params), { ...params, in: params.folder })
  }),
  defineMethod({
    name: 'google.drive.read',
    permission: 'workspace',
    params: DriveReadParams,
    handler: async (params) => readDrive(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.drive.download',
    permission: 'workspace',
    params: DriveDownloadParams,
    handler: async (params) => downloadDrive(await googleApiForCaller(params), params.ref)
  }),
  defineMethod({
    name: 'google.drive.upload',
    permission: 'workspace',
    params: DriveUploadParams,
    handler: async (params) =>
      uploadDrive(await googleApiForCaller(params), {
        ...params,
        askedBy: null
      })
  }),
  defineMethod({
    name: 'google.drive.mkdir',
    permission: 'workspace',
    params: DriveMkdirParams,
    handler: async (params) =>
      makeFolder(await googleApiForCaller(params), {
        ...params,
        askedBy: null
      })
  }),
  defineMethod({
    name: 'google.drive.move',
    permission: 'workspace',
    params: DriveMoveParams,
    handler: async (params) => moveDrive(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.drive.share',
    permission: 'workspace',
    params: DriveShareParams,
    handler: async (params) =>
      shareDrive(await googleApiForCaller(params), {
        ...params,
        askedBy: null
      })
  }),
  defineMethod({
    name: 'google.docs.read',
    permission: 'workspace',
    params: DocsReadParams,
    handler: async (params) => readDoc(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.docs.create',
    permission: 'workspace',
    params: DocsCreateParams,
    handler: async (params) =>
      createDoc(await googleApiForCaller(params), {
        ...params,
        askedBy: null
      })
  }),
  defineMethod({
    name: 'google.docs.append',
    permission: 'workspace',
    params: DocsAppendParams,
    handler: async (params) => appendDoc(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.docs.replace',
    permission: 'workspace',
    params: DocsReplaceParams,
    handler: async (params) => replaceInDoc(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.docs.comment',
    permission: 'workspace',
    params: DocsCommentParams,
    handler: async (params) =>
      commentOnDoc(await googleApiForCaller(params), {
        ...params,
        text: params.text
      })
  }),
  defineMethod({
    name: 'google.sheets.create',
    permission: 'workspace',
    params: SheetsCreateParams,
    handler: async (params) => createSheet(await googleApiForCaller(params), params.title)
  }),
  defineMethod({
    name: 'google.sheets.read',
    permission: 'workspace',
    params: SheetsReadParams,
    handler: async (params) => readSheet(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.sheets.write',
    permission: 'workspace',
    params: SheetsWriteParams,
    handler: async (params) => writeSheet(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.sheets.append',
    permission: 'workspace',
    params: SheetsAppendParams,
    handler: async (params) => appendSheet(await googleApiForCaller(params), params)
  }),
  defineMethod({
    name: 'google.sheets.upsert',
    permission: 'workspace',
    params: SheetsUpsertParams,
    handler: async (params) => upsertSheet(await googleApiForCaller(params), params)
  })
] as const
