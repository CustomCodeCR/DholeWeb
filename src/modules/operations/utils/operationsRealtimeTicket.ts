export class OperationsTicketError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`Operations realtime ticket failed (${status}).`)
    this.status = status
  }
}
export async function requestOperationsSocketUrlWithRenewal(
  base: string, token: string, renew: () => Promise<string | null>, request: typeof fetch = fetch,
): Promise<string> {
  try { return await requestOperationsSocketUrl(base, token, request) }
  catch (error) {
    if (!(error instanceof OperationsTicketError) || ![400, 401].includes(error.status)) throw error
    const refreshed = await renew()
    if (!refreshed) throw error
    return requestOperationsSocketUrl(base, refreshed, request)
  }
}
/** The full bearer credential travels only in an HTTP Authorization header.
 * Each connection or reconnect obtains a new one-use Operations hub ticket.
 */
export async function requestOperationsSocketUrl(
  base: string,
  accessToken: string,
  request: typeof fetch = fetch,
): Promise<string> {
  const response = await request(new URL('/api/operations/realtime/ticket', base), {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  })
  if (!response.ok) throw new OperationsTicketError(response.status)
  const result = await response.json() as { ticket?: unknown }
  if (typeof result.ticket !== 'string' || !/^[A-F0-9]{64}$/.test(result.ticket))
    throw new Error('Invalid Operations realtime ticket.')
  const url = new URL('/hubs/operations', base)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('ticket', result.ticket)
  return url.toString()
}
