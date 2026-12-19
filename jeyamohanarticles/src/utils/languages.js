export const APP_LANGUAGES = [
  { code: 'en', label: 'English', locale: 'en-GB', translationCode: 'en' },
  { code: 'si', label: 'සිංහල', locale: 'si-LK', translationCode: 'si' },
  { code: 'ta', label: 'Tamil', locale: 'ta-IN', translationCode: 'ta' },
  { code: 'de', label: 'Deutsch', locale: 'de-DE', translationCode: 'de' },
  { code: 'ru', label: 'Русский', locale: 'ru-RU', translationCode: 'ru' },
  { code: 'ja', label: '日本語', locale: 'ja-JP', translationCode: 'ja' },
  { code: 'en-AU', label: 'English (AU)', locale: 'en-AU', translationCode: 'en' },
  { code: 'ms', label: 'Bahasa Melayu', locale: 'ms-MY', translationCode: 'ms' },
  { code: 'hi', label: 'हिन्दी', locale: 'hi-IN', translationCode: 'hi' },
  { code: 'te', label: 'తెలుగు', locale: 'te-IN', translationCode: 'te' },
  { code: 'ml', label: 'മലയാളം', locale: 'ml-IN', translationCode: 'ml' },
  { code: 'uk', label: 'Українська', locale: 'uk-UA', translationCode: 'uk' },
]

export function getAppLanguage(code) {
  return APP_LANGUAGES.find((language) => language.code === code) || APP_LANGUAGES[0]
}

export function getTranslationLanguage(code) {
  return getAppLanguage(code).translationCode
}
