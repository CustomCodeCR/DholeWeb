import { NOTIFICATIONS_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'

export function canConnectNotificationsHub(): boolean {
  const auth = useAuthStore()
  const hub = NOTIFICATIONS_SCOPES.hub
  return auth.isAuthenticated && [hub.ticketCreate, hub.negotiate, hub.connect].every(scope => auth.hasScope(scope))
}

export function canInvokeNotificationsHub(method: 'Subscribe' | 'Unsubscribe'): boolean {
  return useAuthStore().hasScope(method === 'Subscribe'
    ? NOTIFICATIONS_SCOPES.hub.subscribeResource
    : NOTIFICATIONS_SCOPES.hub.unsubscribeResource)
}
