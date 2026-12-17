export type OperationalIdtraCandidate = { id: string; idtra: string; modalityCode: string; version: number }
type RateBinding = { operationalIdtraOverride?: boolean; operationalIdtraCaseId?: string | null }
type LinkResult = { status: string; duplicate: boolean; requestId?: string }

export async function executeOperationalIdtraChange(
  target: OperationalIdtraCandidate | null,
  readCurrent: () => Promise<OperationalIdtraCandidate[]>,
  readPricing: () => Promise<RateBinding>,
  send: (candidate: OperationalIdtraCandidate, previousId: string | undefined, unlink: boolean) => Promise<LinkResult>,
  delay: () => Promise<void>,
): Promise<LinkResult> {
  const previous = await readCurrent()
  if (previous.length > 1) throw new Error('La QUO tiene múltiples vínculos operativos; seleccione la relación individual mediante el flujo autorizado.')
  if (!target && !previous.length) return { status: 'ACCEPTED', duplicate: true }
  const selected = target ?? previous[0]!
  const result = await send(selected, previous[0]?.id, !target)
  if (result.status === 'ACCEPTED') return result
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await delay()
    const [updated, actual] = await Promise.all([readPricing(), readCurrent()])
    if (updated.operationalIdtraOverride &&
        (updated.operationalIdtraCaseId ?? null) === (target?.id ?? null) &&
        (target ? actual.length === 1 && actual[0]?.id === target.id : actual.length === 0)) return result
  }
  throw new Error('El cambio está en proceso o no fue confirmado por ambos servicios. Verifique la QUO antes de reintentar.')
}
