const PRIVATE_NAME_PATTERN = /jeyamohan/giu
const NON_DISPLAY_SCRIPT_PATTERN = /[\u0b80-\u0bff]/gu

export function sanitizeProfileName(value) {
  const name = typeof value === 'string' ? value.trim() : ''
  return !name || /jeyamohan/iu.test(name) || /[\u0b80-\u0bff]/u.test(name)
    ? 'Writer'
    : name
}

export function sanitizeProfileText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(PRIVATE_NAME_PATTERN, 'Writer').replace(NON_DISPLAY_SCRIPT_PATTERN, '').trim()
}
