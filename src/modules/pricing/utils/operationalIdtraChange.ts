export type OperationalIdtraCandidate = { id: string; idtra: string; modalityCode: string; version: number; linkPending?: boolean }
type RateBinding = { operationalIdtraOverride?: boolean; operationalIdtraCaseId?: string | null }
type LinkResult = { status: string; duplicate: boolean; requestId?: string }

export async function executeOperationalIdtraChange(
  target: OperationalIdtraCandidate | null,
  readCurrent: () => Promise<OperationalIdtraCandidate[]>,
  readPricing: () => Promise<RateBinding>,
  send: (candidate: OperationalIdtraCandidate, previousId: string | undefined, unlink: boolean) => Promise<LinkResult>,
  delay: () => Promise<void>,
  readRequest?: (requestId: string) => Promise<{ status: string; reason?: string | null }>,
): Promise<LinkResult> {
  const previous = await readCurrent()
  if (previous.length > 1) throw new Error('La QUO tiene múltiples vínculos operativos; seleccione la relación individual mediante el flujo autorizado.')
  if (!target && !previous.length) return { status: 'ACCEPTED', duplicate: true }
  if (target && previous[0]?.id === target.id && !previous[0].linkPending) {
    const pricing = await readPricing()
    if (pricing.operationalIdtraOverride && pricing.operationalIdtraCaseId === target.id)
      return { status: 'ACCEPTED', duplicate: true }
  }
  const selected = target ? previous.find(row => row.id === target.id) ?? target : previous[0]!
  const result = await send(selected, previous[0]?.id, !target)
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await delay()
    const [updated, actual, request] = await Promise.all([readPricing(), readCurrent(),
      result.requestId && readRequest ? readRequest(result.requestId) : Promise.resolve(undefined)])
    if (request?.status === 'LINK_REJECTED')
      throw new Error('Pricing rechazó el vínculo solicitado' + (request.reason ? ': ' + request.reason : '. Revise estado comercial, cuenta CRM y modalidad') + '; solicitud ' + result.requestId)
    if (request && !['PENDING_LINK', 'ACCEPTED', 'UNLINK_CONFIRMED'].includes(request.status)) continue
    if (updated.operationalIdtraOverride &&
        (updated.operationalIdtraCaseId ?? null) === (target?.id ?? null) &&
        (target ? actual.length === 1 && actual[0]?.id === target.id && !actual[0]?.linkPending : actual.length === 0)) return result
  }
  throw new Error('El cambio está en proceso o no fue confirmado por ambos servicios. Verifique la QUO antes de reintentar.')
}
