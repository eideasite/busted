const ERROR_MESSAGES = {
  DAILY_REFRESH_SETTINGS_READ_FAILED: 'Could not read the refresh setting. Try again.',
  DAILY_REFRESH_SETTINGS_CORRUPT: 'The refresh setting is invalid. Turn it off and set it up again.',
  DAILY_REFRESH_SETTINGS_SAVE_FAILED: 'Could not save the refresh setting in this browser.',
  DAILY_REFRESH_INVALID_DATE: 'Could not schedule the next refresh. Check this device’s date and time.',
  DAILY_REFRESH_NOTIFICATIONS_UNSUPPORTED: 'This browser does not support scheduled refresh notifications.',
  DAILY_REFRESH_PERMISSION_DENIED: 'Allow notifications in your browser to use scheduled refresh.',
  DAILY_REFRESH_PERMISSION_NOT_GRANTED: 'Allow notifications in your browser to use scheduled refresh.',
  DAILY_REFRESH_NOTIFICATION_FAILED: 'The scheduled refresh could not start. Reopen the app and try again.',
}

export function userFacingError(error, fallback = 'Something went wrong. Please try again.') {
  const message = typeof error === 'string' ? error : error instanceof Error ? error.message : ''
  if (!message) return fallback
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message]
  if (/Primary translation failed|Google Translate returned \d|LibreTranslate returned \d|MyMemory returned \d|MyMemory daily text limit reached|translation provider/i.test(message)) {
    return 'Translation is temporarily unavailable. Please try again later.'
  }
  if (/^[A-Z][A-Z0-9_]{3,}$/.test(message)) return fallback
  return message.slice(0, 400)
}
