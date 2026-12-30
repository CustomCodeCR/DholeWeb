import { ApiError, NetworkError } from '@/core/api/apiErrorHandler'
import type { ToastItem } from '@/core/stores/toastStore'
import { routingReviewMessage } from './routingContract'

type Feedback = Pick<ToastItem, 'type' | 'title' | 'message'>

export function originPlanningFeedback(warnings?: string[]): Feedback {
  return warnings?.length
    ? {
      type: 'warning',
      title: 'Cambios guardados. Existen requisitos operativos pendientes de completar.',
      message: warnings.map(reason => routingReviewMessage(reason)).join(' '),
    }
    : { type: 'success', title: 'Cambios guardados correctamente.' }
}

export function originPlanningFailure(cause: unknown, message: string): Feedback {
  if (cause instanceof NetworkError)
    return { type: 'error', title: 'No se pudo conectar con el servidor. Tus cambios permanecen en el formulario.' }
  if (cause instanceof ApiError && cause.status === 409 &&
      (cause.code === 'OPERATIONS_CASE_VERSION_CONFLICT' || cause.code === 'ORIGIN_VERSION_CONFLICT'))
    return { type: 'warning', title: 'El expediente fue actualizado por otro usuario. Revisa los cambios antes de volver a guardar.' }
  return { type: 'error', title: 'No se pudieron guardar los cambios.', message }
}
