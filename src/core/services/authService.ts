import { useAuthStore } from '@/core/stores/authStore'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { Endpoints } from '@/core/composables/endpoints'
import { callEndpoint } from '@/core/api/callEndpoint'
import { unwrapApiResponse } from '@/core/api/apiResponse'

import type {
  ChangeOwnPasswordRequest,
  ImpersonationResponse,
  LoginRequest,
  LoginResponse,
  RefreshTokenRequest,
  RefreshTokenResponse,
} from '@/core/interfaces/auth'

export const AuthService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const response = await callEndpoint<LoginResponse, LoginRequest>(Endpoints.login, {
      body: { ...payload, system: 'erp' } as LoginRequest,
    })

    return unwrapApiResponse(response)
  },

  async startImpersonation(userId: string): Promise<ImpersonationResponse> {
    const response = await callEndpoint<ImpersonationResponse>(Endpoints.startImpersonation, {
      params: { userId },
    })

    return unwrapApiResponse(response)
  },

  async stopImpersonation(): Promise<void> {
    await callEndpoint<void>(Endpoints.stopImpersonation)
  },

  async changeOwnPassword(payload: ChangeOwnPasswordRequest): Promise<void> {
    const auth = useAuthStore()
    // Mandatory password recovery stays reachable; the API verifies it against the account.
    if (auth.isImpersonating || (!auth.mustChangePassword && !auth.hasScope(AUTH_SCOPES.account.passwordEdit)))
      throw new Error('Own password change not authorized')
    await callEndpoint<void, ChangeOwnPasswordRequest>(Endpoints.changeOwnPassword, {
      body: payload,
    })
  },

  async refreshToken(payload: RefreshTokenRequest): Promise<RefreshTokenResponse> {
    const response = await callEndpoint<RefreshTokenResponse, RefreshTokenRequest>(
      Endpoints.refreshToken,
      {
        body: payload,
      },
    )

    return unwrapApiResponse(response)
  },
}
