export interface RefreshSessionIdentity {
  accessToken: string | null
  refreshToken: string | null
  sessionId: string | null
}

/** One refresh at a time per browser origin; never reuse a different login. */
export function createRefreshCoordinator(
  read: () => RefreshSessionIdentity,
  isUsable: (token: string | null) => boolean,
  refresh: (session: RefreshSessionIdentity) => Promise<boolean>,
  exclusive: (task: () => Promise<boolean>) => Promise<boolean> = task => task(),
) {
  let tail: Promise<unknown> = Promise.resolve()
  let active: { sessionId: string; accessToken: string | null; task: Promise<boolean> } | null = null

  return (expectedSessionId: string | null, expectedAccessToken: string | null): Promise<boolean> => {
    if (!expectedSessionId) return Promise.resolve(false)
    if (active?.sessionId === expectedSessionId && active.accessToken === expectedAccessToken) {
      return active.task
    }
    const task = tail.then(() => exclusive(async () => {
      const current = read()
      if (current.sessionId !== expectedSessionId) return false
      // Another tab or request may already have rotated the refresh token.
      if (current.accessToken !== expectedAccessToken && isUsable(current.accessToken)) return true
      return refresh(current)
    }))
    active = { sessionId: expectedSessionId, accessToken: expectedAccessToken, task }
    tail = task.catch(() => undefined)
    const clear = () => { if (active?.task === task) active = null }
    void task.then(clear, clear)
    return task
  }
}

const TERMINAL_REFRESH_ERRORS = new Set([
  'Auth.InvalidRefreshToken', 'Auth.SessionRevoked', 'Auth.RefreshTokenExpired',
  'Auth.UserNotFound', 'Auth.UserInactive', 'Auth.UserLocked',
])

/** Auth currently reports domain failures as HTTP 400, not only 401. */
export function isTerminalRefreshFailure(status: number, body: unknown): boolean {
  if (status === 401 || status === 403) return true
  if (status !== 400 || !body || typeof body !== 'object') return false
  const error = body as { code?: unknown; error?: { code?: unknown } }
  const code = error.code ?? error.error?.code
  return typeof code === 'string' && TERMINAL_REFRESH_ERRORS.has(code)
}
