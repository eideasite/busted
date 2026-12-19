import { userFacingError } from '../utils/userFacingError.js'

export function notifyAppError(message, title = 'Something went wrong') {
  const detail = {
    title: String(title || 'Something went wrong').slice(0, 100),
    message: userFacingError(message, 'An unexpected error occurred.'),
  }
  window.dispatchEvent(new CustomEvent('writing-reading:app-error', { detail }))
}
