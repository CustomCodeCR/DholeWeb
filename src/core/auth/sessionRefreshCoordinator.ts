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
