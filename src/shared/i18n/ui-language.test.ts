import { expect, it } from 'vitest'
import { normalizeUiLanguage } from './ui-language'
import { detectUiLanguage, resolveUiLocale } from './ui-locale'
import { migratePortugueseUiLanguageOnLoad } from './portuguese-ui-language-migration'

it('migrates retired saved languages to the remaining catalogs', () => {
  expect(normalizeUiLanguage('en')).toBe('en')
  expect(normalizeUiLanguage('zh')).toBe('zh')
  expect(normalizeUiLanguage('zh-Hant')).toBe('zh')
  for (const language of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'tr', undefined]) {
    expect(normalizeUiLanguage(language)).toBe('system')
  }
  expect(detectUiLanguage(['zh_TW.UTF-8'], 'native').locale).toBe('zh')
  expect(resolveUiLocale(normalizeUiLanguage('ko'), 'en-US')).toBe('en')
  expect(resolveUiLocale(normalizeUiLanguage('ko'), 'zh-HK')).toBe('zh')
  expect(
    migratePortugueseUiLanguageOnLoad(
      JSON.parse('{"uiLanguage":"zh-Hant","uiLanguagePortugueseMigrationApplied":true}')
    )
  ).toEqual({ uiLanguage: 'zh', uiLanguagePortugueseMigrationApplied: true })
})
