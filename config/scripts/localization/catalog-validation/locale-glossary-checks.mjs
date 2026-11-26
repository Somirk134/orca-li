import { canonicalGenericRenderings } from '../../locale-catalog/locale-generic-ui-terms.mjs'
import { repairTranslatedValue } from '../../locale-catalog/locale-translation-policy.mjs'

const PLACEHOLDER_RE = /\{\{[^}]+\}\}/g

// Check repair policy too: parity passed while repair rewrote translated generic terms into English (#12113).
export function collectGenericTermRegressions(enEntries, localeEntries, localeName) {
  const renderings = canonicalGenericRenderings(localeName)
  if (renderings.length === 0) {
    return []
  }

  const regressions = []
  for (const [key, enValue] of enEntries) {
    const localeValue = localeEntries.get(key)
    if (typeof enValue !== 'string' || typeof localeValue !== 'string') {
      continue
    }
    const repaired = repairTranslatedValue({ key, enValue, localeValue, locale: localeName })
    if (repaired === localeValue) {
      continue
    }
    // Why: {{agent}} is an interpolation name, not English copy the reader sees.
    const repairedCopy = repaired.replace(PLACEHOLDER_RE, '')
    for (const { form, terms } of renderings) {
      if (!localeValue.includes(form) || repaired.includes(form)) {
        continue
      }
      if (
        terms.some((term) => new RegExp(`(^|[^A-Za-z])${term}($|[^A-Za-z])`).test(repairedCopy))
      ) {
        regressions.push({ key, form, localeValue, repaired })
        break
      }
    }
  }
  return regressions
}

function formatGenericTermRegressions(regressions) {
  return regressions
    .map((entry) => `${entry.key}: ${entry.form} -> English (${entry.repaired})`)
    .join('\n')
}

export function reportGenericTermRegressions(genericTermRegressions) {
  if (genericTermRegressions.length > 0) {
    console.error('')
    console.error(
      'repair-locale-catalog would rewrite these translated terms back to English.',
      'Treat the term as generic in config/scripts/locale-catalog/locale-generic-ui-terms.mjs',
      'instead of listing its translation as a mistranslation.'
    )
    console.error(formatGenericTermRegressions(genericTermRegressions.slice(0, 20)))
    if (genericTermRegressions.length > 20) {
      console.error(`...and ${genericTermRegressions.length - 20} more generic term regressions`)
    }
  }
}
