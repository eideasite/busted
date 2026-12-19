export function translate(text) {
  return typeof text === 'string' ? text : String(text ?? '')
}
