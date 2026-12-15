/** Mensaje cuando se interrumpe la conexión o no hay respuesta del backend. */
export const NETWORK_ERROR_MESSAGE =
  'Se interrumpió la conexión durante el envío. Si estás en datos móviles, intenta nuevamente con mejor señal o en unos segundos.'

/** Mensaje cuando el navegador detecta que el dispositivo no tiene conexión a internet. */
export const OFFLINE_ERROR_MESSAGE =
  'Tu dispositivo no tiene conexión a internet. Verifica tu señal o Wi-Fi e intenta nuevamente.'

/** Mensajes específicos para códigos HTTP de infraestructura / tamaño de carga. */
export const HTTP_STATUS_MESSAGES = {
  413: 'Los archivos adjuntos superan el tamaño máximo permitido por el servidor.',
  502: 'El servidor no está respondiendo en este momento. Intenta nuevamente en unos segundos.',
  503: 'El servicio está temporalmente saturado o en mantenimiento. Intenta más tarde.',
  504: 'El servidor tardó demasiado en responder. Verifica tu conexión e intenta nuevamente.',
}

const NETWORK_MESSAGE_RE =
  /failed to fetch|networkerror|network request failed|load failed|fetch failed|the network connection was lost/i

function isDeviceOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function httpStatusErrorMessage(status, fallback) {
  return HTTP_STATUS_MESSAGES[status] || fallback
}

/**
 * fetch() lanza TypeError (Chrome/Edge: "Failed to fetch", Firefox: NetworkError,
 * Safari: "Load failed") cuando no hay respuesta HTTP.
 */
export function isNetworkError(error) {
  if (!error) return false
  if (error.code === 'NETWORK' || error.code === 'OFFLINE') return true
  const message = String(error.message || '')
  if (error.name === 'TypeError' && NETWORK_MESSAGE_RE.test(message)) return true
  if (NETWORK_MESSAGE_RE.test(message)) return true
  return false
}

export function createNetworkError(cause) {
  const offline = isDeviceOffline()
  const error = new Error(offline ? OFFLINE_ERROR_MESSAGE : NETWORK_ERROR_MESSAGE)
  error.code = offline ? 'OFFLINE' : 'NETWORK'
  error.name = 'NetworkError'
  if (cause) error.cause = cause
  return error
}

/**
 * Texto para la UI: nunca expone "Failed to fetch" ni otros mensajes nativos de red.
 */
export function userFacingErrorMessage(error, fallback = NETWORK_ERROR_MESSAGE) {
  if (error?.code === 'OFFLINE') return OFFLINE_ERROR_MESSAGE
  if (isNetworkError(error)) {
    return isDeviceOffline() ? OFFLINE_ERROR_MESSAGE : NETWORK_ERROR_MESSAGE
  }
  const message = String(error?.message || '').trim()
  if (!message || NETWORK_MESSAGE_RE.test(message)) return fallback
  return message
}
