<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { ApiError } from '@/core/api/apiErrorHandler'
import { routingReviewMessage } from '../utils/routingContract'
import { operationsLabel } from '../utils/caseOverview'
import { openingFieldLabel, openingStatusLabel, openingStatusVariant } from '../utils/openingFieldValidation'
import { computed, ref, watch } from 'vue'
import { UsersRound, Pencil } from 'lucide-vue-next'
import { DhBadge, DhButton, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhTabs } from '@/shared/components/molecules'
import { useAuthStore } from '@/core/stores/authStore'
import { operationsApi, type ValidationPair, type OpeningCompleteness, type CollaborationTask } from '../services/operationsApi'

const toast = useToastStore()

const props = defineProps<{ caseId: string; version?: number; approvalRevision?: number; checklistTasks?: CollaborationTask[] }>()
const emit = defineEmits<{ updated: []; approved: [assigned: boolean] }>()
const auth = useAuthStore()
const canAssign = computed(() => pair.value?.canAssign === true)
const pair = ref<ValidationPair | null>(null)
const completeness = ref<OpeningCompleteness | null>(null)
const group = ref('PENDIENTE_BLOQUEANTE')
const originOnly = new Set(['etm','eta','actualWeight','bookingNumber','blNumber','containerNumber'])
const apertureFields = computed(() => (completeness.value?.fields || []).filter(f => f.completionStatus === 'PENDIENTE_BLOQUEANTE' || !originOnly.has(f.fieldCode)))
const groups = computed(() => (['PENDIENTE_BLOQUEANTE','PENDIENTE_PERMITIDO','CONFIRMADO','NO_APLICA'] as const).map(status => ({key:status,label:openingStatusLabel(status) + ' (' + apertureFields.value.filter(f => f.completionStatus === status).length + ')'})))
const visibleFields = computed(() => apertureFields.value.filter(f => f.completionStatus === group.value))
const myPendingReview = computed(() => pair.value?.validators.some(v => v.canReview === true))
const approval = computed(() => pair.value?.approval)
const missingFields = computed(() => approval.value?.missingFields ?? completeness.value?.missingFields ?? [])
const openingRoutingMessage = (reason: string) => routingReviewMessage(reason, reason)
const loadingApproval = ref(false)
const catalogUnavailable = computed(() => approval.value?.reviewReasons?.some(
  reason => reason.split(':')[0] === 'LOCATION_CATALOG_UNAVAILABLE',
))
const busy = ref(false)
const readyToApprove = computed(() => approval.value?.canApprove === true && !busy.value && !loadingApproval.value)
const checklistTitles: Record<string, string> = {
  OPENING_REVIEW: 'Revisar datos y referencias de la apertura',
  OPENING_2027_INITIAL_DOCS: 'Validar documentación inicial del trámite',
  OPENING_2027_DIGITAL_FILE: 'Crear y verificar expediente digital del IDTRA',
  TEAM_NOT_ASSIGNED: 'Asignar equipo de Aperturas',
  OPENING_CHECKLIST_INITIALIZATION_REQUIRED: 'Verificar la configuración del checklist de Aperturas',
}
const checklistReason = (code: string) =>
  props.checklistTasks?.find(task => task.caseStageId === pair.value?.stage.id &&
    (task.id === code || task.ruleCode === code))?.title ||
  checklistTitles[code] || (code.startsWith('SERVICE:') ? 'Revisar servicio contratado · ' + code.slice(8) :
    'Completa la actividad pendiente en el checklist de Aperturas (' + code + ').')
const approvalMessages = computed(() => {
  const current = approval.value
  const messages = []
  if (busy.value) messages.push('Hay una decisión o asignación de Aperturas en curso.')
  if (loadingApproval.value) return [...messages, 'Consultando el catálogo de ubicaciones y los requisitos de aprobación.']
  if (!current) return [...messages, 'No se pudo consultar la elegibilidad para este revisor.']
  messages.push(...current.missingFields.map(openingFieldLabel), ...current.pendingCodes.map(checklistReason),
    ...(current.reviewReasons || []).map(openingRoutingMessage))
  if (current.blocker && !['APERTURE_MISSING_REQUIRED_FIELDS', 'OPERATIONS_STAGE_CHECKLIST_INCOMPLETE'].includes(current.blocker) &&
    !(current.blocker === 'ROUTING_PLAN_REVIEW_REQUIRED' && current.reviewReasons?.length))
    messages.push(blockerMessage(current.blocker))
  return [...new Set(messages)]
})
const reviewBlockedMessage = computed(() => {
  if (!pair.value || myPendingReview.value) return ''
  switch (pair.value.reviewBlockedReason) {
    case 'REVIEW_SCOPE_REQUIRED': return 'Tu usuario no tiene permiso para aprobar aperturas.'
    case 'REVIEW_NOT_OPEN': return 'La etapa todavía no está habilitada para revisión.'
    case 'REVIEW_NOT_ASSIGNED': return 'La apertura espera la asignación de un revisor autorizado.'
    default: return 'La validación corresponde a otro revisor. Solicita al responsable o a un supervisor autorizado que la apruebe.'
  }
})
const error = ref('')
const comment = ref('')
let sequence = 0
async function load() {
  const current = ++sequence
  loadingApproval.value = true
  error.value = ''
  const id = props.caseId
  void operationsApi.openingCompleteness(id).then(fields => {
    if (sequence === current) completeness.value = fields
  }).catch(() => {})
  try {
    const next = await operationsApi.validations(id)
    if (sequence === current) pair.value = next
  } catch (cause) {
    if (sequence === current) {
      pair.value = null
      error.value = cause instanceof ApiError && cause.code === 'APERTURE_REVIEW_STAGE_NOT_FOUND'
        ? 'No existe una etapa de Aperturas en este expediente. Solicita su revisión al responsable de asignaciones.'
        : cause instanceof Error ? cause.message : 'No se pudo obtener la validación.'
    }
  } finally {
    if (sequence === current) loadingApproval.value = false
  }
}
watch([() => props.caseId, () => auth.userId, () => auth.sessionId], () => {
  pair.value = null; completeness.value = null; comment.value = ''; void load()
}, { immediate: true })
watch([() => props.version, () => props.approvalRevision], () => { void load() })
async function assign() {
  if (!canAssign.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await operationsApi.assign(props.caseId)
    toast.success(toastText('actions.validationAssigned'))
    await load()
    emit('updated')
  } catch (cause) {
    toast.backendError(cause, undefined, toastText('actions.apertureAssignFailed'))
    error.value = cause instanceof Error ? cause.message : 'No se pudo asignar la validación.'
  } finally { busy.value = false }
}
async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
  if (!pair.value?.validators.some(v => v.id === id && v.canReview === true) || busy.value) return
  if (decision === 'APPROVED' && !readyToApprove.value) {
    error.value = approvalMessages.value.join(' ')
    return
  }
  if (decision === 'REJECTED' && (approval.value?.canRequestChanges === false || !comment.value.trim())) {
    error.value = 'Debe indicar el motivo de devolución.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const result = await operationsApi.decide(props.caseId, id, decision, comment.value.trim(), pair.value?.caseVersion)
    comment.value = ''
    if (decision === 'APPROVED') {
      if (result.status !== 'APPROVED' && result.approved !== true) throw new Error('El servidor no confirmó la aprobación.')
      ++sequence
      pair.value = null
      toast.success(toastText('actions.openingApproved'))
      emit('approved', result.assigned === true)
      return
    }
    toast.success(toastText('actions.openingReturned'))
    await load()
    emit('updated')
  } catch (cause) {
    const message = decisionError(cause)
    if (cause instanceof ApiError && cause.status === 409) {
      await load()
      emit('updated')
    }
    error.value = message
    toast.backendError(cause, message, toastText('actions.apertureDecisionFailed'))
  } finally { busy.value = false }
}
function decisionError(cause: unknown): string {
  if (!(cause instanceof ApiError)) return 'No se pudo registrar la decisión.'
  const details = cause.data as { reviewReasons?: unknown; missingFields?: unknown; pendingCodes?: unknown } | null
  const reasons = details?.reviewReasons
  if (Array.isArray(reasons) && reasons.length)
    return reasons.filter((reason): reason is string => typeof reason === 'string').map(openingRoutingMessage).join(' ')
  const fields = details?.missingFields
  if (Array.isArray(fields) && fields.length)
    return 'Completa los siguientes datos en Aperturas. ' +
      fields.filter((field): field is string => typeof field === 'string').map(openingFieldLabel).join(', ')
  if (Array.isArray(details?.pendingCodes) && details.pendingCodes.length)
    return details.pendingCodes.filter((code): code is string => typeof code === 'string').map(checklistReason).join(' ')
  return cause.status === 403 ? 'Tu usuario no tiene permiso para registrar esta decisión.' : blockerMessage(cause.code)
}
function blockerMessage(code?: string): string {
  switch (code?.split(':')[0]) {
    case 'OPERATIONS_CASE_VERSION_CONFLICT': return 'El expediente cambió. Se actualizaron los requisitos para que puedas confirmar la decisión vigente.'
    case 'APERTURE_CATALOG_INVALID': return 'Corrige los campos indicados usando los registros vigentes del catálogo.'
    case 'OPERATIONS_STAGE_CHECKLIST_INCOMPLETE': return 'Hay requisitos pendientes en el checklist de Aperturas.'
    case 'ROUTING_PLAN_REVIEW_REQUIRED': return 'Revisa las ubicaciones, la conexión y el equipo receptor antes de transferir.'
    case 'ROUTING_TEAM_REVIEW_REQUIRED': return 'La cobertura del equipo receptor requiere revisión.'
    case 'ROUTING_LEGACY_PROGRESS_REVIEW_REQUIRED':
    case 'ROUTING_LEGACY_ASSIGNMENT_REVIEW_REQUIRED': return 'Revisa las asignaciones y el avance registrados en este expediente antes de transferir.'
    case 'ROUTING_FUTURE_STAGE_EVIDENCE': return 'Solicita a un supervisor que revise la evidencia de la etapa prevista antes de transferir.'
    case 'CONFIG_NOT_CONFIGURED':
    case 'CONFIG_INVALID_CONTRACT':
    case 'AUTHORIZATION_REQUIRED':
    case 'CONFIG_UNAVAILABLE':
    case 'CONFIG_TIMEOUT': return 'El catálogo no está disponible. Vuelve a cargar el expediente y reintenta.'
    default: return 'No se pudo verificar la aprobación. Reintenta la consulta' + (code ? ' (' + code + ').' : '.')
  }
}
function label(status: string) { return operationsLabel(status) }
</script>

<template>
  <section class="dh-operational-timeline" aria-label="Validación de Aperturas">
    <div v-if="pair && completeness" class="dh-timeline-heading" data-timeline-category="services" tabindex="-1">
      <span class="dh-timeline-number">01</span><h2 class="text-base font-bold">Revisión de datos y servicios</h2>
    </div>
    <p v-if="error" role="alert" class="mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{{ error }}</p>
    <DhButton v-if="(error && !pair) || catalogUnavailable" size="sm" label="Reintentar consulta" :loading="loadingApproval" @click="load" />
    <p v-if="loadingApproval && !pair" role="status" class="text-sm text-[var(--dh-text-muted)]">Consultando el catálogo de ubicaciones y los requisitos de aprobación.</p>
    <div v-if="pair" class="contents">
      <DhCard v-if="completeness" padding="sm" class="min-w-0 space-y-2" aria-live="polite">
        <p class="text-sm font-bold">Estados individuales de validación</p>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <DhBadge :variant="missingFields.length ? 'danger' : 'success'">{{ missingFields.length ? missingFields.length + ' campos bloqueantes' : 'Campos obligatorios completos' }}</DhBadge>
          <RouterLink v-if="pair.canEditOpening === true" :to="{ name: 'operations-case-edit', params: { id: caseId } }"><DhButton size="sm" :icon="Pencil"  :label="readyToApprove ? 'Modificar datos de apertura' : 'Completar datos de apertura'" /></RouterLink>
        </div>
        <DhTabs v-model="group" :items="groups" aria-label="Estados de validación de Aperturas" />
        <div class="max-h-64 overflow-y-auto space-y-2">
        <div v-for="field in visibleFields" :key="field.fieldCode" class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2">
          <span class="text-xs font-medium">{{ openingFieldLabel(field.fieldCode) }}</span>
          <DhBadge :variant="openingStatusVariant(field.completionStatus)">{{ openingStatusLabel(field.completionStatus) }}</DhBadge>
        </div>
        <p v-if="!visibleFields.length" class="py-2 text-xs text-[var(--dh-text-muted)]">No hay campos en este estado.</p>
        </div>
      </DhCard>
      <div class="dh-timeline-heading" data-timeline-category="opening" tabindex="-1">
        <span class="dh-timeline-number">{{ completeness ? '02' : '01' }}</span><h2 class="text-base font-bold">Validación de Aperturas</h2>
      </div>
      <DhCard padding="sm" class="min-w-0">
      <p v-if="readyToApprove" class="mb-3 text-sm font-semibold text-[var(--dh-text)]">Apertura lista para transferir.</p>
      <p v-if="myPendingReview" class="mb-3 text-sm font-semibold text-[var(--dh-primary)]">Equipo previsto para recibir · {{ loadingApproval ? 'Calculando' : approval?.receiver?.teamName || 'Pendiente de definición' }}</p>
      <p v-else-if="reviewBlockedMessage" role="status" class="mb-3 text-sm text-[var(--dh-text-muted)]">{{ reviewBlockedMessage }}</p>
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <DhBadge variant="neutral">{{ label(pair.stage.status) }}</DhBadge>
        <DhButton v-if="canAssign && !pair.validators.length && ['PENDING', 'PENDING_VALIDATION'].includes(pair.stage.status)"
          :icon="UsersRound" label="Asignar operativo" :loading="busy" @click="assign" />
      </div>
      <p v-if="!pair.validators.length" class="text-sm text-[var(--dh-text-muted)]">Pendiente de asignar un operativo autorizado.</p>
      <div v-for="validator in pair.validators" :key="validator.id" class="mb-3 space-y-3 rounded-xl border border-[var(--dh-border)] p-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-sm font-bold">Validación de apertura</p>
          <DhBadge :variant="validator.status === 'APPROVED' ? 'success' : validator.status === 'REJECTED' ? 'danger' : 'warning'">{{ label(validator.status) }}</DhBadge>
        </div>
        <p v-if="validator.comment" class="whitespace-pre-wrap text-sm text-[var(--dh-text-soft)]">{{ validator.comment }}</p>
        <div v-if="validator.canReview === true">
          <p v-if="validator.supervisoryReview" class="text-xs text-[var(--dh-text-muted)]">Aprobación supervisora: se auditará tu identidad y se conservará el revisor asignado.</p>
          <DhTextarea v-model="comment" label="Observación de validación" :rows="2" />
          <div class="mt-2 flex flex-wrap gap-2">
            <DhButton size="sm" label="Aprobar apertura y transferir" :disabled="!readyToApprove" :loading="busy || loadingApproval" @click="decide(validator.id, 'APPROVED')" />
            <DhButton size="sm" variant="danger" label="Solicitar cambios" :disabled="busy || approval?.canRequestChanges === false || !comment.trim()" @click="decide(validator.id, 'REJECTED')" />
          </div>
          <ul v-if="!readyToApprove || approval?.warnings?.length" role="status" class="list-disc pl-5 text-sm text-[var(--dh-text-muted)]">
            <li v-for="message in readyToApprove ? [] : approvalMessages" :key="message">{{ message }}</li>
            <li v-for="warning in approval?.warnings" :key="warning">Para completar en Operaciones · {{ openingRoutingMessage(warning) }}</li>
          </ul>
        </div>
      </div>
      </DhCard>
    </div>
  </section>
</template>
