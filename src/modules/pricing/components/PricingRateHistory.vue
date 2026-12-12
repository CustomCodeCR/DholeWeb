<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ChevronDown, History, MessageSquareText, PencilLine, ShieldCheck, UserRound } from 'lucide-vue-next'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { useModalStore } from '@/core/stores/modalStore'
import PricingExpiredRateApprovalModal from './PricingExpiredRateApprovalModal.vue'
import { PricingService } from '@/core/services/pricingService'
import type { RateRevisionDto } from '@/core/interfaces/pricing'
import PricingRateRevisionViewer from './PricingRateRevisionViewer.vue'
import { AuditLogsService } from '@/core/services/auditLogsService'
import { useAuthStore } from '@/core/stores/authStore'
import { AUDITLOGS_SCOPES } from '@/core/auth/scopes'
import type { AuditEventDto } from '@/core/interfaces/auditLogs'

type JsonRecord = Record<string, unknown>

interface HistoryGroup {
  id: string
  root: AuditEventDto
  details: AuditEventDto[]
  previousRevision: RateRevisionDto | null
}

interface FieldChange {
  field: string
  label: string
  before: unknown
  after: unknown
}

const props = defineProps<{ rateId: string }>()
const modal = useModalStore()
const auth = useAuthStore()
const canHistory = computed(() => auth.hasScope(AUDITLOGS_SCOPES.pricingRateHistory.view) && auth.hasScope('pricing.rate.view'))
let historySerial = 0
function openExpiryHistory() {
  modal.open({
    title: 'Historial de vencimientos y autorizaciones',
    component: PricingExpiredRateApprovalModal,
    size: 'lg', surface: 'solid',
    props: { rateId: props.rateId, mode: 'history' },
  })
}

const loading = ref(false)
const error = ref('')
const events = ref<AuditEventDto[]>([])
const revisions = ref<RateRevisionDto[]>([])
const revisionsUnavailable = ref(false)
const expandedEventIds = ref<Set<string>>(new Set())

function onEventToggle(eventId: string, event: Event) {
  const element = event.currentTarget
  if (!(element instanceof HTMLDetailsElement)) return
  const next = new Set(expandedEventIds.value)
  if (element.open) next.add(eventId)
  else next.delete(eventId)
  expandedEventIds.value = next
}

const fieldLabels: Record<string, string> = {
  RateName: 'Nombre de tarifa',
  RevisionNumber: 'Revisión',
  AgentName: 'Agente',
  CarrierName: 'Naviera / proveedor',
  PolName: 'POL',
  PoeName: 'POE',
  PodName: 'POD',
  ContainerTypeName: 'Equipo',
  ContainerQuantity: 'Cantidad de equipo',
  ShipmentMode: 'Modalidad',
  TotalPackages: 'Bultos',
  TotalPallets: 'Pallets',
  TotalWeightKg: 'Peso (kg)',
  TotalVolumeCbm: 'Volumen (CBM)',
  KgPerCbm: 'Kg por CBM',
  ChargeableQuantity: 'Cantidad cobrable',
  IncotermName: 'Incoterm',
  PickupAddress: 'Dirección de recolección',
  CurrencyName: 'Moneda',
  ExchangeRateApplied: 'Tipo de cambio aplicado',
  FreeDays: 'Días libres',
  ValidFrom: 'Vigencia desde',
  ValidTo: 'Vigencia hasta',
  ClientName: 'Cliente',
  ExecutiveName: 'Ejecutivo',
  IdtraNumber: 'IDTRA',
  QuoNumber: 'QUO',
  Includes: 'Incluye',
  SubjectTo: 'Sujeto a',
  Excludes: 'No incluye',
  TransitTime: 'Tiempo de tránsito',
  RateType: 'Tipo de tarifa',
  OperationType: 'Tipo de operación',
  UseAllInPresentation: 'Presentación ALL IN',
  Services: 'Servicios',
  TotalCostAmount: 'Costo total',
  TotalSaleAmount: 'Venta total',
  TotalUtilityAmount: 'Utilidad total',
  MarginPercentage: 'Margen',
  RequiredApproval: 'Requiere aprobación',
  Status: 'Estado',
  Containers: 'Contenedores',
  FinalBackupStorageIds: 'Respaldos finales',
  Name: 'Rubro',
  CostDetailType: 'Tipo de rubro',
  CostType: 'Tipo de costo',
  ChargeBasis: 'Base de cobro',
  CurrencyCode: 'Moneda',
  CostAmount: 'Costo unitario',
  SaleAmount: 'Venta unitaria',
  UtilityAmount: 'Utilidad unitaria',
  Quantity: 'Cantidad',
  Notes: 'Notas',
  ApplyDestinationTax: 'Aplica IVA destino',
  DestinationTaxRate: 'Tasa IVA destino',
  DestinationTaxAmount: 'IVA destino',
  BillToClient: 'Cobrar al cliente',
}

const ignoredHeaderFields = new Set([
  'Id',
  'SourceImportFclRateId',
  'SourceTariffRateId',
  'SourceTariffRevisionNumber',
  'AgentId',
  'AgentCode',
  'CarrierId',
  'CarrierCode',
  'PolId',
  'PolCode',
  'PoeId',
  'PoeCode',
  'PodId',
  'PodCode',
  'ContainerTypeId',
  'ContainerTypeCode',
  'IncotermId',
  'IncotermCode',
  'WarehouseId',
  'CurrencyId',
  'CurrencyCode',
  'ExchangeRateCapturedAtUtc',
  'ExchangeRateSource',
  'ExchangeRateManualOverride',
  'CargoLinesJson',
  'RateDetails',
].map((field) => field.toLowerCase()))

const ignoredDetailFields = new Set(['Id', 'RateHeaderId', 'CostId'].map((field) => field.toLowerCase()))

function parseRecord(value?: string | null): JsonRecord {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as JsonRecord
      : {}
  } catch {
    return {}
  }
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function humanize(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim()
}

function labelFor(field: string): string {
  const canonical = field ? field.charAt(0).toUpperCase() + field.slice(1) : field
  return fieldLabels[field] || fieldLabels[canonical] || humanize(field)
}

function diffRecords(before: JsonRecord, after: JsonRecord, ignored: Set<string>): FieldChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys]
    .filter((field) => !ignored.has(field.toLowerCase()))
    .filter((field) => !sameValue(before[field], after[field]))
    .map((field) => ({
      field,
      label: labelFor(field),
      before: before[field],
      after: after[field],
    }))
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? value.toLocaleString('es-CR')
      : value.toLocaleString('es-CR', { maximumFractionDigits: 4 })
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '—'
    return value.map((item) => {
      if (item && typeof item === 'object') {
        const record = item as JsonRecord
        const name = record.ContainerTypeName ?? record.containerTypeName
          ?? record.ServiceName ?? record.serviceName
          ?? record.Name ?? record.name
        const quantity = record.Quantity ?? record.quantity
        if (name) return quantity ? `${quantity} × ${name}` : String(name)
      }
      return typeof item === 'object' ? JSON.stringify(item) : String(item)
    }).join(', ')
  }
  if (typeof value === 'object') return JSON.stringify(value)
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) return date.toLocaleString('es-CR')
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString('es-CR')
  }
  return text
}

function actor(event: AuditEventDto): string {
  return event.userName || event.userId || 'Sistema'
}

function actionLabel(event: AuditEventDto): string {
  const action = (event.action || '').toLowerCase()
  if (action === 'approved') return 'Aprobó'
  if (action === 'rejected') return 'Rechazó'
  if (action === 'created') return 'Creó'
  if (action === 'updated') return 'Modificó'
  return humanize(action || 'Evento')
}

function actionVariant(event: AuditEventDto): 'success' | 'danger' | 'primary' | 'neutral' {
  const action = (event.action || '').toLowerCase()
  if (action === 'approved') return 'success'
  if (action === 'rejected') return 'danger'
  if (action === 'updated') return 'primary'
  return 'neutral'
}

function editReason(event: AuditEventDto): string {
  const payload = parseRecord(event.payloadJson)
  const value = payload.UpdateReason ?? payload.updateReason ?? payload.Reason ?? payload.reason
  return typeof value === 'string' ? value.trim() : ''
}

function headerChanges(event: AuditEventDto): FieldChange[] {
  return diffRecords(parseRecord(event.beforeJson), parseRecord(event.afterJson), ignoredHeaderFields)
}

function detailName(event: AuditEventDto): string {
  const after = parseRecord(event.afterJson)
  const before = parseRecord(event.beforeJson)
  return String(after.Name ?? after.name ?? before.Name ?? before.name ?? 'Rubro de tarifa')
}

function detailChanges(event: AuditEventDto): FieldChange[] {
  return diffRecords(parseRecord(event.beforeJson), parseRecord(event.afterJson), ignoredDetailFields)
}

function detailAction(event: AuditEventDto): string {
  const action = (event.action || '').toLowerCase()
  if (action === 'added') return 'Agregó'
  if (action === 'removed') return 'Eliminó'
  return 'Modificó'
}

function occurredAt(event: AuditEventDto): string {
  const date = new Date(event.occurredAt)
  return Number.isNaN(date.getTime()) ? event.occurredAt : date.toLocaleString('es-CR')
}

const history = computed<HistoryGroup[]>(() => {
  const detailEventsByCorrelation = new Map<string, AuditEventDto[]>()
  for (const event of events.value.filter((item) => item.entityType === 'RateDetail')) {
    const key = event.correlationId || event.id
    const bucket = detailEventsByCorrelation.get(key) ?? []
    bucket.push(event)
    detailEventsByCorrelation.set(key, bucket)
  }

  return events.value
    .filter((event) => event.entityType === 'RateHeader')
    .filter((event) => ['updated', 'approved', 'rejected', 'created'].includes((event.action || '').toLowerCase()))
    .map((root) => {
      const action = (root.action || '').toLowerCase()
      const details = action === 'updated' || action === 'created'
        ? detailEventsByCorrelation.get(root.correlationId || root.id) ?? []
        : []

      return {
        id: root.id,
        root,
        details,
        previousRevision: revisionBeforeEdit(root),
      }
    })
    .sort((a, b) => new Date(b.root.occurredAt).getTime() - new Date(a.root.occurredAt).getTime())
})

/**
 * En Pricing se guarda una revisión inmutable ANTES de cada UpdateRate.
 * Se enlaza por RevisionNumber de BeforeJson (no por fechas ni por orden,
 * porque una aprobación puede ocurrir entre dos modificaciones).
 */
function revisionBeforeEdit(event: AuditEventDto): RateRevisionDto | null {
  if (event.action?.toLowerCase() !== 'updated') return null
  const before = parseRecord(event.beforeJson)
  const revisionNumber = Number(before.RevisionNumber ?? before.revisionNumber)
  if (!Number.isInteger(revisionNumber) || revisionNumber < 1) return null

  const revision = revisions.value.find((item) => item.revisionNumber === revisionNumber)
  if (!revision?.snapshotJson) return null

  const snapshot = parseRecord(revision.snapshotJson)
  if (!Object.keys(snapshot).length) return null
  // No enlazar una copia ajena si el servidor devuelve una revisión inesperada.
  if (String(snapshot.RevisionNumber ?? snapshot.revisionNumber ?? '') !== String(revisionNumber)) return null
  const previousRateId = String(before.Id ?? before.id ?? '')
  const snapshotRateId = String(snapshot.Id ?? snapshot.id ?? '')
  if (previousRateId && snapshotRateId && previousRateId.toLowerCase() !== snapshotRateId.toLowerCase()) return null
  return revision
}

async function loadHistory() {
  const serial = ++historySerial
  if (!props.rateId || !canHistory.value) { events.value = []; revisions.value = []; loading.value = false; return }
  try {
    loading.value = true
    error.value = ''
    // Si falla Pricing, el detalle de auditoría continúa funcionando sin
    // presentar una versión actual como si fuera la cotización anterior.
    const rateId = props.rateId
    const [auditEvents, revisionItems] = await Promise.all([
      AuditLogsService.getPricingRateHistory(rateId),
      PricingService.getRateRevisions(rateId).catch((cause) => {
        console.error('[PricingRateHistory] Could not load historical snapshots.', cause)
        return null
      }),
    ])
    if (serial !== historySerial || props.rateId !== rateId || !canHistory.value) return
    events.value = auditEvents
    revisions.value = revisionItems ?? []
    revisionsUnavailable.value = revisionItems === null
  } catch (cause) {
    if (serial !== historySerial) return
    console.error('[PricingRateHistory] Could not load quotation history.', cause)
    error.value = 'No se pudo cargar el historial de esta cotización.'
    events.value = []
    revisions.value = []
  } finally {
    if (serial === historySerial) loading.value = false
  }
}

watch(() => props.rateId, loadHistory)
watch(canHistory, allowed => { if (!allowed) { ++historySerial; events.value = []; revisions.value = []; expandedEventIds.value = new Set(); loading.value = false; error.value = '' } else void loadHistory() })
onMounted(loadHistory)
</script>

<template>
  <details class="group mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
    <summary class="flex cursor-pointer list-none items-start justify-between gap-4">
      <div class="flex min-w-0 items-start gap-3">
        <div class="rounded-xl bg-[var(--dh-primary-soft)] p-2 text-[var(--dh-primary)]">
          <History class="h-5 w-5" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-black">Historial de la cotización</h3>
            <span
              v-if="!loading && !error && history.length"
              class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--dh-text-muted)]"
            >
              {{ history.length }}
            </span>
          </div>
          <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
            Vea cada cotización anterior completa como en la pantalla 9, con sus líneas y totales. Las diferencias quedan disponibles por separado.
          </p>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2 pt-1 text-[var(--dh-text-muted)]">
        <span class="hidden text-[10px] font-black uppercase tracking-[0.1em] sm:inline">
          Mostrar / ocultar
        </span>
        <ChevronDown class="h-4 w-4 transition-transform duration-200 group-open:rotate-180" />
      </div>
    </summary>

    <div class="mt-4">
      <DhButton variant="secondary" size="sm" label="Historial de vencimientos y autorizaciones" @click="openExpiryHistory" />
    </div>
    <p v-if="!canHistory" class="mt-4 text-xs font-semibold text-[var(--dh-text-muted)]">No tienes permiso para consultar el historial de auditoría de esta cotización.</p>
    <p v-else-if="loading" class="mt-4 text-xs font-bold text-[var(--dh-text-muted)]">Cargando historial…</p>
    <p v-else-if="error" class="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-300">{{ error }}</p>
    <p v-else-if="history.length === 0" class="mt-4 text-xs font-bold text-[var(--dh-text-muted)]">Todavía no hay aprobaciones o modificaciones auditadas para esta cotización.</p>

    <div v-else class="mt-4 space-y-2">
      <details
        v-for="entry in history"
        :key="entry.id"
        class="group rounded-xl border border-[var(--dh-border)] bg-[var(--dh-bg)] px-3 py-3"
        @toggle="onEventToggle(entry.id, $event)"
      >
        <summary class="cursor-pointer list-none">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-2">
              <ShieldCheck v-if="entry.root.action === 'approved'" class="h-4 w-4 shrink-0 text-emerald-500" />
              <PencilLine v-else class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
              <DhBadge :label="actionLabel(entry.root)" :variant="actionVariant(entry.root)" />
              <div class="min-w-0">
                <p class="truncate text-xs font-black">{{ actor(entry.root) }}</p>
                <p class="text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ occurredAt(entry.root) }}</p>
              </div>
            </div>
            <span class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Ver detalle</span>
          </div>

          <div v-if="editReason(entry.root)" class="mt-3 flex gap-2 rounded-lg border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2">
            <MessageSquareText class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
            <div>
              <p class="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Motivo / mensaje</p>
              <p class="mt-0.5 whitespace-pre-wrap text-xs font-bold">{{ editReason(entry.root) }}</p>
            </div>
          </div>
        </summary>

        <div class="mt-4 space-y-4 border-t border-[var(--dh-border)] pt-4">
          <section
            v-if="entry.previousRevision"
            class="space-y-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 sm:p-5"
          >
            <div class="border-b border-[var(--dh-border)] pb-3">
              <h4 class="text-sm font-black">Pantalla 9 histórica · Cotización antes de modificar</h4>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                Versión {{ entry.previousRevision.revisionNumber }} guardada antes de esta modificación.
                Es una copia de solo lectura: no contiene cambios posteriores.
              </p>
            </div>
            <PricingRateRevisionViewer v-if="expandedEventIds.has(entry.id)" :revision="entry.previousRevision" />
          </section>
          <p
            v-else-if="entry.root.action?.toLowerCase() === 'updated'"
            class="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
          >
            No hay una instantánea completa disponible para esta modificación.
            Se muestran abajo los valores anteriores que sí quedaron registrados en auditoría.
            {{ revisionsUnavailable ? 'No se pudieron consultar las revisiones guardadas.' : '' }}
          </p>
          <details v-if="headerChanges(entry.root).length || entry.details.length" class="rounded-xl border border-[var(--dh-border)] p-3">
            <summary class="cursor-pointer text-xs font-black">Ver diferencias de esta modificación (antes → después)</summary>
            <div class="mt-3 space-y-3">
          <section v-if="headerChanges(entry.root).length">
            <h4 class="mb-2 flex items-center gap-2 text-xs font-black"><UserRound class="h-4 w-4" />Cambios generales</h4>
            <div class="space-y-2">
              <div
                v-for="change in headerChanges(entry.root)"
                :key="change.field"
                class="grid gap-1 rounded-lg border border-[var(--dh-border)] px-3 py-2 text-xs md:grid-cols-[180px_1fr_24px_1fr]"
              >
                <strong>{{ change.label }}</strong>
                <span class="break-words text-[var(--dh-text-muted)]">{{ formatValue(change.before) }}</span>
                <span class="hidden text-center font-black md:block">→</span>
                <span class="break-words font-bold">{{ formatValue(change.after) }}</span>
              </div>
            </div>
          </section>

          <section v-if="entry.details.length">
            <h4 class="mb-2 text-xs font-black">Cambios en rubros / cargos</h4>
            <div class="space-y-2">
              <article v-for="detail in entry.details" :key="detail.id" class="rounded-lg border border-[var(--dh-border)] p-3">
                <div class="flex flex-wrap items-center gap-2 text-xs">
                  <DhBadge :label="detailAction(detail)" variant="neutral" />
                  <strong>{{ detailName(detail) }}</strong>
                </div>
                <div v-if="detailChanges(detail).length" class="mt-2 space-y-1.5">
                  <div v-for="change in detailChanges(detail)" :key="change.field" class="grid gap-1 text-[11px] md:grid-cols-[150px_1fr_24px_1fr]">
                    <span class="font-black">{{ change.label }}</span>
                    <span class="break-words text-[var(--dh-text-muted)]">{{ formatValue(change.before) }}</span>
                    <span class="hidden text-center font-black md:block">→</span>
                    <span class="break-words font-bold">{{ formatValue(change.after) }}</span>
                  </div>
                </div>
              </article>
            </div>
          </section>

            </div>
          </details>
          <p v-if="!entry.previousRevision && !headerChanges(entry.root).length && !entry.details.length" class="text-xs font-semibold text-[var(--dh-text-muted)]">
            El evento quedó auditado sin diferencias de campos adicionales.
          </p>
        </div>
      </details>
    </div>
  </details>
</template>
