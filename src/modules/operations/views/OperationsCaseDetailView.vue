<script setup lang="ts">
import { pricingIdtraLinkError } from '@/modules/pricing/utils/usePricingIdtraLookup'
import { operationsLookupFailureLabel } from '@/modules/pricing/utils/rateOperationsIdtras'
import { computed, nextTick, toRaw, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useWorkspaceTabsStore } from '@/core/stores/workspaceTabsStore'
import { workspaceTabKey } from '@/core/stores/workspaceTabPolicy'
import {
  ArrowLeft, LockKeyhole, RefreshCw, Pencil, Save, FolderOpen, ClipboardList, Flag,
  FileText, MessageSquareText, Plus, Layers3, Upload, FilePlus, ChevronDown, Check, Ship, Plane, Truck, MapPin, Users, History, Eye, Download, Trash2,
} from 'lucide-vue-next'
import { DhBadge, DhButton, DhCheckbox, DhInput, DhSelect, DhTextarea, DhMultiSelect, DhTooltip } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhTabs, DhPagination, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader, DhModal } from '@/shared/components/organisms'
import { consolidationItineraryApi, consolidationItinerariesForModality, itineraryOptionLabel, type ScheduleRow, type RoadManifestPreparation, type RoadManifestPreparationRow } from '../services/consolidationItineraryApi'
import OperationsQuoteFinancialDetail from '../components/OperationsQuoteFinancialDetail.vue'
import { operationsQuoteApi, type OperationsQuoteSummary, type OperationsConsolidation } from '../services/operationsQuoteApi'
import { normalizeToastError } from '@/core/api/toastError'
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { useOperationsCostStore } from '../stores/operationsCostStore'
import { useAuthStore } from '@/core/stores/authStore'
import { NotificationsService } from '@/core/services/notificationsService'
import type { NotificationMessageDto } from '@/core/interfaces/notifications'
import { crmPath, crmRequest } from '@/modules/crm/services/crmApi'
import {
  operationsApi, readOperationsCaseSnapshot, type OperationsCaseDetail, type OperationsCaseWorkspace,
  type OperationsCaseCost, type OperationsSnapshotCost, type OperationsCostCheck, type OperationsCostChecks, type OperationsCommercialConditions, type OperationsCaseTab, type OperationsTabCode, type OperationsCaseTabsV2,
  type OperationsTabLevel, type OperationsAudit, type OperationsUser, type OperationsTeam, type OperationsAssociatedTeams, type OperationsCaseEditContext,
  type CustomerNotificationHistory, type OperationsCollaboration, type CollaborationTask, type CollaborationInstruction, type CollaborationNote, type CollaborationAttachment,
  type OperationsOriginProgress, type SharedConsolidationTransport, type OperationsOriginProfile, type OperationsDocumentsV2, type RoadDocumentDraftSnapshot, type RoadDocumentDraftPayload, type RoadOcrResult, type RoadOcrField, type RoadOcrRow, type OperationsCarrierSyncStatus, type OperationsItinerary, type OperationsItineraryLeg,
  type OperationsOpeningEdit, type OperationsServiceReviewDashboard, type OpeningCompleteness,
  type OperationsDestinationSection, type DestinationCommonWorkspace, type DestinationCommonSection, type DestinationCommonField, type DestinationCommonUnit, type DestinationCommonOptions, type DestinationOption, type OperationsTransitTracking, type TransitTrackingInput,
  type OperationsContact, type OperationsQuoteComparison, type OperationsQuoteComparisonRow,
} from '../services/operationsApi'
import { cargoDocumentKinds, cargoDocumentTableRows, formatCargoDocumentAmount, type CargoDocumentPreparation, type CargoDocumentEnvelope, type CargoDocumentHistory } from '../utils/documentCargoSnapshots'
import { costCategoryLabel, chargeBasisLabel } from '../utils/costCheckPresentation'
import { loadOperationalCostCatalog, type OperationalCostOption } from '../utils/operationalCostCatalog'
import DhDropZone from '@/shared/components/molecules/DhDropZone.vue'
import PricingInlandServiceLocation from '@/modules/pricing/components/PricingInlandServiceLocation.vue'
import OperationsStageTimeline from '../components/OperationsStageTimeline.vue'
import OperationsStageSummary from '../components/OperationsStageSummary.vue'
import OperationsAuditTimeline from '../components/OperationsAuditTimeline.vue'
import OperationsTrackingNumber from '../components/OperationsTrackingNumber.vue'
import OperationsLegAirline from '../components/OperationsLegAirline.vue'
import OperationsAirlineSelect from '../components/OperationsAirlineSelect.vue'
import OperationsCargoDetail from '../components/OperationsCargoDetail.vue'
import { consolidatedCargo, type CargoEdit, type CargoSnapshot } from '../utils/cargoDetail'
import OperationsApertureValidationPanel from '../components/OperationsApertureValidationPanel.vue'
import { formatCaseLastUpdate } from '../utils/caseLastUpdate'
import { useOperationsCaseRealtime, useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { isDirectAirDocumentCheck, useDynamicRouting } from '../composables/useDynamicRouting'
import { originPlanningFailure, originPlanningFeedback } from '../utils/originPlanningFeedback'
import { orderedRoutingStages, routingAssignmentPendingMessage, routingReviewMessage, routingTransferReason, type RoutingStage } from '../utils/routingContract'
import { operationsChecklistProgress, isPendingOperationsTask, collaborationTaskTeam, assignedChecklistTeams, documentationReferencePlans, effectiveOperationsStatus, operationsStageState, operationsLabel, summaryMeasure, commercialComparisonCounts, isOperationsCaseOnHold, summaryLifecycleSteps, summaryDepartmentLabel, nextSummaryMilestone, summaryRoutePoints, summaryOperationLabel, summaryLocationLabels, isActiveChecklistStage, workspaceResponsibility, managementStatusChoices, MANAGEMENT_VALIDATION_CODE, isOwnManagementRevision } from '../utils/caseOverview'
import { checklistPhaseGroups, checklistDisplayTitle, destinationTimelineCategory, destinationTimelineGroups, operationalTimelinePhases, orderDestinationFormPhases } from '../utils/departmentChecklistGroups'
import { resolveOperationalCatalogIdentity } from '../utils/operationalCatalogIdentity'
import { openingFieldLabel, openingStatusLabel, openingStatusVariant } from '../utils/openingFieldValidation'
import { buildOriginPlanningPatch, requiresOriginPickupValidation } from '../utils/originPlanningPatch'
import { ApiError, getApiErrorMessage } from '@/core/api/apiErrorHandler'
import { openingChecklistError } from '../utils/openingFieldValidation'
import { activeCommercialReview, submitCommercialReview } from '../utils/commercialReviewSubmission'
import { OPERATIONS_CONFIG_SCOPES, SRM_CONFIG_SCOPES, OPERATIONS_SCOPES } from '@/core/auth/scopes'
import { SrmApi } from '@/modules/srm/services/srmApi'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { buildOriginDetailsPatch, openingEquipmentTypes, hydrateOriginDetails, hydrateSharedOriginDetails, sharedOperationalCase, originRouteSeed, originShipmentSeed, originShipmentOptions, originTransportOptions, originFieldGroups, originPartyRoles, originCarrierApplicable, originFieldsConflict, rebaseOriginFields, originVolumeEquivalence, originTransitPreview, originInstantFields, originInstantLocal, originInstantOffset, originInstantWithLocal, originInstantWithOffset, originInstantOffsetOptions, originCutoffLocal, originCutoffValue, type OriginPartyKey, type OriginField } from '../utils/originOperationalFields'
import { packageTypeChoices, originLayoutGroup, originLclPricingDefaults, seedSingleFtlCargoDescription } from '../utils/originOperationalFields'
import { carrierStatusPresentation } from '../utils/carrierStatusPresentation'
import { currentItinerary, destinationSections, destinationFieldGroups, destinationFieldType, destinationFreeDayStatus, formatLegCalendarDate, estimateDraft, buildLegEstimatePatch, hubLegLabel, buildPolCorrectionPayload, buildStandardHubLegs, type PolCorrectionDraft, type LegEstimateDraft } from '../utils/itineraryPresentation'
import { operationalDocumentRows, isLatestOperationalDocumentVersion, operationalDepartmentLabel, mergeQuoteDocumentReferences, roadEvidenceStatus, unifiedDocumentRows, filterDocumentRegistry, currentDocumentRegistryRows, type DocumentRegistryRow, type OperationalDocumentRow } from '../utils/operationalDocumentRows'
import { StorageService } from '@/core/services/storageService'
import StorageFileViewer from '@/modules/storage/components/StorageFileViewer.vue'
import type { StorageFileDescriptor } from '@/core/interfaces/storage'
import { ReportsService } from '@/core/services/reportsService'
import { buildOperationsDocument, documentCaseFields, generatedDocumentDepartment, draftDocumentTypes } from '../utils/operationsDocumentDrafts'
import { formatHouseBillTotal, houseBillChargeText, houseBillSupportsPreparation, houseBillCanPreview, type HouseBillSnapshot, type HouseBillCargoLine, type HouseBillDocumentInputs } from '../utils/operationsHouseBillDraft'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import PricingCrmClientSelect from '@/modules/pricing/components/PricingCrmClientSelect.vue'

import { mergeCommercialOpening, useCommercialLabels, sameRevisionCommercialData, readable, countryLabel, useOpeningDocuments } from '../utils/commercialPresentation'

const route = useRoute()
const router = useRouter()
const workspaceTabs = useWorkspaceTabsStore()
const { openingField, currency, currencyValue, currencyOptions, serviceLabels } = useCommercialLabels()
const supplemental = ref<Record<string, unknown>>({})
const auth = useAuthStore()
const toast = useToastStore()
const hasGranularOperationsScope = (scope: string) => auth.hasScope(scope) || auth.hasRole('SuperAdmin')
const canEditOriginPlanning = computed(() => level('COORDINACION_ORIGEN') === 'EDITABLE' && hasGranularOperationsScope('operations.origin.update') && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.originEditPlanning))
const canEditOriginProgress = computed(() => level('COORDINACION_ORIGEN') === 'EDITABLE' && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.originEditProgress))
const canResolveDestinationProfiles = computed(() => auth.hasScope('operations.case.read') && auth.hasScope(OPERATIONS_CONFIG_SCOPES.destinationProfilesResolve))
const canResolveRouteLocations = computed(() => auth.hasScope('operations.case.read') && auth.hasScope(OPERATIONS_CONFIG_SCOPES.routeLocationsResolve))
const caseId = computed(() => String(route.params.id ?? ''))
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const message = ref('')
const record = ref<OperationsCaseDetail | null>(null)
const urgencySaving = ref(false)
const urgencyFeedback = ref('')
const urgencyError = ref('')
async function toggleUrgency() {
  const current = record.value
  if (!current?.canManageUrgency || urgencySaving.value) return

  const session = auth.sessionId
  const isCurrent = () => record.value?.id === current.id && auth.sessionId === session
  urgencySaving.value = true
  urgencyFeedback.value = ''
  urgencyError.value = ''
  try {
    const saved = await operationsApi.setCaseUrgency(current.id, !current.isUrgent, current.version)
    if (!isCurrent() || !record.value) return
    if (saved.version >= record.value.version) record.value = { ...record.value, ...saved }
    urgencyFeedback.value = saved.isUrgent ? 'El trámite se marcó como urgente.' : 'Se retiró la marca urgente.'
    toast.success(urgencyFeedback.value)
  } catch {
    if (!isCurrent()) return
    urgencyError.value = 'No se pudo cambiar la prioridad. Se consultará la versión vigente.'
    toast.error(urgencyError.value)
    try {
      const detail = await operationsApi.caseDetail(current.id)
      if (isCurrent() && record.value && detail.version >= record.value.version) record.value = detail
    } catch {
      if (isCurrent()) urgencyError.value = 'No se pudo cambiar la prioridad. Actualice el expediente e intente de nuevo.'
    }
  } finally {
    urgencySaving.value = false
  }
}

const cargoBusy = ref(false)
const cargoRefreshKey = ref(0)
const cargoEdit = ref<CargoEdit | null>(null)
const cargoApplied = ref<CargoSnapshot | null>(null)
const documentationEditing = ref(false)
const documentationSaving = ref(false)
const documentationVersion = ref<number | null>(null)
const documentationCargoEditable = ref(false)
let cargoBase: CargoSnapshot | null = null
function cargoUnchanged(latest: CargoSnapshot, base: CargoSnapshot | null) {
  return base !== null && latest.canEdit && JSON.stringify({ ...latest, version: base.version }) === JSON.stringify(base)
}
function rebaseCargoVersion(version: number) {
  if (cargoEdit.value) cargoEdit.value = { ...cargoEdit.value, expectedVersion: version }
  if (cargoApplied.value) cargoApplied.value = { ...cargoApplied.value, version }
}
function applyCargoDraft(edit: CargoEdit, snapshot: CargoSnapshot, base: CargoSnapshot) {
  if (!record.value) return
  cargoBase ??= base
  cargoEdit.value = edit
  cargoApplied.value = snapshot
}
async function applyAndSaveCargo(edit: CargoEdit, snapshot: CargoSnapshot, base: CargoSnapshot, review = false) {
  const caseAtApply = record.value?.id
  const stageAtApply = selectedTab.value
  applyCargoDraft(edit, snapshot, base)
  await nextTick()
  if (record.value?.id !== caseAtApply || selectedTab.value !== stageAtApply ||
      toRaw(cargoEdit.value) !== edit) return
  if (review) await saveReviewCargo()
  else if (selectedTab.value === 'DOCUMENTACION') await saveDocumentationEdit()
  else await finishOriginEditing()
}
function resetCargoDraft() { cargoBase = null; cargoEdit.value = null; cargoApplied.value = null; cargoRefreshKey.value++ }
function cancelDocumentationEdit() {
  if (documentationSaving.value) return
  documentationEditing.value = false
  documentationVersion.value = null
  resetCargoDraft()
  void load(true)
}
async function startDocumentationEdit() {
  if (!record.value || documentationSaving.value || cargoBusy.value) return
  const id = record.value.id, version = record.value.version
  try {
    const snapshot = await operationsApi.cargoDetail(id, 'DOCUMENTACION')
    if (record.value?.id !== id || record.value.version !== version || selectedTab.value !== 'DOCUMENTACION') return
    if (!snapshot.canEdit || snapshot.version !== version) return
    cargoBase = snapshot
    documentationVersion.value = version
    documentationEditing.value = true
  } catch { error.value = 'No se pudo consultar el permiso de edición de mercancías.' }
}
async function refreshDocumentationDraft(): Promise<boolean> {
  const id = caseId.value, actor = auth.userId
  const [{ detail, workspace: work }, cargo] = await Promise.all([
    readOperationsCaseSnapshot(id), operationsApi.cargoDetail(id, 'DOCUMENTACION'),
  ])
  if (caseId.value !== id || auth.userId !== actor || !documentationEditing.value ||
      !record.value || detail.version < record.value.version || cargo.version !== detail.version) return false
  if (detail.version === documentationVersion.value && detail.version === cargoEdit.value?.expectedVersion) return cargo.canEdit
  if (cargoBusy.value) return false
  if (!cargoUnchanged(cargo, cargoBase)) {
    error.value = 'Cambió la mercancía de Documentación. Se conservaron sus cambios locales.'
    return false
  }
  cargoBase = cargo
  rebaseCargoVersion(detail.version)
  documentationVersion.value = detail.version
  record.value = detail
  workspace.value = work
  return true
}

async function saveDocumentationEdit() {
  if (!record.value || !documentationEditing.value || documentationSaving.value || cargoBusy.value || !cargoEdit.value) return
  const id = record.value.id, actor = auth.userId
  documentationSaving.value = true
  try {
    try {
      await operationsApi.saveCargoDetail(id, { ...cargoEdit.value, stage: 'DOCUMENTACION' })
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.code !== 'OPERATIONS_CASE_VERSION_CONFLICT') throw cause
      const version = cargoEdit.value?.expectedVersion
      if (!await refreshDocumentationDraft()) return
      if (caseId.value !== id || auth.userId !== actor || !cargoEdit.value || cargoEdit.value.expectedVersion === version) throw cause
      await operationsApi.saveCargoDetail(id, { ...cargoEdit.value, stage: 'DOCUMENTACION' })
    }
    if (record.value?.id === id && auth.userId === actor) {
      documentationEditing.value = false
      documentationVersion.value = null
      resetCargoDraft()
      toast.success(toastText('actions.cargoSaved'))
      await load(true)
    }
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) {
      const title = toastText('actions.cargoSaveFailed')
      error.value = normalizeToastError(cause, title).message
      toast.backendError(cause, undefined, title)
    }
  }
  finally { documentationSaving.value = false }
}

const completeness = ref<OpeningCompleteness | null>(null)
const completenessError = ref(false)
const completenessGroup = ref('PENDIENTE_PERMITIDO')
const completenessTabs = computed(() => (['PENDIENTE_BLOQUEANTE','PENDIENTE_PERMITIDO','CONFIRMADO','NO_APLICA'] as const).map(status => ({ key: status, label: openingStatusLabel(status) + ' (' + (completeness.value?.fields.filter(field => field.completionStatus === status).length || 0) + ')' })))
const visibleCompleteness = computed(() => (completeness.value?.fields || []).filter(field => field.completionStatus === completenessGroup.value).map(field => ({ ...field, id: field.fieldCode, label: openingFieldLabel(field.fieldCode) })))
watch(completeness, (value, previous) => { if (value?.missingFields.length && !previous?.missingFields.length) completenessGroup.value = 'PENDIENTE_BLOQUEANTE' })
const hasAperturePanel = computed(() => ['DRAFT', 'PENDING_VALIDATION', 'APERTURA_REQUIERE_CAMBIOS'].includes(record.value?.status ?? ''))
const openingData = computed<Record<string, unknown>>(() => {
  try {
    const value = JSON.parse(record.value?.openingDataJson || '{}') as unknown
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (() => {
          const raw = sharedOperationalCase(value as Record<string, unknown>)
          const merged = record.value?.apertureType === 'MANUAL' ? { ...raw } : mergeCommercialOpening(raw, workspace.value?.commercialData, supplemental.value)
          // Quoted measurements are estimates, not proof of real cargo weight.
          const commercialWeight = Number(workspace.value?.commercialData?.weightValue)
          merged.estimatedWeightValue = commercialWeight > 0 ? commercialWeight
            : raw.estimatedWeightValue ?? raw.quotedWeightKg ?? (record.value?.apertureType === 'AUTOMATIC' ? merged.weightValue : undefined)
          merged.estimatedWeightUnit = commercialWeight > 0 ? 'KG' : raw.estimatedWeightUnit ?? (merged.estimatedWeightValue != null ? 'KG' : undefined)
          const cargo = workspace.value?.cargoTotals
          const full = ['FTL', 'FCL'].includes(String(raw.shipmentType || record.value?.modalityCode || '').toUpperCase())
          merged.actualWeightValue = cargo && full ? cargo.grossKg : cargo?.grossKg ?? raw.actualWeightValue
          merged.actualWeightUnit = cargo?.grossKg != null ? 'KG' : cargo && full ? null : raw.actualWeightUnit
          merged.actualWeightKg = cargo && full ? cargo.grossKg : cargo?.grossKg ?? raw.actualWeightKg
          if (cargo && (full || cargo.volumeCbm != null)) {
            merged.volumeValue = cargo.volumeCbm
            merged.volumeUnit = cargo.volumeCbm != null ? 'CBM' : null
          }
          if (cargo) merged.packageCount = cargo.packages
          return merged
        })() : {}
  } catch { return {} }
})
const consolidationName = ref('')
const consolidationRows = ref<OperationsConsolidation[]>([])
const itineraryRows = ref<ScheduleRow[]>([])
const consolidationCatalogError = ref('')
const consolidationCatalogLoading = ref(false)
let consolidationLookup = 0
let consolidationLoadedCase = ''
async function loadConsolidationCatalog() {
  const generation = ++consolidationLookup
  const currentRecord = record.value
  if (consolidationLoadedCase !== currentRecord?.id) {
    consolidationRows.value = []
    itineraryRows.value = []
    consolidationLoadedCase = currentRecord?.id || ''
  }
  consolidationName.value = String(openingData.value.consolidationReference || '')
  consolidationCatalogError.value = ''
  const mode = currentRecord?.modalityCode
  if (!currentRecord || !mode || !['LCL', 'LTL'].includes(mode)) { itineraryRows.value = []; consolidationCatalogLoading.value = false; return }
  const data = openingData.value
  consolidationCatalogLoading.value = true
  try {
    const schedules = await consolidationItinerariesForModality(mode)
    if (generation !== consolidationLookup) return
    itineraryRows.value = schedules
    const linked = schedules.find(row => row.id === String(data.sharedItineraryId || data.consolidationId || ''))
    if (linked) consolidationName.value = linked.name
    if (mode === 'LCL') {
      // Pricing is used only for optional booking/equipment enrichment, never as the selector.
      const rows = await operationsQuoteApi.consolidations(mode).catch(() => [] as OperationsConsolidation[])
      if (generation !== consolidationLookup) return
      consolidationRows.value = rows
    }
    if (mode === 'LCL' && currentRecord.sourceQuoteOptionId) {
      try {
        const quote = await operationsQuoteApi.detail(currentRecord.sourceQuoteOptionId)
        if (generation === consolidationLookup) {
          if (!data.consolidationId && !data.consolidationNumber && !data.consolidationReference) consolidationName.value = quote.consolidationReference || ''
        }
      } catch { /* The quote reference is optional. */ }
    }
  } catch { if (generation === consolidationLookup) consolidationCatalogError.value = 'No se pudieron consultar los itinerarios.' }
  finally { if (generation === consolidationLookup) consolidationCatalogLoading.value = false }
}
watch(() => [record.value?.id, record.value?.sourceQuoteOptionId, record.value?.modalityCode, openingData.value.consolidationId, openingData.value.sharedItineraryId, openingData.value.consolidationNumber, openingData.value.consolidationReference], loadConsolidationCatalog, { immediate: true })
useOperationsDashboardRealtime(() => { if (record.value && ['LCL','LTL'].includes(record.value.modalityCode)) void loadConsolidationCatalog() })
const openingSections = computed(() => {
  const data = openingData.value
  const routeMode = originShipmentSeed(data, record.value?.modalityCode || '')
  const routePoints = summaryRoutePoints(routeMode.transportType, {pol:openingField('pol',data),poe:openingField('poe',data),pod:openingField('pod',data)})
  const hasPodPoint = routePoints.length === 3
  const consolidationType = String(data.consolidationType || (data.consolidationId || data.consolidationNumber ? 'OWN' : ''))
  const sections: Array<{ title: string; rows: Array<{ label: string; key: string }> }> = [
    { title: 'Ruta y transporte', rows: [
      { label: 'Tipo de embarque', key: 'shipmentType' },
      { label: 'Transporte', key: 'transportType' },
      { label: 'Incoterm', key: 'incoterm' },
      { label: 'POL · Salida', key: 'pol' },
      { label: 'POE · Entrada', key: 'poe' },
      { label: 'POD · Destino', key: 'pod' },
      { label: 'ETD', key: 'etm' }, { label: 'ETA', key: 'eta' },
      { label: 'Factura', key: 'invoiceReference' },
      { label: 'Tránsito cotizado', key: 'transitTime' },
      { label: 'Días libres cotizados', key: 'freeDays' }, { label: 'Referencias de QUO', key: 'quoteReferences' },
      { label: 'Válida desde', key: 'validFrom' }, { label: 'Válida hasta', key: 'validTo' },
    ] },
    { title: 'Mercancía', rows: [
      { label: 'Descripción', key: 'cargoDescription' },
      { label: 'CABYS', key: 'cabysCode' },
      { label: 'Naturaleza de carga', key: 'cargoNature' },
      { label: 'IMO', key: 'isImo' },
      { label: 'Estibable', key: 'stackable' },
      { label: 'Sobrepeso', key: 'overweight' },
      { label: 'Bultos', key: 'packageCount' },
      { label: 'Tipo de bulto', key: 'packageType' },
      { label: 'Peso estimado', key: 'estimatedWeightValue' },
      { label: 'Unidad estimada', key: 'estimatedWeightUnit' },
      { label: 'Peso real', key: 'actualWeightValue' },
      { label: 'Unidad de peso real', key: 'actualWeightUnit' },
      { label: 'Peso real normalizado (kg)', key: 'actualWeightKg' },
      { label: 'Volumen', key: 'volumeValue' },
      { label: 'Unidad de volumen', key: 'volumeUnit' },
    ] },
    { title: 'Coordinación y proveedores', rows: [
      { label: 'Booking', key: 'bookingNumber' }, { label: 'HBL', key: 'hblNumber' }, { label: 'MBL', key: 'mblNumber' },
      { label: 'Barco', key: 'departureVessel' }, { label: 'Viaje', key: 'departureVoyage' },
      { label: 'Fecha Shipping Order', key: 'shippingOrderDate' }, { label: 'Confirmación booking', key: 'bookingConfirmedDate' },
      { label: 'Fecha carga lista', key: 'cargoReadyDate' }, { label: 'Fecha estimada de cargue', key: 'estimatedLoadingDate' },
      { label: 'GCF', key: 'gcf' }, { label: 'Tracking', key: 'tracking' },
      { label: 'Número WHS', key: 'warehouseEntryNumber' }, { label: 'Ingreso WHS', key: 'warehouseEntryDate' },
      { label: 'Ingreso tentativo WHS', key: 'estimatedWarehouseEntryDate' }, { label: 'Valor de mercancía', key: 'cargoValue' },
      { label: 'Tipo consolidado', key: 'consolidationType' }, { label: 'Número consolidado', key: 'consolidationNumber' },
      { label: 'Referencia consolidado externo', key: 'externalConsolidationReference' },
      { label: 'Shipper', key: 'shippers' }, { label: 'Consignatario', key: 'consignee' }, { label: 'Notify', key: 'notify' },
      { label: 'Nombre del consolidado', key: 'consolidationReference' },
      { label: 'Recolecta', key: 'pickupAddress' },
      { label: 'WHS', key: 'whsName' }, { label: 'Dirección del WHS', key: 'warehouseAddress' },
      { label: 'Entrega', key: 'destinationAddress' },
      { label: 'Naviera', key: 'carrierReference' },
      { label: 'Agente', key: 'agentReference' },
      { label: 'Agente de consolidación', key: 'lclGroupAgentReference' },
      { label: 'Transporte en destino', key: 'haulageMode' }, { label: 'Muellaje en destino', key: 'portHandlingMode' },
      { label: 'Aerolínea', key: 'airline' },
      { label: 'Transportista', key: 'roadCarrierReference' },
      { label: 'Observaciones', key: 'observations' },
    ] },
  ]
  const inapplicable = new Set(completeness.value?.fields.filter(field => field.completionStatus === 'NO_APLICA').map(field => field.fieldCode))
  const fieldAliases: Record<string, string> = {
    estimatedWeightValue: 'estimatedWeight', estimatedWeightUnit: 'estimatedWeight',
    actualWeightValue: 'actualWeight', actualWeightUnit: 'actualWeight', actualWeightKg: 'actualWeight',
    volumeValue: 'volume', volumeUnit: 'volume', consolidationReference: 'consolidation', warehouseAddress: 'whs',
  }
  const units: Record<string, string> = { estimatedWeightValue: 'estimatedWeightUnit', actualWeightValue: 'actualWeightUnit', volumeValue: 'volumeUnit', cargoValue: 'cargoValueCurrency' }
  const applicableKeys = new Set(originGroups.value.flatMap(group => group.fields.map(field => field.key)))
  const conditional = new Set(['estimatedLoadingDate','gcf','tracking','warehouseEntryNumber','warehouseEntryDate','estimatedWarehouseEntryDate','cargoValue','consolidationType','externalConsolidationReference'])
  return sections.map(section => ({
    title: section.title,
    rows: section.rows.filter(row => (row.key !== 'pod' || hasPodPoint) && (row.key !== 'carrierReference' || originCarrierApplicable(routeMode, consolidationType)) && (row.key !== 'airline' || routeMode.transportType === 'AIR') && (row.key !== 'externalConsolidationReference' || consolidationType === 'EXTERNAL') && (!['consolidationNumber','consolidationReference'].includes(row.key) || consolidationType !== 'EXTERNAL') && (!conditional.has(row.key) || applicableKeys.has(row.key) || (data[row.key] != null && data[row.key] !== '')) && (record.value?.apertureType !== 'AUTOMATIC' || !hasAperturePanel.value || !['etm','eta','actualWeightValue','actualWeightUnit','actualWeightKg'].includes(row.key) || data[row.key] != null && data[row.key] !== '') && !inapplicable.has(row.key) && !inapplicable.has(fieldAliases[row.key] || row.key) && !['estimatedWeightUnit','actualWeightUnit','volumeUnit'].includes(row.key) && (!['quoteReferences','validFrom','validTo','freeDays','transitTime'].includes(row.key) || Boolean(record.value?.sourceQuoteId))).map(row => {
      const raw = row.key === 'pickupAddress' ? summaryLocationLabels(data.pickupLocations, data.pickupAddress) : row.key === 'destinationAddress' ? summaryLocationLabels(data.deliveryLocations, data.destinationAddress) : row.key === 'consolidationReference' ? consolidationName.value || String(data.consolidationReference || '') :
        originPartyRoles.some(party => party.key === row.key) ? originPartyLabel(row.key as OriginPartyKey) : row.key === 'consolidationType' ? ({ OWN: 'Propio', EXTERNAL: 'De terceros' }[String(data[row.key]) as 'OWN' | 'EXTERNAL'] || openingField(row.key, data)) : openingField(row.key, data)
      const unitKey = units[row.key]
      const directPoint = !hasPodPoint && (row.key === 'pol' || row.key === 'poe') ? routePoints[row.key === 'pol' ? 0 : 1] : undefined
      const value = directPoint?.value ?? (unitKey ? summaryMeasure(raw, openingField(unitKey, data)) : raw)
      return { key: row.key, label: directPoint?.label ?? row.label, value: value || (
        row.key === 'actualWeightValue' ? 'Pendiente de Coordinación Origen' : 'Por confirmar'
      ) }
    }),
  }))
})

const workspace = ref<OperationsCaseWorkspace | null>(null)
const collaboration = ref<OperationsCollaboration | null>(null)
const collaborationError = ref('')
const collaborationBusy = ref(false)
let collaborationRealtimePending = false
const noteTeam = ref('')
const teamNote = ref('')
const noteRequestId = ref('')
const noteDraftError = ref('')
const attachmentTarget = ref<CollaborationNote | null>(null)
const queuedFiles = ref<File[]>([])
const attachmentRegistration = ref<{ noteId: string; fileId: string } | null>(null)
const instructionOpen = ref(false)
const instructionEditTarget = ref<CollaborationInstruction | null>(null)
const instructionDeleteTarget = ref<CollaborationInstruction | null>(null)
const instructionRequestId = ref('')
const instructionText = ref('')
const instructionTeams = ref<string[]>([])
const followupTarget = ref<CollaborationInstruction | null>(null)
const followupText = ref('')
const followupStatus = ref('IN_PROGRESS')
const taskOpen = ref(false)
const taskTarget = ref<CollaborationTask | null>(null)
const taskTeamId = ref('')
const taskTitle = ref('')
const taskDetails = ref('')
const manualStage = ref('')
const manualAssignee = ref('')
const manualDue = ref('')
const manualBlocking = ref(false)
const manualRequestId = ref('')
const manualAssigneeOptions = computed(() => (collaboration.value?.taskMembers || []).filter(m => m.teamId === taskTeamId.value).map(m => ({value:m.userId,label:collabName(m.userId)})))
const trackingSnapshot = computed(() => collaboration.value?.caseId === caseId.value ? collaboration.value.trackingNumber : null)
const trackingDraft = ref('')
const trackingSaved = ref('')
const trackingVersion = ref(-1)
const trackingBusy = ref(false)
const trackingError = ref('')
const trackingDirty = computed(() => trackingDraft.value !== trackingSaved.value)
const trackingPublished = computed(() => trackingSnapshot.value && trackingSnapshot.value.version >= trackingVersion.value ? trackingSnapshot.value.value ?? '' : trackingSaved.value)
let trackingGeneration = 0
function resetTracking() {
  ++trackingGeneration
  trackingDraft.value = ''; trackingSaved.value = ''; trackingVersion.value = -1
  trackingBusy.value = false; trackingError.value = ''
}
watch([caseId, () => auth.userId, () => auth.sessionId], resetTracking)
watch(trackingSnapshot, snapshot => {
  if (!snapshot || snapshot.version < trackingVersion.value) return
  if (trackingDirty.value || trackingBusy.value) {
    if (snapshot.version > trackingVersion.value) trackingError.value = 'Otro usuario modificó el tracking. Descarta los cambios para recuperar el valor vigente.'
    return
  }
  trackingSaved.value = snapshot.value ?? ''; trackingDraft.value = trackingSaved.value
  trackingVersion.value = snapshot.version
}, { immediate: true })
function discardTracking() {
  if (trackingBusy.value || !trackingSnapshot.value) return
  trackingSaved.value = trackingSnapshot.value.value ?? ''; trackingDraft.value = trackingSaved.value
  trackingVersion.value = trackingSnapshot.value.version
  trackingError.value = ''
}
async function refreshTrackingSnapshot() {
  const id = caseId.value, generation = trackingGeneration
  try {
    const snapshot = await operationsApi.collaboration(id)
    if (id === caseId.value && generation === trackingGeneration && snapshot.caseId === id &&
        collaboration.value?.caseId === id && snapshot.trackingNumber &&
        snapshot.trackingNumber.version >= (collaboration.value.trackingNumber?.version ?? -1))
      collaboration.value = { ...collaboration.value, trackingNumber: snapshot.trackingNumber }
  } catch { /* standard workspace refresh will retry */ }
}
const customerStatusDraft = ref('')
const customerStatusSavedBody = ref('')
const customerStatusVersion = ref(0)
const customerStatusDirty = computed(() => customerStatusDraft.value !== customerStatusSavedBody.value)
const customerStatusSaving = ref(false)
const customerStatusError = ref('')
const customerStatusHistoryOpen = ref(false)
const customerStatusLeaveOpen = ref(false)
let customerStatusLeaveDecision: ((allow: boolean) => void) | undefined
let customerStatusGeneration = 0
let customerStatusCase = ''
const statusSnapshot = ref<Awaited<ReturnType<typeof operationsApi.customerStatus>>>()
async function refreshCustomerStatus(id: string) {
  const generation = customerStatusGeneration, actor = auth.userId, session = auth.sessionId
  const current = () => generation === customerStatusGeneration && caseId.value === id &&
    auth.userId === actor && auth.sessionId === session
  try {
    const snapshot = await operationsApi.customerStatus(id)
    if (current() && snapshot.caseId === id && snapshot.version >= customerStatusVersion.value &&
        snapshot.version >= (statusSnapshot.value?.version ?? 0)) statusSnapshot.value = snapshot
  } catch (cause) {
    if (current() && cause instanceof ApiError && [401, 403, 404].includes(cause.status ?? 0)) {
      resetCustomerStatus()
    }
  }
}
watch(statusSnapshot, snapshot => {
  if (!snapshot || customerStatusDirty.value || customerStatusSaving.value ||
      (customerStatusCase === caseId.value && snapshot.version < customerStatusVersion.value)) return
  customerStatusCase = caseId.value
  customerStatusSavedBody.value = snapshot.body
  customerStatusDraft.value = snapshot.body
  customerStatusVersion.value = snapshot.version
})
function updateCustomerStatusDraft(body: string) {
  if (!statusSnapshot.value) return
  customerStatusDraft.value = body
  customerStatusError.value = ''
}
async function persistCustomerStatus() {
  if (!customerStatusCase || customerStatusCase !== caseId.value || !statusSnapshot.value ||
      !customerStatusDirty.value || customerStatusSaving.value) return
  const id = customerStatusCase, body = customerStatusDraft.value, expectedVersion = customerStatusVersion.value
  const generation = customerStatusGeneration, actor = auth.userId, session = auth.sessionId
  const current = () => generation === customerStatusGeneration && caseId.value === id &&
    customerStatusCase === id && auth.userId === actor && auth.sessionId === session
  customerStatusSaving.value = true
  customerStatusError.value = ''
  try {
    const saved = await operationsApi.saveCustomerStatus(id,{body,expectedVersion})
    if (!current()) return
    customerStatusVersion.value = saved.version
    customerStatusSavedBody.value = body
    toast.success('Estado del cliente actualizado.')
  } catch {
    if (current()) {
      customerStatusError.value = 'No se pudo guardar. Conservamos el texto; revise el historial antes de reintentar.'
      toast.error(customerStatusError.value)
      void refreshCustomerStatus(id)
    }
    return
  } finally {
    if (current()) customerStatusSaving.value = false
  }
  // Refresh confirmed history and case clock; a read failure is not a failed write.
  const readSequence = sequence
  const [, detail] = await Promise.allSettled([
    refreshCustomerStatus(id), operationsApi.caseDetail(id),
  ])
  if (!current() || sequence !== readSequence) return
  if (detail.status === 'fulfilled' && record.value?.id === id && detail.value.version >= record.value.version &&
      Date.parse(detail.value.updatedAtUtc) > Date.parse(record.value.updatedAtUtc)) {
    record.value = { ...record.value, updatedAtUtc: detail.value.updatedAtUtc }
  }
}
function historyBody(json: string | null) {
  try { return JSON.parse(json || '{}').body || '' } catch { return '' }
}
function discardCustomerStatusDraft() {
  if (customerStatusSaving.value || !statusSnapshot.value) return
  const snapshot = statusSnapshot.value
  if (snapshot.version >= customerStatusVersion.value) {
    customerStatusVersion.value = snapshot.version
    customerStatusSavedBody.value = snapshot.body
  }
  customerStatusDraft.value = customerStatusSavedBody.value
  customerStatusError.value = ''
}
function resolveCustomerStatusLeave(allow: boolean) {
  customerStatusLeaveOpen.value = false
  const decision = customerStatusLeaveDecision
  customerStatusLeaveDecision = undefined
  decision?.(allow)
}
function resetCustomerStatus() {
  resolveCustomerStatusLeave(false)
  ++customerStatusGeneration
  statusSnapshot.value = undefined
  customerStatusCase = ''; customerStatusSaving.value = false
  customerStatusDraft.value = ''; customerStatusSavedBody.value = ''; customerStatusVersion.value = 0
  customerStatusError.value = ''; customerStatusHistoryOpen.value = false
}
watch([caseId, () => auth.userId, () => auth.sessionId], resetCustomerStatus)
function canLeaveCustomerStatus() {
  if (customerStatusSaving.value || trackingBusy.value) {
    customerStatusError.value = 'Espere a que termine el guardado antes de salir.'
    return false
  }
  if (!customerStatusDirty.value && !trackingDirty.value) return true
  resolveCustomerStatusLeave(false)
  customerStatusLeaveOpen.value = true
  return new Promise<boolean>(resolve => { customerStatusLeaveDecision = resolve })
}
function protectCustomerStatusUnload(event: BeforeUnloadEvent) {
  if (customerStatusDirty.value || customerStatusSaving.value || trackingDirty.value || trackingBusy.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onBeforeRouteLeave(canLeaveCustomerStatus)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || canLeaveCustomerStatus())
onMounted(() => window.addEventListener('beforeunload', protectCustomerStatusUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', protectCustomerStatusUnload)
  resetCustomerStatus()
})
const openingApprovalRevision = ref(0)
const collaborationTasks = computed(() => collaboration.value?.tasks || [])
const selectedRoutingStage = ref<RoutingStage | null>(null)
const selectedRoutingId = computed(() => selectedRoutingStage.value?.id)
const selectedOriginStageId = computed(() => selectedRoutingStage.value?.kind === 'ORIGIN' ? selectedRoutingId.value : undefined)
const stageChecklistGate = (stageId?: string | null) => collaboration.value?.caseId === caseId.value ? collaboration.value?.stageChecklistGates?.find(gate => gate.stageId === stageId) : undefined
const stageCanAdvance = (stageId?: string | null) => stageChecklistGate(stageId)?.canAdvance === true && !collaborationBusy.value
const departmentCanAdvance = (department: string) => {
  const stages = (workspace.value?.stages || []).filter(stage => stage.departmentCode === department && isActiveChecklistStage(stage.status))
  return stages.length > 0 && stages.every(stage => stageCanAdvance(stage.id))
}
const checklistTeamChoice = ref('')
const checklistRoutingStage = computed(() => selectedRoutingStage.value ??
  (selectedTab.value === 'RESUMEN' ? routing.stages.value.find(stage => stage.id === currentResponsibility.value?.id) : undefined))
const checklistStages = computed(() => (workspace.value?.caseId === caseId.value ? workspace.value?.stages ?? [] : []).filter(stage =>
  selectedRoutingId.value ? stage.id === selectedRoutingId.value :
    selectedTab.value === 'RESUMEN' ? stage.id === currentResponsibility.value?.id :
      selectedTab.value === 'DESTINO' ? authorizedDestinationStageIds.value.has(stage.id) :
        selectedLegacyStageId.value ? stage.id === selectedLegacyStageId.value : stage.departmentCode === selectedTab.value))
const checklistTeams = computed(() => {
  const teams = collaboration.value?.caseId === caseId.value ? collaboration.value.teams : []
  const routingStage = checklistRoutingStage.value
  if (routingStage) return teams.filter(team => team.id === routingStage.teamId && team.stageIds.includes(routingStage.id))
  const assigned = assignedChecklistTeams(checklistStages.value, teams, selectedTab.value,
    currentResponsibility.value?.teamId || null, currentResponsibility.value?.id)
  return assigned.length ? assigned : teams.filter(team => team.canFollow && checklistStages.value.some(stage =>
    stage.teamId === team.id && stage.status === 'COMPLETED' && team.stageIds.includes(stage.id)))
})
const checklistTeam = computed(() => checklistTeams.value.find(team => team.id === checklistTeamChoice.value) ||
  checklistTeams.value.find(team => team.id === currentResponsibility.value?.teamId) || checklistTeams.value[0])
const checklistDepartment = computed(() => checklistRoutingStage.value?.department ||
  (selectedTab.value === 'RESUMEN' ? currentResponsibility.value?.departmentCode || '' : selectedTab.value))
const openingReviewActive = computed(() => selectedTab.value === 'APERTURAS' && record.value?.status === 'PENDING_VALIDATION')
const openingReviewStageId = computed(() => collaboration.value?.caseId === caseId.value
  ? collaboration.value?.openingReviewStageId : null)
const checklistStageIds = computed(() => {
  if (checklistRoutingStage.value) return new Set([checklistRoutingStage.value.id])
  if (openingReviewActive.value) return new Set(openingReviewStageId.value ? [openingReviewStageId.value] : [])
  if (selectedTab.value === 'APERTURAS' && collaboration.value?.caseId === caseId.value && collaboration.value?.openingStages)
    return new Set(collaboration.value.openingStages)
  return new Set(checklistStages.value.filter(stage => checklistTeam.value?.stageIds.includes(stage.id) ||
    (selectedTab.value === 'DOCUMENTACION' && collaboration.value?.editableStages.includes(stage.id))).map(stage => stage.id))
})
const adminDocumentStages = computed(() => new Set(selectedTab.value === 'DOCUMENTACION' ?
  checklistStages.value.filter(stage => collaboration.value?.editableStages.includes(stage.id)).map(stage => stage.id) : []))
const cancellationTarget = ref<CollaborationTask | null>(null)
const openingReviewGate = computed(() => stageChecklistGate(openingReviewStageId.value))
const checklistGates = computed(() => openingReviewActive.value
  ? openingReviewGate.value ? [openingReviewGate.value] : []
  : [...checklistStageIds.value].flatMap(id => {
    const gate = stageChecklistGate(id)
    return gate ? [gate] : []
  }))
const hasChecklistGate = computed(() => checklistGates.value.length > 0)
const checklistGatePending = computed(() => checklistGates.value.reduce((total, gate) => total + gate.pendingCount, 0))
const checklistGateReasons = computed(() => [...new Set(checklistGates.value.flatMap(gate => gate.pendingCodes ?? []))].map(code => collaboration.value?.tasks.find(task => (task.ruleCode === code || task.id === code) && task.caseStageId && checklistStageIds.value.has(task.caseStageId))?.title || routingTransferReason(code)))
const checklistGateReady = computed(() => !collaborationBusy.value && (openingReviewActive.value
  ? openingReviewGate.value?.canAdvance === true
  : checklistStageIds.value.size > 0 && checklistGates.value.length === checklistStageIds.value.size &&
    checklistGates.value.every(gate => gate.canAdvance)))
const departmentChecklistTasks = computed(() => collaboration.value?.caseId === caseId.value
  ? collaborationTasks.value.filter(task => task.caseStageId && checklistStageIds.value.has(task.caseStageId) && !['CANCELLED','SKIPPED'].includes(task.status) &&
    (!task.ownerTeamId || task.ownerTeamId === (checklistRoutingStage.value?.teamId || checklistTeam.value?.id) ||
      selectedTab.value === 'APERTURAS' && task.canComplete != null) &&
    (!task.ruleCode || !checklistRoutingStage.value?.checklist.some(check => check.code === task.ruleCode && check.automatic)))
  : [])
const routingChecklist = computed(() => (checklistRoutingStage.value?.checklist ?? []).filter(check =>
  !departmentChecklistTasks.value.some(task => task.ruleCode === check.code)))
const operationalTimelineAnchor = ref<HTMLElement | null>(null)
function checklistTimelineTarget(key: string): HTMLElement | undefined {
  const root = operationalTimelineAnchor.value
  if (!root) return
  const category = key.split(':').at(-1)
  const scopedStage = /^(planned|destination):/.test(key) ? key.split(':')[1] : undefined
  const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-timeline-category]'))
  return targets.find(target => target.dataset.timelineCategory === category &&
    (scopedStage ? target.dataset.timelineStage === scopedStage : !target.dataset.timelineStage || checklistStageIds.value.has(target.dataset.timelineStage) || !checklistTeam.value)) ??
    (selectedTab.value === 'TRANSITO' && directOriginTracking.value ? targets.find(target => target.dataset.timelineCategory === 'tracking') : undefined)
}
function canNavigateChecklistTimeline(key: string): boolean {
  if (selectedTab.value === 'RESUMEN') return !!summaryChecklistTab.value && key !== 'other'
  const category = key.split(':').at(-1)
  if (selectedTab.value === 'APERTURAS') return hasAperturePanel.value && checklistDepartment.value === 'APERTURAS' && ['opening','services','documents'].includes(category || '')
  if (selectedTab.value === 'DESTINO' && !destinationCommonRows.value.length)
    return false
  if (selectedTab.value === 'DESTINO') return destinationCommonRows.value.some(section =>
    (/^(planned|destination):/.test(key) ? section.scope.stageId === key.split(':')[1] : !checklistTeam.value || checklistStageIds.value.has(section.scope.stageId)) &&
    commonPhases(section).some(phase => destinationTimelineCategory(phase) === category))
  return (originBento.value || selectedTab.value === 'TRANSITO') &&
    (operationalTimelineSteps.value.some(phase => phase.key === category) || (selectedTab.value === 'TRANSITO' && directOriginTracking.value))
}
const summaryChecklistTab = computed(() => {
  const key = checklistRoutingStage.value?.id ?? currentResponsibility.value?.departmentCode
  return key && caseTabItems.value.some(tab => tab.key === key && tab.key !== 'RESUMEN') ? key : null
})
async function navigateChecklistTimeline(key: string) {
  if (selectedTab.value === 'RESUMEN' && summaryChecklistTab.value) {
    selectCaseTab(summaryChecklistTab.value)
    await nextTick()
  }
  const target = checklistTimelineTarget(key)
  if (!target) return
  if (target instanceof HTMLDetailsElement) target.open = true
  target.scrollIntoView({ block: 'start' })
  target.focus({ preventScroll: true })
}

const showDepartmentChecklist = computed(() => ['RESUMEN','APERTURAS','COORDINACION_ORIGEN','TRANSITO','DOCUMENTACION','DESTINO','PANAMA','COSTA_RICA','FINANZAS'].includes(selectedTab.value))
const departmentChecklistAnchor = ref<HTMLElement | null>(null)
function scrollToDepartmentChecklist() {
  const anchor = departmentChecklistAnchor.value
  if (!anchor) return
  anchor.scrollIntoView({ block: 'start' })
  anchor.focus({ preventScroll: true })
}
const departmentChecklistFilter = ref<'ALL' | 'PENDING' | 'COMPLETED' | 'PLANNED'>('ALL')
function originCheckPlanned(code: string | null) {
  if (checklistDepartment.value !== 'COORDINACION_ORIGEN' || !originRoadProfile.value) return false
  const status = origin.value?.progress?.statusCode ?? 'ORIGIN_COORDINATION'
  if (code === 'ORIGIN_DEPARTURE')
    return ['ORIGIN_COORDINATION', 'CARGO_PICKUP', 'ORIGIN_WAREHOUSE'].includes(status)
  if (code === 'ORIGIN_2027_PREALERT' || code === 'ORIGIN_2027_HANDOVER')
    return !origin.value?.progress?.actualDepartureAtUtc
  return false
}
const routingCheckPlanned = (check: (typeof routingChecklist.value)[number]) => !check.completedBy &&
  (check.transitionOnly || checklistRoutingStage.value?.state === 'PENDING' || originCheckPlanned(check.code))
const taskChecklistPlanned = (task: CollaborationTask) => isPendingOperationsTask(task) && originCheckPlanned(task.ruleCode)
const departmentChecklistProgress = computed(() => operationsChecklistProgress([
  ...departmentChecklistTasks.value.filter(task => !taskChecklistPlanned(task)),
  ...routingChecklist.value.filter(check => !routingCheckPlanned(check))
    .map(check => ({ status: check.completedBy ? 'COMPLETED' : 'PENDING', completedAtUtc: check.completedAt || null })),
]))
const registeredPlannedCount = computed(() => routingChecklist.value.filter(routingCheckPlanned).length +
  departmentChecklistTasks.value.filter(taskChecklistPlanned).length)
const departmentChecklistPages = ref<Record<string, number>>({})
const departmentChecklistSizes = ref<Record<string, number>>({})
const departmentChecklistExpanded = ref<Record<string, boolean>>({})
const openingChecklistPlan = computed(() => collaboration.value?.caseId === caseId.value
  ? collaboration.value.checklistPlans?.find(plan => plan.departmentCode === 'APERTURAS') : undefined)
const departmentChecklistPlanned = computed(() => {
  const snapshot = collaboration.value?.caseId === caseId.value ? collaboration.value : null
  const selected = checklistRoutingStage.value
  const futureRoutes = selected?.teamId
    ? (routing.state.execution?.stages ?? []).filter(stage => stage.state === 'PENDING' && stage.sequence > selected.sequence &&
      stage.teamId === selected.teamId && stage.department === selected.department && stage.canReadWorkspace)
    : []
  const futureTasks = futureRoutes.flatMap(stage => stage.checklist.map(check =>
    ({ stageId: stage.id, code: check.code, title: check.title })))
  const futureIds = new Set(futureRoutes.map(stage => stage.id))
  const teamPlans = (snapshot?.teamChecklistPlans || []).filter(plan =>
    (checklistStageIds.value.has(plan.stageId) && !routingChecklist.value.some(check => check.code === plan.code)) ||
    (futureIds.has(plan.stageId) && !futureTasks.some(check => check.stageId === plan.stageId && check.code === plan.code)))
  teamPlans.push(...futureTasks.map(task => ({ ...task, teamId: selected!.teamId })))
  if (selectedTab.value === 'APERTURAS' && openingChecklistPlan.value &&
      ['PLANNED', 'WAITING_ASSIGNMENT', 'INITIALIZATION_REQUIRED'].includes(openingChecklistPlan.value.state)) {
    const stageId = access.value.find(tab => tab.code === 'APERTURAS')?.stageId || 'APERTURAS'
    return openingChecklistPlan.value.rules.map(rule => ({ ...rule, stageId }))
  }
  return selectedTab.value === 'DOCUMENTACION' && !selectedRoutingId.value
    ? documentationReferencePlans(snapshot?.checklistPlans || [], departmentChecklistTasks.value, teamPlans)
    : teamPlans
})
const departmentChecklistPending = computed(() => departmentChecklistProgress.value.total - departmentChecklistProgress.value.completed)
const departmentChecklistFilters = computed(() => [
  { value: 'ALL', label: 'Todas (' + (departmentChecklistProgress.value.total + departmentChecklistPlanned.value.length + registeredPlannedCount.value) + ')' },
  { value: 'PENDING', label: 'Pendientes (' + departmentChecklistPending.value + ')' },
  { value: 'COMPLETED', label: 'Completadas (' + departmentChecklistProgress.value.completed + ')' },
  { value: 'PLANNED', label: 'Previstas (' + (departmentChecklistPlanned.value.length + registeredPlannedCount.value) + ')' },
])
const departmentChecklistGroups = computed(() => {
  const tasks = departmentChecklistTasks.value.map(task => ({ id: task.id, code: task.ruleCode, title: checklistDisplayTitle(task.title), task, check: null, planned: taskChecklistPlanned(task) }))
  const planned = departmentChecklistPlanned.value.map(rule => ({ id: 'plan:' + rule.stageId + ':' + rule.code, code: rule.code, title: checklistDisplayTitle(rule.title), task: null, check: null, planned: true }))
  const routed = routingChecklist.value.map(check => ({ id: 'route:' + check.code, code: check.code, title: checklistDisplayTitle(check.title), task: null, check, planned: routingCheckPlanned(check) }))
  const filter = departmentChecklistFilter.value
  const phases = checklistPhaseGroups(checklistDepartment.value, [...tasks, ...planned, ...routed])
  return phases.map((group, index) => {
    const registered = group.rows.flatMap(row => row.task && !row.planned ? [row.task] : row.check && !row.planned
      ? [{ status: row.check.completedBy ? 'COMPLETED' : 'PENDING', completedAtUtc: row.check.completedAt || null }] : [])
    const progress = operationsChecklistProgress(registered)
    const visible = group.rows.filter(row => filter === 'ALL' || (filter === 'PLANNED' && row.planned) ||
      (!row.planned && (filter === 'COMPLETED') === (row.task ? !isPendingOperationsTask(row.task) : !!row.check?.completedBy)))
    const pageSize = departmentChecklistSizes.value[group.key] ?? 10
    const page = Math.min(departmentChecklistPages.value[group.key] ?? 1, Math.max(1, Math.ceil(visible.length / pageSize)))
    return { ...group, progress, plannedCount: group.rows.length - registered.length, visibleCount: visible.length, pageSize, page,
      pageRows: visible.slice((page - 1) * pageSize, page * pageSize),
      open: departmentChecklistExpanded.value[group.key] ?? (filter !== 'ALL' || index < 2) }
  }).filter(group => group.visibleCount > 0)
})
function setDepartmentChecklistOpen(key: string, event: Event) {
  departmentChecklistExpanded.value[key] = (event.target as HTMLDetailsElement).open
}
function setDepartmentChecklistPageSize(key: string, size: number) {
  departmentChecklistSizes.value[key] = size
  departmentChecklistPages.value[key] = 1
}
function selectDepartmentChecklistFilter(value: string | null) {
  if (value === 'ALL' || value === 'PENDING' || value === 'COMPLETED' || value === 'PLANNED') departmentChecklistFilter.value = value
}
const departmentChecklistPlanMessage = computed(() => {
  if (selectedTab.value === 'APERTURAS') {
    switch (openingChecklistPlan.value?.state) {
      case 'PLANNED': return 'La instancia de Aperturas está pendiente de inicialización.'
      case 'WAITING_ASSIGNMENT': return 'Aperturas está pendiente de asignar a un equipo.'
      case 'REFERENCE_ONLY': return 'Tu usuario no tiene acceso al checklist del equipo de Aperturas.'
      case 'INITIALIZATION_REQUIRED': return 'El checklist de Aperturas está pendiente de inicialización.'
    }
  }
  if (selectedTab.value === 'DOCUMENTACION' && !checklistTeam.value && departmentChecklistPlanned.value.length)
    return 'Actividades documentales pendientes.'
  if (!checklistTeam.value && ['TRANSITO','DESTINO'].includes(selectedTab.value) && departmentChecklistPlanned.value.length)
    return 'Actividades previstas según modalidad, ruta y servicios del expediente. Solo consulta; la ejecución requiere una etapa activa y un equipo autorizado.'
  if (!checklistTeam.value && selectedTab.value === 'DESTINO' && (workspace.value?.stages || []).some(stage => checklistStageIds.value.has(stage.id) && stage.status === 'WAITING_ARRIVAL'))
    return 'Destino previsto. La ejecución se habilita al confirmar el arribo y asignar el equipo autorizado.'
  if (!checklistTeam.value) return 'No hay un equipo asignado y autorizado para consultar este checklist.'
  if (departmentChecklistPlanned.value.length) return 'Actividades previstas del equipo, pendientes de registro.'
  return 'No hay actividades configuradas o registradas para este equipo.'
})
const stageNoteOptions = computed(() => (collaboration.value?.stageNoteAccess || []).filter(stage =>
  selectedTab.value === 'RESUMEN' || selectedTab.value === 'QUO' ? false :
  selectedRoutingId.value ? selectedRoutingId.value === stage.stageId :
  selectedTab.value === 'DESTINO' ? authorizedDestinationStageIds.value.has(stage.stageId) :
  selectedLegacyStageId.value ? stage.stageId === selectedLegacyStageId.value : stage.departmentCode === selectedTab.value))
const noteOptions = computed(() => stageNoteOptions.value.map(t => ({value:t.stageId,label:summaryDepartmentLabel(t.departmentCode) + ' · ' + t.teamName})))
const selectedNoteStage = computed(() => noteOptions.value.some(t => t.value === noteTeam.value) ? noteTeam.value : noteOptions.value[0]?.value || '')
const selectedNoteTeam = computed(() => stageNoteOptions.value.find(t => t.stageId === selectedNoteStage.value)?.teamId || '')
const canCreateLogNote = computed(() => record.value?.status !== 'CANCELLED' && !!collaboration.value?.writable && stageNoteOptions.value.some(t => t.stageId === selectedNoteStage.value && t.canCreate))
const internalLogVisible = computed(() => stageNoteOptions.value.length > 0)
const orderedLogNotes = computed(() => (collaboration.value?.notes || []).filter(note =>
  note.caseStageId ? note.caseStageId === selectedNoteStage.value : selectedRoutingId.value ? false :
  note.ownerTeamId ? note.ownerTeamId === selectedNoteTeam.value :
  selectedTab.value === 'COORDINACION_ORIGEN').sort((a,b) => Date.parse(b.createdAtUtc) - Date.parse(a.createdAtUtc) || b.id.localeCompare(a.id)))
const managerOptions = computed(() => (collaboration.value?.teams || []).filter(t => t.canManage).map(t => ({value:t.id,label:t.name})))
const canCreateInstruction = computed(() => record.value?.status !== 'CANCELLED' && !!collaboration.value?.writable && collaboration.value.canManageInstructions === true && managerOptions.value.length > 0)
const canManageInstruction = (instruction: CollaborationInstruction) => record.value?.status !== 'CANCELLED' && !!collaboration.value?.writable && instruction.canManage === true
const openInstructions = computed(() => (collaboration.value?.instructions || []).filter(i => i.status !== 'COMPLETED').length)
const collabName = (id: string | null) => id ? collaboration.value?.people[id] || 'Autor pendiente de consulta' : 'Sin registro'
const collabTeam = (id: string | null) => collaboration.value?.teams.find(t => t.id === id)?.name || 'Origen · histórico'
const taskTeam = (task: CollaborationTask) => collaborationTaskTeam(task,collaboration.value?.teams || [])
const canManageTask = (task: CollaborationTask) => !!collaboration.value?.writable && !task.ruleCode && task.status === 'PENDING' && !!task.caseStageId && checklistStageActive(task.caseStageId) && checklistStageIds.value.has(task.caseStageId) && (!!taskTeam(task)?.canManage || !!collaboration.value?.editableStages.includes(task.caseStageId))
const checklistStageActive = (id: string) => isActiveChecklistStage(checklistRoutingStage.value?.id === id
  ? checklistRoutingStage.value.state : checklistStages.value.find(stage => stage.id === id)?.status || '')
const canAddManualTask = computed(() => !!collaboration.value?.writable && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.collaborationCreateTask) && !!checklistTeam.value && [...checklistStageIds.value].some(id => checklistStageActive(id) && (checklistTeam.value?.canManage || collaboration.value?.editableStages.includes(id))))
const manualStageOptions = computed(() => [...checklistStageIds.value].filter(id => checklistStageActive(id) && (checklistTeam.value?.canManage || collaboration.value?.editableStages.includes(id))).map(id => ({value:id,label:summaryDepartmentLabel(checklistDepartment.value)})))
const ftlEvidenceRules = ['ORIGIN_2027_TER_11','TRANSIT_2027_TER_10','DESTINATION_FTL_TER_12']
const ftlAutomaticRules = ['ORIGIN_2027_TER_07','ORIGIN_2027_TER_08','ORIGIN_2027_CUTOFF','ORIGIN_2027_PREALERT','ORIGIN_2027_HANDOVER','ORIGIN_2027_TER_01','ORIGIN_2027_ROAD_CARRIER','ORIGIN_2027_TER_03','ORIGIN_2027_TER_04','EQUIPMENT','CONSOLIDATION','ORIGIN_2027_WAREHOUSE','ORIGIN_2027_CONSOLIDATION_CLOSE','ORIGIN_2027_STACKABILITY','ORIGIN_DEPARTURE']
const airEvidenceRules = ['ORIGIN_2027_AER_10','ORIGIN_2027_AER_11']
const airAutomaticRules = ['ORIGIN_2027_PREALERT','ORIGIN_2027_HANDOVER','ORIGIN_2027_AER_01','ORIGIN_2027_FLIGHT','ORIGIN_2027_MEASUREMENTS','ORIGIN_2027_AER_05','ORIGIN_2027_CUTOFF','ORIGIN_2027_AER_08','ORIGIN_DEPARTURE']
const fclAutomaticRules = ['ORIGIN_2027_PREALERT','ORIGIN_2027_HANDOVER','ORIGIN_DEPARTURE','ORIGIN_2027_ON_BOARD','ORIGIN_WEIGHT','ORIGIN_PLANNING','ORIGIN_BOOKING','EQUIPMENT','ORIGIN_2027_CRD','ORIGIN_2027_ROUTE','ORIGIN_2027_MEASUREMENTS','ORIGIN_2027_ORIGIN_DOCUMENTS','ORIGIN_2027_SPACE','ORIGIN_2027_CUTOFF','ORIGIN_2027_SI','ORIGIN_2027_VGM','ORIGIN_2027_CY','ORIGIN_2027_STUFFING']
const lclAutomaticRules = ['ORIGIN_2027_PREALERT','ORIGIN_2027_HANDOVER','ORIGIN_DEPARTURE','ORIGIN_WEIGHT','ORIGIN_PLANNING','ORIGIN_BOOKING','ORIGIN_2027_CRD','ORIGIN_2027_ROUTE','ORIGIN_2027_MEASUREMENTS','ORIGIN_2027_ORIGIN_DOCUMENTS','ORIGIN_2027_SPACE','ORIGIN_2027_CUTOFF','ORIGIN_2027_WAREHOUSE','CONSOLIDATION','ORIGIN_2027_CONSOLIDATION_CLOSE','ORIGIN_2027_STACKABILITY','ORIGIN_2027_LCL_CHARGEABLE_WEIGHT']
const transitFactRules = ['TRANSIT_2027_ORIGIN_REVIEW','TRANSIT_2027_HANDOVER','TRANSIT_2027_ESTIMATES','TRANSIT_2027_ITINERARY','TRANSIT_2027_ARRIVAL_NOTICE','TRANSIT_2027_DESTINATION_HANDOVER']
const isAutomaticOriginTask = (task: CollaborationTask) => transitFactRules.includes(task.ruleCode || '') || /^DES-(0[1-9]|1[0-2])$/.test(task.ruleCode || '') || (record.value?.modalityCode === 'LCL' && originMaritimeProfile.value && lclAutomaticRules.includes(task.ruleCode || '')) || (record.value?.modalityCode === 'FCL' && originMaritimeProfile.value && fclAutomaticRules.includes(task.ruleCode || '')) || task.ruleCode === 'ORIGIN_2027_USA_PRO' || (originRoadProfile.value && ftlAutomaticRules.includes(task.ruleCode || '')) || (originAirProfile.value && airAutomaticRules.includes(task.ruleCode || ''))
const ftlChecklistEvidenceTarget = ref<CollaborationTask | null>(null)
const ftlChecklistEvidence = ref('')
const ftlChecklistEventDate = ref('')
const ftlEvidenceNeedsDate = computed(() => ['TRANSIT_2027_TER_10','DESTINATION_FTL_TER_12'].includes(ftlChecklistEvidenceTarget.value?.ruleCode || ''))
const canCompleteTask = (task: CollaborationTask) => {
  if (!task.caseStageId || !checklistStageIds.value.has(task.caseStageId)) return false
  if (selectedTab.value === 'APERTURAS') return task.canComplete === true
  if (!auth.hasScope('dhole.operations.collaboration.complete-task') || transitFactRules.includes(task.ruleCode || '')) return false
  if (isAutomaticOriginTask(task) && (task.status !== 'COMPLETED' || originMaritimeProfile.value || ['ORIGIN_2027_TER_07','ORIGIN_2027_TER_08','ORIGIN_2027_PREALERT','ORIGIN_2027_HANDOVER','ORIGIN_DEPARTURE'].includes(task.ruleCode || '') || originAirProfile.value)) return false
  const team = taskTeam(task)
  if (!collaboration.value?.writable || !['PENDING','IN_PROGRESS','COMPLETED'].includes(task.status)) return false
  if (task.caseStageId && adminDocumentStages.value.has(task.caseStageId)) return true
  if (!team?.canFollow || !checklistStageActive(task.caseStageId)) return false
  if (team.canManage) return true
  return team.stageIds.includes(task.caseStageId) && !!collaboration.value?.editableStages.includes(task.caseStageId)
}
const canFollowInstruction = (instruction: CollaborationInstruction) => !!collaboration.value?.writable && !!collaboration.value.teams.some(t => t.id === instruction.teamId && t.canFollow)
const instructionStatusOptions = [{value:'PENDING',label:'Pendiente'},{value:'IN_PROGRESS',label:'En proceso'},{value:'COMPLETED',label:'Completada'}]
function resetCollaborationForms() {
  followupTarget.value = null; followupText.value = ''; taskOpen.value = false; taskTarget.value = null
  taskTeamId.value = ''; taskTitle.value = ''; taskDetails.value = ''; cancellationTarget.value = null
  ftlChecklistEvidenceTarget.value = null; ftlChecklistEvidence.value = ''; ftlChecklistEventDate.value = ''

  attachmentTarget.value = null; queuedFiles.value = []; attachmentRegistration.value = null
  noteTeam.value = ''; teamNote.value = ''; noteRequestId.value = ''; noteDraftError.value = ''; instructionOpen.value = false; instructionText.value = ''; instructionTeams.value = []; instructionEditTarget.value = null; instructionDeleteTarget.value = null; instructionRequestId.value = ''
  followupTarget.value = null; followupText.value = ''
}
watch(caseId, () => { collaborationRealtimePending = false; collaboration.value = null; resetCollaborationForms() })
const noteDraftPrefix = 'dhole:operations:internal-note:'
function noteDraftKey() {
  return auth.userId && auth.sessionId && caseId.value && selectedNoteStage.value ? noteDraftPrefix + auth.userId + ':' + auth.sessionId + ':' + caseId.value + ':' + selectedNoteStage.value : ''
}
function clearNoteDraft(key = noteDraftKey()) {
  if (key) try { sessionStorage.removeItem(key) } catch { /* storage unavailable */ }
}
function restoreNoteDraft() {
  teamNote.value = ''; noteRequestId.value = ''; noteDraftError.value = ''
  const key = noteDraftKey()
  if (!key) return
  try {
    const legacyKey = key.slice(0, key.lastIndexOf(':'))
    const legacy = JSON.parse(sessionStorage.getItem(legacyKey) || 'null')
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null') || (legacy?.teamId === selectedNoteTeam.value && (collaboration.value?.stageNoteAccess || []).filter(stage => stage.teamId === legacy.teamId).length === 1 ? legacy : null)
    if (draft && typeof draft.body === 'string' && typeof draft.teamId === 'string' && typeof draft.requestId === 'string') {
      teamNote.value = draft.body; noteRequestId.value = draft.requestId
      if (draft === legacy) { persistNoteDraft(); sessionStorage.removeItem(legacyKey) }
    }
  } catch { noteDraftError.value = 'No se pudo recuperar el borrador.' }
}
function persistNoteDraft() {
  const key = noteDraftKey()
  if (!key) return
  try {
    if (!teamNote.value.trim()) clearNoteDraft(key)
    else sessionStorage.setItem(key, JSON.stringify({ body:teamNote.value, teamId:selectedNoteTeam.value, requestId:noteRequestId.value }))
    noteDraftError.value = ''
  } catch { noteDraftError.value = 'No se pudo guardar el borrador en esta sesión.' }
}
function updateNoteBody(body: string) { teamNote.value = body; noteRequestId.value = crypto.randomUUID(); persistNoteDraft() }
function updateNoteTeam(stageId: string | number | null) { noteTeam.value = String(stageId ?? '') }
async function collaborationAction(action: (id: string) => Promise<unknown>, done?: () => void, openingTask = false) {
  const id = caseId.value
  const current = sequence
  if (!id || collaborationBusy.value || !collaboration.value?.writable) return
  collaborationBusy.value = true; collaborationError.value = ''
  try {
    await action(id)
    if (caseId.value !== id || record.value?.id !== id) return
    toast.success('Cambios de colaboración guardados.')
    if (openingTask) {
      openingApprovalRevision.value++
      collaborationRealtimePending = false
      await load(true)
      return
    }
    done?.()
    const response = await operationsApi.collaboration(id).catch(() => null)
    if (response && caseId.value === id && record.value?.id === id && current === sequence) collaboration.value = response
  } catch (cause) {
    if (caseId.value === id) {
      if (openingTask && cause instanceof ApiError && cause.status === 409) {
        const currentTasks = await operationsApi.collaboration(id).catch(() => null)
        if (caseId.value === id && currentTasks?.caseId === id) collaboration.value = currentTasks
      }
      if (caseId.value === id) collaborationError.value = openingTask ? openingChecklistError(cause) : 'No se pudo guardar. Actualice el expediente y verifique los permisos.'
      if (caseId.value === id) toast.backendError(cause, collaborationError.value, 'No se pudieron guardar los cambios de colaboración')
    }
  }
  finally {
    collaborationBusy.value = false
    if (collaborationRealtimePending && caseId.value === id && record.value?.id === id) {
      collaborationRealtimePending = false
      void load(true)
    }
  }
}
function saveTeamNote() {
  if (!canCreateLogNote.value || !selectedNoteStage.value || !selectedNoteTeam.value || !teamNote.value.trim() || collaborationBusy.value) return
  if (!noteRequestId.value) noteRequestId.value = crypto.randomUUID()
  persistNoteDraft()
  const key = noteDraftKey(), actor = auth.userId, session = auth.sessionId
  const body = {requestId:noteRequestId.value,teamId:selectedNoteTeam.value,stageId:selectedNoteStage.value,body:teamNote.value.trim()}
  return collaborationAction(id => operationsApi.collaborationNote(id,body), () => {
    if (actor !== auth.userId || session !== auth.sessionId || key !== noteDraftKey()) return
    clearNoteDraft(key); teamNote.value = ''; noteRequestId.value = ''
  })
}
function openAttachments(note: CollaborationNote) {
  attachmentTarget.value = note; queuedFiles.value = []; attachmentRegistration.value = null
}
function queueAttachments(files: File[]) {
  queuedFiles.value = [...queuedFiles.value, ...files].slice(0, 10)
}
function saveAttachments() {
  const note = attachmentTarget.value
  if (!note || (!queuedFiles.value.length && !attachmentRegistration.value)) return
  return collaborationAction(async id => {
    while (caseId.value === id && (queuedFiles.value.length || attachmentRegistration.value)) {
      if (!attachmentRegistration.value) {
        const file = queuedFiles.value[0]
        if (!file) break
        const uploaded = await StorageService.uploadProtectedOperationsDocument(note.id, file)
        if (caseId.value !== id || record.value?.id !== id) return
        attachmentRegistration.value = {noteId:note.id,fileId:uploaded.id}
      }
      const pending = attachmentRegistration.value
      if (!pending || pending.noteId !== note.id) return
      await operationsApi.registerCollaborationAttachment(id,note.id,pending.fileId)
      if (caseId.value !== id || record.value?.id !== id) return
      attachmentRegistration.value = null; queuedFiles.value = queuedFiles.value.slice(1)
    }
  }, () => { attachmentTarget.value = null; queuedFiles.value = [] })
}
async function downloadNoteAttachment(note: CollaborationNote, attachment: CollaborationAttachment) {
  try {
    await StorageService.downloadOperationsDocument(note.id, attachment.storageFileId, attachment.fileName)
    toast.success(toastText('actions.documentDownload'))
  } catch (cause) {
    const title = toastText('actions.documentDownloadFailed')
    collaborationError.value = normalizeToastError(cause, title).message
    toast.backendError(cause, undefined, title)
  }
}
function openInstruction(instruction?: CollaborationInstruction) {
  instructionEditTarget.value = instruction || null
  instructionText.value = instruction?.body || ''
  instructionTeams.value = instruction ? [instruction.teamId] : []
  instructionRequestId.value = crypto.randomUUID()
  instructionOpen.value = true
}
function closeInstruction() {
  instructionOpen.value = false; instructionText.value = ''; instructionTeams.value = []; instructionEditTarget.value = null; instructionRequestId.value = ''
}
function saveInstruction() {
  if (!instructionText.value.trim() || instructionText.value.trim().length > 10000 || !instructionTeams.value.length) return
  const target = instructionEditTarget.value, body = instructionText.value.trim()
  if (target) return collaborationAction(id => operationsApi.editCollaborationInstruction(id,target.id,{expectedVersion:target.version,body}), closeInstruction)
  return collaborationAction(id => operationsApi.collaborationInstruction(id,{requestId:instructionRequestId.value,teamIds:[...instructionTeams.value],body}), closeInstruction)
}
function deleteInstruction() {
  const target = instructionDeleteTarget.value
  if (target) return collaborationAction(id => operationsApi.deleteCollaborationInstruction(id,target.id,target.version), () => { instructionDeleteTarget.value = null })
}
function openFollowup(instruction: CollaborationInstruction) {
  followupTarget.value = instruction; followupText.value = ''; followupStatus.value = instruction.status
}
function saveFollowup() {
  const target = followupTarget.value
  if (!target || !followupText.value.trim()) return
  const body = {requestId:crypto.randomUUID(),expectedVersion:target.version,body:followupText.value.trim(),status:followupStatus.value}
  return collaborationAction(id => operationsApi.collaborationFollowup(id,target.id,body), () => { followupTarget.value = null })
}
function openTask(task?: CollaborationTask) {
  taskTarget.value = task || null
  taskTeamId.value = task ? taskTeam(task)?.id || '' : checklistTeam.value?.id || ''
  taskTitle.value = task?.title || ''; taskDetails.value = task?.details || ''
  manualStage.value = task?.caseStageId || manualStageOptions.value[0]?.value || ''
  manualAssignee.value = task?.assignedUserId || ''
  manualDue.value = task?.dueAtUtc ? new Date(new Date(task.dueAtUtc).getTime() - new Date(task.dueAtUtc).getTimezoneOffset()*60000).toISOString().slice(0,16) : ''
  manualBlocking.value = task?.isBlocking ?? false; manualRequestId.value = crypto.randomUUID(); taskOpen.value = true
}
function saveTask() {
  const target = taskTarget.value, title = taskTitle.value.trim(), details = taskDetails.value.trim(), teamId = taskTeamId.value
  if (!title || !teamId || !manualStage.value || !manualAssignee.value) return
  const data = {title, details, automaticTrigger:null, assignedUserId:manualAssignee.value, dueAtUtc:manualDue.value ? new Date(manualDue.value).toISOString() : null, isBlocking:manualBlocking.value}
  return collaborationAction(id => target ? operationsApi.editCollaborationTask(id,target.id,{expectedVersion:target.version,...data}) : operationsApi.collaborationTask(id,{requestId:manualRequestId.value,teamId,stageId:manualStage.value,...data}), () => { taskOpen.value = false })
}
function cancelTask() {
  const target = cancellationTarget.value
  if (target) return collaborationAction(id => operationsApi.cancelCollaborationTask(id,target.id,target.version), () => { cancellationTarget.value = null })
}
function completeTask(task: CollaborationTask) {
  if (!canCompleteTask(task) || collaborationBusy.value) return
  if (task.status !== 'COMPLETED' && (ftlEvidenceRules.includes(task.ruleCode || '') || (originAirProfile.value && airEvidenceRules.includes(task.ruleCode || '')))) {
    ftlChecklistEvidenceTarget.value = task; ftlChecklistEvidence.value = ''; ftlChecklistEventDate.value = ''
    return
  }
  return collaborationAction(id => operationsApi.completeCollaborationTask(id,task.id,{expectedVersion:task.version,completed:task.status !== 'COMPLETED'}), undefined, selectedTab.value === 'APERTURAS')
}
function saveFtlChecklistEvidence() {
  const target = ftlChecklistEvidenceTarget.value
  if (!target || !canCompleteTask(target) || !ftlChecklistEvidence.value.trim() ||
      (ftlEvidenceNeedsDate.value && !ftlChecklistEventDate.value)) return
  return collaborationAction(id => operationsApi.completeCollaborationTask(id,target.id,{
    expectedVersion:target.version, completed:true, evidence:ftlChecklistEvidence.value.trim(),
    eventDate:ftlEvidenceNeedsDate.value ? ftlChecklistEventDate.value : undefined,
  }), () => { ftlChecklistEvidenceTarget.value = null })
}
const quoteSearch = ref('')
const quoteCandidates = ref<OperationsQuoteSummary[]>([])
const quoteSelection = ref('')
const selectedQuoteCandidate = computed(() => quoteCandidates.value.find(rate => rate.id === quoteSelection.value))
const quoteLinkBusy = ref(false)
const quoteLinkMessage = ref('')
const quoteLinkError = ref('')
const pendingQuoteLink = computed(() => workspace.value?.quotes.some(quote => ['PENDING_LINK', 'PENDING_REPLACEMENT', 'PENDING_OPERATIONAL', 'PENDING_OPERATIONAL_UNLINK', 'PENDING_ACCEPTED_LINK', 'PENDING_INDIVIDUAL_UNLINK'].includes(quote.status)))
const canManageQuoteLink = computed(() => auth.hasScope('operations.pricing.quote.read') && auth.hasScope('operations.pricing.quote.link') && auth.hasScope('pricing.idtra.link') && ['Pricing','SuperAdmin','SuperUsuario','SuperUser'].some(role => auth.hasRole(role)))
const canLinkQuote = computed(() => record.value?.apertureType === 'MANUAL' && !record.value.sourceQuoteId &&
  !['CANCELLED','COMPLETED'].includes(record.value.status) && canManageQuoteLink.value)
watch([caseId, () => record.value?.accountId], () => { quoteSearch.value = ''; quoteCandidates.value = []; quoteSelection.value = ''; quoteLinkError.value = ''; quoteLinkMessage.value = '' })
async function searchAcceptedQuotes() {
  const detail = record.value
  if (!detail || !quoteSearch.value.trim() || quoteLinkBusy.value) return
  quoteLinkBusy.value = true; quoteSelection.value = ''; quoteCandidates.value = []; quoteLinkError.value = ''; quoteLinkMessage.value = ''
  try {
    const result = await operationsQuoteApi.search(quoteSearch.value.trim(), detail.accountId, detail.pricingLinkMode ?? detail.modalityCode)
    if (caseId.value !== detail.id || record.value?.accountId !== detail.accountId) return
    quoteCandidates.value = result.items
    if (!quoteCandidates.value.length) quoteLinkMessage.value = pricingIdtraLinkError({ code: result.reason || 'QUOTE_NOT_FOUND' })
    else if (quoteCandidates.value.length === 1) quoteSelection.value = quoteCandidates.value[0]!.id
  } catch (error) {
    if (caseId.value === detail.id && record.value?.accountId === detail.accountId)
      quoteLinkError.value = pricingIdtraLinkError(error)
  }
  finally { quoteLinkBusy.value = false }
}
async function requestQuoteLink() {
  if (!quoteSelection.value || !canLinkQuote.value || pendingQuoteLink.value) return
  await submitQuoteLink(quoteSelection.value)
}
async function submitQuoteLink(rateId: string, reconcile = false) {
  const detail = record.value
  if (!detail || !canManageQuoteLink.value || quoteLinkBusy.value) return
  quoteLinkBusy.value = true; quoteLinkError.value = ''; quoteLinkMessage.value = ''
  const notice = toast.loading(toastText('actions.quoteLinking'))
  const linked = () => toast.update(notice, { type: 'success', title: toastText('actions.quoteLinked') })
  try {
    const result = reconcile
      ? await operationsApi.changeAcceptedQuoteLink(detail.id, rateId, detail.version, false, true)
      : await operationsApi.linkQuote(detail.id, rateId, detail.version)
    if (caseId.value !== detail.id) return
    quoteLinkMessage.value = result.status === 'ACCEPTED' ? 'Vínculo confirmado.' : 'Solicitud registrada; pendiente de confirmación de Pricing.'
    if (result.status === 'ACCEPTED') linked()
    else toast.update(notice, { type: 'info', title: toastText('actions.quoteLinkPending'), duration: 20_000 })
    quoteSelection.value = ''; quoteCandidates.value = []
    await load(true)
    for (let attempt = 0; result.requestId && attempt < 10; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1500))
      if (caseId.value !== detail.id || leaving) return
      if (record.value?.sourceQuoteOptionId === rateId && !pendingQuoteLink.value) {
        linked()
        return
      }
      const status = await operationsApi.pricingQuoteLinkStatus(result.requestId, rateId)
      if (status.status === 'LINK_REJECTED') {
        quoteLinkMessage.value = ''
        quoteLinkError.value = pricingIdtraLinkError({ code: status.reason })
        toast.update(notice, { type: 'error', title: toastText('actions.quoteLinkFailed'), message: quoteLinkError.value })
        await load(true)
        break
      }
      if (status.status === 'ACCEPTED') {
        quoteLinkMessage.value = 'Vínculo confirmado.'
        linked()
        await load(true)
        break
      }
    }
  } catch (error) {
    quoteLinkError.value = pricingIdtraLinkError(error)
    if (caseId.value === detail.id && toast.items.some(item => item.id === notice && item.type === 'loading'))
      toast.update(notice, { type: 'error', title: toastText('actions.quoteLinkFailed'), ...normalizeToastError(error, quoteLinkError.value) })
  } finally {
    if (toast.items.some(item => item.id === notice && item.type === 'loading')) toast.dismiss(notice)
    quoteLinkBusy.value = false
  }
}
const access = ref<OperationsCaseTab[]>([])
const costs = ref<OperationsCaseCost[]>([])
const costWorkspaceStageId = ref<string>()
const snapshotCosts = ref<OperationsSnapshotCost[]>([])
const commercialConditions = ref<OperationsCommercialConditions | null>(null)
const costError = ref(false)
const costStore = useOperationsCostStore()
const costChecks = computed<OperationsCostChecks | null>({
  get: () => costStore.checks[caseId.value] ?? null,
  set: value => {
    if (value) costStore.apply(value)
    else delete costStore.checks[caseId.value]
  },
})
const costChecksError = ref(false)
const checkBusy = ref(false)
const checkError = ref('')
const checkMessage = ref('')
const selectedMatchIds = ref<string[]>([])
const costBatchError = ref('')
let costBatchGeneration = 0
let costBatchRealtimePending = false
let costRealtimeVersion = 0
let costReadSequence = 0
const costBatchBusy = ref(false)
onBeforeUnmount(() => { ++costBatchGeneration; delete costStore.checks[caseId.value] })
watch(caseId, (_, previous) => { delete costStore.checks[previous] })
async function refreshCostProjection(lineIds: string[] = [], expectedVersion?: number, advanceCaseVersion = true) {
  const detail = record.value
  if (!detail || !auth.hasScope('operations.cost.read')) return
  const id = detail.id, actor = auth.userId, request = ++costReadSequence
  const active = () => request === costReadSequence && id === caseId.value && record.value?.id === id &&
    actor === auth.userId && auth.hasScope('operations.cost.read')
  let partial = lineIds.length > 0 && lineIds.length <= 100 && !!costChecks.value
  let update = await operationsApi.caseCostChecks(id, partial ? lineIds : [])
  if (!active() || update.version < record.value!.version) return
  const referenceDiffers = () => update.snapshotId !== costChecks.value?.snapshotId ||
    update.commercialRevision !== costChecks.value?.commercialRevision
  if (partial && (referenceDiffers() || update.version !== expectedVersion)) {
    partial = false
    update = await operationsApi.caseCostChecks(id)
  }
  if (!active() || update.version < record.value!.version) return
  if (referenceDiffers()) {
    const reference = await operationsApi.caseCosts(id)
    if (!active() || update.version < record.value!.version) return
    if (reference.costReferenceRevision !== update.commercialRevision) return
    snapshotCosts.value = reference.snapshotItems || []
    costs.value = reference.items
  }
  costStore.apply(update, partial)
  costChecksError.value = false
  if (advanceCaseVersion && record.value!.version < update.version) record.value!.version = update.version
  if (detail.sourceQuoteId) {
    const latest = await operationsApi.caseQuoteComparison(id).catch(() => null)
    if (active() && latest && latest.version >= (comparison.value?.version ?? 0)) comparison.value = latest
  }
}

async function finishCostMutation(lineIds: string[], version: number) {
  const id = caseId.value, user = auth.userId, generation = costBatchGeneration
  const active = () => id === caseId.value && user === auth.userId && generation === costBatchGeneration
  try {
    await refreshCostProjection(lineIds, version)
    if (!active()) return
    if (costBatchRealtimePending || costRealtimeVersion > (costChecks.value?.version ?? 0)) {
      const needsRecovery = costBatchRealtimePending
      costBatchRealtimePending = false
      costRealtimeVersion = 0
      if (needsRecovery) await load(true)
      else await Promise.all([refreshCostProjection(), refreshCommercialProjection(id)])
    }
  } catch {
    if (!active()) return
    if (record.value?.id === id && record.value.version < version) record.value.version = version
    costChecksError.value = true
    toast.warning('Costos guardados', 'No se pudo consultar su estado. Utiliza Actualizar.')
  }
}

const checkDraft = ref<{ caseId: string; lineId: string; description: string; currencyCode: string; currencyName: string | null; quoted: number; quantity: number | null; chargeBasis: string | null; snapshotId: string; commercialRevision: number; expectedVersion: number; baseline: string; status: 'MATCH' | 'CHANGED' | 'NOT_APPLICABLE' } | null>(null)
const checkActual = ref('')
const checkReason = ref('')
const checkSupplier = ref('')
const checkCurrency = ref('')
type ExtraCostRow = NonNullable<OperationsCostChecks['additionalCosts']>[number]
type ExtraCostForm = { supplierNeedsSelection: boolean; supplierChoiceId: string; key: string; lineId: string; description: string; supplierName: string; area: string; chargeBasis: string; quantity: string; unitCost: string; currencyCode: string; reason: string; sourceCostId: string | null; costDetailType: string | null }
const extraDraft = ref<{ caseId: string; lineId: string; snapshotId: string; commercialRevision: number; expectedVersion: number; editing: boolean } | null>(null)
const extraForms = ref<ExtraCostForm[]>([])
const extraBusy = ref(false)
const extraLoading = ref(false)
const extraError = ref('')
const extraCatalog = ref<OperationalCostOption[]>([])
const extraSelection = ref<string[]>([])
const extraSavedKeys = ref<string[]>([])
const extraSupplierOptions = ref<{ value: string; label: string; name: string }[]>([])
const extraSupplierError = ref('')
const canSelectExtraSupplier = computed(() => auth.hasScope(SRM_CONFIG_SCOPES.pricingSuppliersView))
const validExtraCurrency = (value: string) => /^[A-Z]{3}$/.test(value)
function setExtraSupplier(form: ExtraCostForm, value: string | number) {
  if (extraBusy.value || !form.supplierNeedsSelection || !canSelectExtraSupplier.value) return
  const option = extraSupplierOptions.value.find(item => item.value === String(value))
  form.supplierChoiceId = option?.value || ''
  form.supplierName = option?.name || ''
}
const extraAreaLabel = (value: string) => value === 'ORIGIN' ? 'Origen' : value === 'TRANSIT' ? 'Tránsito' : 'Destino'
const extraAreaOptions = computed(() => (costChecks.value?.additionalAreas || []).map(value => ({ value, label: extraAreaLabel(value) })))
const extraOptions = computed(() => extraCatalog.value.filter(row => !extraSavedKeys.value.includes(row.value)).map(row => ({ value: row.value, label: row.label })))
const extraQuantity = (form: ExtraCostForm) => Number(form.quantity)
const extraUnitCost = (form: ExtraCostForm) => Number(form.unitCost)
const extraTotal = (form: ExtraCostForm) => Number((extraQuantity(form) * extraUnitCost(form)).toFixed(4))
const extraStale = computed(() => !!extraDraft.value && (record.value?.version !== extraDraft.value.expectedVersion ||
  costChecks.value?.snapshotId !== extraDraft.value.snapshotId || costChecks.value?.commercialRevision !== extraDraft.value.commercialRevision))
function validExtraForm(form: ExtraCostForm) {
  const quantity = extraQuantity(form), unitCost = extraUnitCost(form), total = extraTotal(form)
  return !!form.description.trim() && form.description.trim().length <= 200 &&
    !!form.supplierName.trim() && form.supplierName.trim().length <= 200 &&
    (!form.supplierNeedsSelection || (canSelectExtraSupplier.value && extraSupplierOptions.value.some(item => item.value === form.supplierChoiceId && item.name === form.supplierName))) &&
    extraAreaOptions.value.some(x => x.value === form.area) && !!form.chargeBasis &&
    validExtraCurrency(form.currencyCode) &&
    Number.isFinite(quantity) && quantity > 0 && quantity <= 1000000000 &&
    Number.isFinite(unitCost) && unitCost > 0 && unitCost <= 1000000000 &&
    Number.isFinite(total) && total > 0 && total <= 1000000000 &&
    Math.abs(quantity * unitCost - total) < 0.0000001 &&
    !!form.reason.trim() && form.reason.trim().length <= 300
}
const extraValid = computed(() => !!extraDraft.value && !extraStale.value && !extraLoading.value &&
  extraForms.value.length > 0 && extraForms.value.every(validExtraForm))
watch(extraSelection, values => {
  if (!extraDraft.value || extraDraft.value.editing) return
  const existing = new Map(extraForms.value.map(form => [form.key, form]))
  extraForms.value = [...new Set(values)].flatMap(key => {
    const selected = extraCatalog.value.find(row => row.value === key)
    if (!selected || extraSavedKeys.value.includes(key)) return []
    const prior = existing.get(key)
    if (prior) return [prior]
    return [{
      key, lineId: crypto.randomUUID(), description: selected.name, supplierName: selected.supplierName || '',
      supplierNeedsSelection: !selected.supplierName?.trim(), supplierChoiceId: '',
      currencyCode: selected.currencyCode, chargeBasis: selected.chargeBasis,
      quantity: selected.quantity != null ? String(selected.quantity) : '', sourceCostId: selected.id,
      costDetailType: selected.costDetailType || null, unitCost: '', reason: '',
      area: selected.area && extraAreaOptions.value.some(x => x.value === selected.area)
        ? selected.area : extraAreaOptions.value.length === 1 ? extraAreaOptions.value[0]!.value : '',
    }]
  })
}, { flush: 'sync' })
function resetExtraDraft() {
  extraDraft.value = null; extraForms.value = []; extraSelection.value = []; extraSavedKeys.value = []
  extraCatalog.value = []; extraError.value = ''; extraLoading.value = false
  extraSupplierOptions.value = []; extraSupplierError.value = ''
}
async function openAdditionalCost(row?: ExtraCostRow) {
  const detail = record.value, context = costChecks.value
  if (!detail || !context?.snapshotId || context.commercialRevision == null || !extraAreaOptions.value.length || extraBusy.value || checkBusy.value || (row && !row.canEdit)) return
  resetExtraDraft()
  const draft = { caseId: detail.id, lineId: row?.lineId || crypto.randomUUID(), snapshotId: context.snapshotId,
    commercialRevision: context.commercialRevision, expectedVersion: detail.version, editing: !!row }
  extraDraft.value = draft
  if (row) {
    extraForms.value = [{ key: row.lineId, lineId: row.lineId, description: row.description, supplierName: row.supplierName,
      supplierNeedsSelection: false, supplierChoiceId: '',
      area: row.area, chargeBasis: row.chargeBasis, quantity: String(row.quantity), unitCost: String(row.unitCost),
      currencyCode: row.currencyCode, reason: row.reason, sourceCostId: row.sourceCostId ?? null, costDetailType: row.costDetailType ?? null }]
    return
  }
  extraLoading.value = true
  try {
    const items = await loadOperationalCostCatalog(openingData.value, detail.modalityCode)
    if (extraDraft.value?.lineId !== draft.lineId || caseId.value !== draft.caseId) return
    extraCatalog.value = items
    if (!items.length) extraError.value = 'No hay costos y recargos aplicables a la ruta, proveedor y equipo del trámite.'
    if (items.some(item => !item.supplierName?.trim())) {
      if (!canSelectExtraSupplier.value) {
        extraSupplierError.value = 'No tenés permiso para consultar proveedores SRM. Solicitá que se configure el proveedor del rubro en Pricing.'
      } else {
        try {
          const suppliers = await SrmApi.pricingSuppliers()
          if (extraDraft.value?.lineId !== draft.lineId || caseId.value !== draft.caseId || !canSelectExtraSupplier.value) return
          extraSupplierOptions.value = suppliers.filter(item => item.isActive && item.id && item.name?.trim()).map(item => ({ value: item.id, label: [item.name, item.code].filter(Boolean).join(' · '), name: item.name.trim() }))
          if (!extraSupplierOptions.value.length) extraSupplierError.value = 'No hay proveedores activos disponibles en SRM.'
        } catch {
          if (extraDraft.value?.lineId === draft.lineId) extraSupplierError.value = 'No se pudieron consultar los proveedores SRM. Revisá el catálogo antes de guardar.'
        }
      }
    }
  } catch (cause) {
    if (extraDraft.value?.lineId === draft.lineId) extraError.value = cause instanceof Error ? cause.message : 'No se pudo cargar el catálogo de costos y recargos.'
  } finally {
    if (extraDraft.value?.lineId === draft.lineId) extraLoading.value = false
  }
}
async function saveAdditionalCost() {
  const draft = extraDraft.value
  if (!draft || !extraValid.value || extraBusy.value || checkBusy.value || requestingReview.value || draft.caseId !== caseId.value) return
  const forms = extraForms.value.map(form => ({ ...form }))
  const generation = ++costBatchGeneration, userId = auth.userId, initialSequence = sequence
  const active = () => generation === costBatchGeneration && caseId.value === draft.caseId &&
    auth.userId === userId && auth.hasScope('operations.cost.read') && record.value?.id === draft.caseId &&
    extraDraft.value?.lineId === draft.lineId
  let version = draft.expectedVersion, failure = ''
  const saved = new Set<string>()
  extraBusy.value = true; costBatchBusy.value = true; costBatchRealtimePending = false
  extraError.value = ''; checkMessage.value = ''
  try {
    for (const form of forms) {
      if (!active() || sequence !== initialSequence || record.value?.version !== draft.expectedVersion ||
          costChecks.value?.snapshotId !== draft.snapshotId || costChecks.value?.commercialRevision !== draft.commercialRevision) {
        throw new Error('El expediente cambió durante el registro.')
      }
      const result = await operationsApi.saveAdditionalCost(draft.caseId, form.lineId, { expectedVersion: version,
        snapshotId: draft.snapshotId, commercialRevision: draft.commercialRevision, reason: form.reason.trim(),
        additional: { description: form.description.trim(), supplierName: form.supplierName.trim(), area: form.area,
          chargeBasis: form.chargeBasis, quantity: extraQuantity(form), unitCost: extraUnitCost(form), currencyCode: form.currencyCode,
          sourceCostId: form.sourceCostId, costDetailType: form.costDetailType } })
      saved.add(form.key)
      if ((result.duplicate ? result.version !== version : result.version <= version)) {
        throw new Error('La versión del expediente cambió. Revisa los cargos pendientes.')
      }
      version = result.version
    }
  } catch (cause) {
    failure = cause instanceof Error ? cause.message : 'No se pudieron guardar todos los cargos adicionales.'
  } finally {
    try {
      if (active()) {
        await finishCostMutation(failure ? [] : forms.map(form => form.lineId), version)
        if (active()) {
          // Stable UUIDs identify creates even when the server committed but its response was lost.
          if (!draft.editing && costChecks.value?.snapshotId === draft.snapshotId &&
              costChecks.value?.commercialRevision === draft.commercialRevision) {
            for (const form of forms) {
              if (costChecks.value?.additionalCosts?.some(row => row.lineId === form.lineId)) saved.add(form.key)
            }
          }
          if (saved.size === forms.length) {
            toast.success('Cargos adicionales guardados')
            resetExtraDraft()
            checkMessage.value = saved.size + ' cargo(s) adicional(es) guardado(s). Revise y envíe las diferencias a Pricing.'
          } else {
            extraSavedKeys.value = [...new Set([...extraSavedKeys.value, ...saved])]
            extraSelection.value = extraSelection.value.filter(key => !saved.has(key))
            extraForms.value = extraForms.value.filter(form => !saved.has(form.key))
            if (extraDraft.value) extraDraft.value.expectedVersion = version
            // If a response was lost after commit, only adopt the reconciled version
            // when the exact newly persisted UUIDs account for every increment.
            const reconciledVersion = draft.expectedVersion + saved.size
            if (!draft.editing && extraDraft.value && record.value?.version === reconciledVersion &&
                costChecks.value?.snapshotId === draft.snapshotId && costChecks.value?.commercialRevision === draft.commercialRevision) {
              extraDraft.value.expectedVersion = reconciledVersion
            }
            extraError.value = saved.size + ' de ' + forms.length + ' cargos guardados. ' + (failure || 'Revisa los cargos pendientes.')
          }
        }
      }
    } finally {
      extraBusy.value = false; costBatchBusy.value = false; costBatchRealtimePending = false
    }
  }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], resetExtraDraft)
const additionalCostRows = computed(() => (costChecks.value?.additionalCosts || []).map(row => ({ ...row, id: row.lineId })))
const additionalCostColumns: DhTableColumn<(typeof additionalCostRows.value)[number]>[] = [
  { key: 'description', label: 'Cargo adicional' }, { key: 'area', label: 'Área' },
  { key: 'supplierName', label: 'Proveedor' }, { key: 'amount', label: 'Costo real', align: 'right' },
  { key: 'actions', label: 'Acción' },
]
const checkById = computed(() => new Map((costChecks.value?.items || []).map(item => [item.lineId.toLowerCase(), item])))
const costCheckBaseline = (item: OperationsCostCheck) =>
  JSON.stringify([item.stageId, item.allocated, item.status, item.actualAmount, item.requestedCurrency, item.reason, item.supplierName, item.checkedAtUtc])
function openCostCheck(row: { id: string; description: string | null; currencyCode: string | null; currencyName: string | null; costAmount: number | null; supplierName: string | null; quantity: number | null; chargeBasis?: string | null }, item: OperationsCostCheck, status: 'MATCH' | 'CHANGED' | 'NOT_APPLICABLE') {
  const detail = record.value, context = costChecks.value
  if (!detail || !context?.snapshotId || context.commercialRevision == null || !item.canValidate || row.costAmount == null || !row.currencyCode || checkBusy.value) return
  checkDraft.value = { caseId: detail.id, lineId: row.id, description: row.description || 'Rubro', currencyCode: row.currencyCode, currencyName: row.currencyName, quoted: row.costAmount,
    quantity: row.quantity, chargeBasis: row.chargeBasis ?? null, baseline: costCheckBaseline(item), snapshotId: context.snapshotId, commercialRevision: context.commercialRevision, expectedVersion: detail.version, status }
  checkActual.value = String(status === 'NOT_APPLICABLE' ? 0 : item.actualAmount ?? row.costAmount)
  checkReason.value = status === 'NOT_APPLICABLE' ? '' : item.reason || ''
  checkSupplier.value = item.supplierName ?? row.supplierName ?? ''
  checkCurrency.value = currency(status === 'CHANGED' ? item.requestedCurrency || row.currencyCode : row.currencyCode,
    status === 'CHANGED' && item.requestedCurrency && item.requestedCurrency !== row.currencyCode ? undefined : row.currencyName)
  checkError.value = ''; checkMessage.value = ''
}
const actualCheckAmount = computed(() => /^\d+(?:[.,]\d+)?$/.test(checkActual.value.trim()) ? Number(checkActual.value.trim().replace(',', '.')) : null)
const checkCurrencyChanged = computed(() => checkDraft.value?.status === 'CHANGED' && !!checkCurrency.value &&
  checkCurrency.value !== currency(checkDraft.value.currencyCode, checkDraft.value.currencyName))
const checkDifference = computed(() => checkDraft.value && !checkCurrencyChanged.value && actualCheckAmount.value !== null && Number.isFinite(actualCheckAmount.value)
  ? actualCheckAmount.value - checkDraft.value.quoted : null)
const checkDraftValid = computed(() => !!checkDraft.value && (checkDraft.value.status === 'MATCH' ||
  (actualCheckAmount.value !== null && Number.isFinite(actualCheckAmount.value) && actualCheckAmount.value >= 0 &&
    actualCheckAmount.value <= 1000000000 && (checkCurrencyChanged.value ? currencyOptions.value.some(option => option.value === checkCurrency.value) : checkDifference.value !== 0) && !!checkReason.value.trim() &&
    checkReason.value.trim().length <= (checkDraft.value.status === 'NOT_APPLICABLE' ? 1989 : 2000))))
async function saveCostCheck() {
  const draft = checkDraft.value
  if (!draft || !checkDraftValid.value || checkBusy.value || draft.caseId !== caseId.value || extraBusy.value || requestingReview.value) return
  const actor = auth.userId
  checkBusy.value = true; costBatchBusy.value = true; checkError.value = ''
  try {
    const save = (expectedVersion: number) => operationsApi.saveCostCheck(draft.caseId, draft.lineId, {
      expectedVersion, snapshotId: draft.snapshotId, commercialRevision: draft.commercialRevision,
      status: draft.status === 'NOT_APPLICABLE' ? 'CHANGED' : draft.status, actualAmount: draft.status === 'MATCH' ? null : actualCheckAmount.value,
      reason: draft.status === 'NOT_APPLICABLE' ? 'No aplica: ' + checkReason.value.trim() : draft.status !== 'MATCH' ? checkReason.value.trim() : null,
      supplierName: draft.status === 'CHANGED' ? checkSupplier.value.trim() : undefined,
      requestedCurrency: checkCurrencyChanged.value ? checkCurrency.value : undefined,
    })
    let saved
    const contextVersion = costChecks.value?.version ?? draft.expectedVersion
    const currentLine = checkById.value.get(draft.lineId.toLowerCase())
    const currentReference = costChecks.value?.snapshotId === draft.snapshotId &&
      costChecks.value.commercialRevision === draft.commercialRevision
    const expectedVersion = currentReference && currentLine && costCheckBaseline(currentLine) === draft.baseline
      ? Math.max(draft.expectedVersion, contextVersion) : draft.expectedVersion
    try {
      saved = await save(expectedVersion)
    } catch (cause) {
      if (!(cause instanceof ApiError) || !['OPERATIONS_CASE_VERSION_CONFLICT','OPERATIONS_COST_CONCURRENT_UPDATE'].includes(cause.code || '')) throw cause
      await refreshCostProjection()
      const current = record.value
      const context = costChecks.value
      const line = checkById.value.get(draft.lineId.toLowerCase())
      if (caseId.value !== draft.caseId || auth.userId !== actor || checkDraft.value !== draft ||
          current?.id !== draft.caseId || current.version <= expectedVersion || context?.snapshotId !== draft.snapshotId ||
          context.commercialRevision !== draft.commercialRevision || !line ||
          !line.canValidate || costCheckBaseline(line) !== draft.baseline)
        throw cause
      saved = await save(current.version)
    }
    if (caseId.value !== draft.caseId || auth.userId !== actor) return
    checkDraft.value = null
    await finishCostMutation([draft.lineId], saved.version)
    if (caseId.value === draft.caseId && auth.userId === actor) toast.success(draft.status === 'MATCH' ? 'Costo validado' : 'Diferencia guardada')
    if (caseId.value === draft.caseId && auth.userId === actor) checkMessage.value = draft.status === 'MATCH' ? 'Costo validado.' : 'Diferencia guardada. Consulta el estado del envío en la comparación comercial.'
  } catch (cause) {
    if (caseId.value === draft.caseId && auth.userId === actor)
      checkError.value = cause instanceof ApiError && cause.code === 'OPERATIONS_CASE_VERSION_CONFLICT'
        ? 'El expediente cambió desde que abrió el rubro. Sus datos siguen en el formulario. Revise el costo vigente antes de confirmar.'
        : cause instanceof Error ? cause.message : 'No se pudo guardar la validación.'
    if (caseId.value === draft.caseId && auth.userId === actor) toast.error('No se pudo validar el costo.', checkError.value)
  } finally { checkBusy.value = false; costBatchBusy.value = false }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => {
  costWorkspaceStageId.value = undefined
  changeCustomerOpen.value = false; changeCustomerDraft.value = null; ++customerLookupGeneration; changeCustomerOptions.value = []
  ++costBatchGeneration; ++costReadSequence; costRealtimeVersion = 0
  selectedMatchIds.value = []; costBatchError.value = ''
  costChecks.value = null; checkDraft.value = null; checkError.value = ''; checkMessage.value = ''
})
const costRows = computed(() => (snapshotCosts.value.length ? snapshotCosts.value.map(cost => ({ ...cost })) : costs.value.map(cost => ({ ...cost, currencyName: null, quantity: null, unitCost: null, taxAmount: null, saleTotal: null, chargeBasis: null, costDetailType: null, commercialCategory: null, utility: null, margin: null }))).map(cost => ({ ...cost, validation: checkById.value.get(cost.id.toLowerCase()) })))
type CostValidationRow = (typeof costRows.value)[number]
const canSelectMatch = (row: CostValidationRow) => !!row.validation?.canValidate && !['MATCH', 'UPDATED'].includes(row.validation.status) &&
  row.costAmount != null && Number.isFinite(row.costAmount) && !!row.currencyCode
const costWorkspaceRows = computed(() => costWorkspaceStageId.value
  ? costRows.value.filter(row => row.validation?.stageId === costWorkspaceStageId.value)
  : costRows.value)
const pendingMatchIds = computed(() => costWorkspaceRows.value.filter(row => canSelectMatch(row) && row.validation?.status === 'PENDING').map(row => row.id))
const allPendingSelected = computed(() => pendingMatchIds.value.length > 0 && pendingMatchIds.value.every(id => selectedMatchIds.value.includes(id)))
const costSelectionBlocked = computed(() => checkBusy.value || extraBusy.value || requestingReview.value || !!checkDraft.value)
function toggleCostMatch(row: CostValidationRow, checked: boolean) {
  if (costSelectionBlocked.value || !canSelectMatch(row)) return
  selectedMatchIds.value = checked ? [...new Set([...selectedMatchIds.value, row.id])] : selectedMatchIds.value.filter(id => id !== row.id)
  costBatchError.value = ''; checkMessage.value = ''
}
function toggleAllPendingMatches(checked: boolean) {
  if (costSelectionBlocked.value) return
  const pending = new Set(pendingMatchIds.value)
  selectedMatchIds.value = checked ? [...new Set([...selectedMatchIds.value, ...pending])] : selectedMatchIds.value.filter(id => !pending.has(id))
  costBatchError.value = ''; checkMessage.value = ''
}
watch([() => costChecks.value?.snapshotId, () => costChecks.value?.commercialRevision, () => auth.hasScope('operations.cost.read')], () => {
  if (!costBatchBusy.value && selectedMatchIds.value.length) {
    selectedMatchIds.value = []
    costBatchError.value = 'La referencia cambió. Revisa los costos y vuelve a seleccionar.'
  }
})
watch(checkById, (current, previous) => {
  if (costBatchBusy.value || !selectedMatchIds.value.length) return
  const retained = selectedMatchIds.value.filter(id => {
    const before = previous.get(id.toLowerCase()), after = current.get(id.toLowerCase())
    return before && after?.canValidate && costCheckBaseline(before) === costCheckBaseline(after)
  })
  if (retained.length !== selectedMatchIds.value.length) {
    selectedMatchIds.value = retained
    costBatchError.value = 'Algunos rubros seleccionados cambiaron. Revisa la selección vigente.'
  }
})
async function saveSelectedCostChecks() {
  const detail = record.value, context = costChecks.value
  if (!detail || !context?.snapshotId || context.commercialRevision == null || costSelectionBlocked.value || !selectedMatchIds.value.length) return
  const editable = new Set(costWorkspaceRows.value.filter(canSelectMatch).map(row => row.id))
  const ids = selectedMatchIds.value.filter(id => editable.has(id))
  if (ids.length !== selectedMatchIds.value.length) {
    selectedMatchIds.value = ids
    costBatchError.value = 'Algunos costos seleccionados cambiaron. Revisa la selección vigente.'
    return
  }
  const generation = ++costBatchGeneration, userId = auth.userId, initialSequence = sequence
  const caseIdAtStart = detail.id, snapshotId = context.snapshotId, revision = context.commercialRevision
  const active = () => generation === costBatchGeneration && caseId.value === caseIdAtStart && auth.userId === userId && auth.hasScope('operations.cost.read') && record.value?.id === caseIdAtStart
  const savedIds = new Set<string>()
  let version = detail.version, saved = 0, failure = ''
  checkBusy.value = true; costBatchBusy.value = true; costBatchRealtimePending = false
  costBatchError.value = ''; checkMessage.value = ''
  const progress = toast.loading(toastText('actions.costChecksSaving'))
  let traceId: string | undefined
  try {
    for (const lineId of ids) {
      if (!active() || sequence !== initialSequence || record.value?.version !== detail.version ||
          costChecks.value?.snapshotId !== snapshotId || costChecks.value?.commercialRevision !== revision) {
        throw new Error('El expediente cambió durante la validación.')
      }
      const result = await operationsApi.saveCostCheck(caseIdAtStart, lineId, {
        expectedVersion: version, snapshotId, commercialRevision: revision, status: 'MATCH', actualAmount: null, reason: null,
      })
      saved++; savedIds.add(lineId)
      // A duplicate response may carry a newer version from an unrelated concurrent change.
      // Do not adopt that version and overwrite a subsequently changed cost.
      if ((result.duplicate ? result.version !== version : result.version <= version)) {
        throw new Error('La versión del expediente cambió. Revisa las coincidencias restantes.')
      }
      version = result.version
    }
  } catch (cause) {
    const details = normalizeToastError(cause, toastText('actions.costChecksFailed'))
    failure = details.message
    traceId = details.traceId
  } finally {
    try {
      if (active()) {
        selectedMatchIds.value = selectedMatchIds.value.filter(id => !savedIds.has(id))
        await finishCostMutation(failure ? [] : [...savedIds], version)
        if (active()) {
          const summary = toastText('actions.costChecksSummary', { saved, total: ids.length })
          if (failure) costBatchError.value = summary + ' ' + failure
          toast.update(progress, {
            type: failure ? (saved ? 'warning' : 'error') : 'success',
            title: toastText(failure ? 'actions.costChecksFailed' : 'actions.costChecksSaved'),
            message: failure ? costBatchError.value : summary,
            traceId,
          })
        }
      }
    } finally {
      if (!active()) toast.dismiss(progress)
      costBatchBusy.value = false; checkBusy.value = false; costBatchRealtimePending = false
    }
  }
}
function amountLabel(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : 'Por confirmar'
}
const costStatusLabels: Record<OperationsCostCheck['status'], string> = {
  PENDING: 'Pendiente de validación', MATCH: 'Validado', CHANGED: 'Con discrepancia',
  SENT_TO_PRICING: 'Enviado a Pricing', IN_REVIEW: 'En revisión', UPDATED: 'Actualizado',
}
const closedCost = (status?: OperationsCostCheck['status']) => status === 'MATCH' || status === 'UPDATED'
const costGroups = computed(() => ([
  { key: 'ORIGIN', title: 'Origen' }, { key: 'DESTINATION', title: 'Destino' },
  { key: 'UNKNOWN', title: 'Responsabilidad por confirmar' },
] as const).map(group => {
  const rows = costWorkspaceRows.value.filter(row => (row.validation?.area || 'UNKNOWN') === group.key)
  const totals = new Map<string, { code: string; quoted: number | null; confirmed: number | null; requested: number | null }>()
  function add(code: string, field: 'quoted' | 'confirmed' | 'requested', amount: number | null | undefined) {
    if (amount == null || !Number.isFinite(amount)) return
    const label = code || 'Moneda por identificar'
    const total = totals.get(label) ?? { code: label, quoted: null, confirmed: null, requested: null }
    total[field] = (total[field] ?? 0) + amount
    totals.set(label, total)
  }
  for (const row of rows) {
    const code = currencyValue(row.currencyCode, row.currencyName)
    add(code, 'quoted', row.costAmount)
    add(code, 'confirmed', row.validation?.confirmedAmount)
    if (!closedCost(row.validation?.status)) {
      add(currencyValue(row.validation?.requestedCurrency) || code, 'requested', row.validation?.requestedAmount)
    }
  }
  if (!costWorkspaceStageId.value) {
    for (const row of additionalCostRows.value.filter(row => row.area === group.key)) {
      add(currencyValue(row.currencyCode), 'requested', row.amount)
    }
    const pickup = costChecks.value?.pickup
    if (group.key === 'ORIGIN' && pickup) add(currencyValue(pickup.currencyCode), 'requested', pickup.amount)
  }
  return { ...group, rows, totals: [...totals.values()],
    validated: rows.filter(row => closedCost(row.validation?.status)).length }
}).filter(group => group.rows.length || group.totals.length))
const costColumns = computed<DhTableColumn<CostValidationRow>[]>(() => [
  { key: 'description', label: 'Rubro', width: '16rem' },
  { key: 'costDetailType', label: 'Categoría', width: '7rem' },
  { key: 'unitCost', label: 'Cálculo', width: '8rem' },
  { key: 'supplierName', label: 'Proveedor', width: '9rem' },
  { key: 'costAmount', label: 'Cotizado', align: 'right', width: '8rem' },
  { key: 'actual', label: 'Confirmado', align: 'right', width: '8rem' },
  { key: 'request', label: 'Solicitado', align: 'right', width: '9rem' },
  ...(auth.hasScope('operations.finance.manage') ? [{ key: 'commercial', label: 'Venta y rentabilidad', width: '10rem' }] : []),
  { key: 'validation', label: 'Validación', width: '9rem' },
])
const collapsedCostGroups = ref<string[]>([])
watch(caseId, () => { collapsedCostGroups.value = [] })
function toggleCostGroup(key: string) {
  collapsedCostGroups.value = collapsedCostGroups.value.includes(key)
    ? collapsedCostGroups.value.filter(group => group !== key)
    : [...collapsedCostGroups.value, key]
}
const commercialReviews = ref<OperationsServiceReviewDashboard | null>(null)
const contacts = ref<OperationsContact[]>([])
const contactsError = ref(false)
const contactsLoading = ref(false)
const comparison = ref<OperationsQuoteComparison | null>(null)
const comparisonError = ref(false)
const reviewComment = ref('')
const requestingReview = ref(false)
const reviewDraftChanged = ref(false)
const reviewFeedback = ref('')
const openCommercialReview = computed(() => activeCommercialReview(comparison.value))
const reviewCargoOpen = ref(false)
const reviewRouteOpen = ref(false)
const reviewCargoStage = computed(() => level('COORDINACION_ORIGEN') === 'EDITABLE' ? 'COORDINACION_ORIGEN' :
  level('DOCUMENTACION') === 'EDITABLE' ? 'DOCUMENTACION' : null)
const reviewCorrectionLabels = computed(() => {
  const review = openCommercialReview.value
  return review?.correction?.fields.map(field => review.rows?.find(row => row.field === field)?.label || field) || []
})
let reviewGeneration = 0
const returnedPricingReviewId = computed(() => typeof route.query.pricingReview === 'string' ? route.query.pricingReview : '')
const returnedPricingReview = computed(() => comparison.value?.history.find(review => review.id === returnedPricingReviewId.value))
const comparisonRows = computed(() => (comparison.value?.rows || []).map(row => ({ ...row, id: row.field })))
const comparisonColumns: DhTableColumn<OperationsQuoteComparisonRow>[] = [
  { key: 'label', label: 'Dato comercial' },
  { key: 'quoted', label: 'QUO aceptada' },
  { key: 'current', label: 'Trámite actual' },
  { key: 'status', label: 'Comparación' },
]
const comparisonCounts = computed(() => commercialComparisonCounts(comparisonRows.value))
const discrepancyCount = computed(() => comparisonCounts.value.changed)
const pendingReviewRows = computed(() => comparison.value?.draft?.rows ?? [])
const reviewSubmissionBlocked = computed(() => {
  const current = comparison.value
  if (!current?.canRequest) return 'Solicita el envío a un responsable autorizado del trámite.'
  if (current.pendingServiceReview) return 'Hay una revisión de servicio abierta. Resuélvela en Pricing antes de enviar el borrador.'
  if (current.costPermissionRequired) return 'El borrador incluye costos. Solicita el envío a un responsable con acceso a costos.'
  if (!current.draft || !pendingReviewRows.value.length) return 'Guarda al menos un cambio comercial para enviarlo.'
  if (checkBusy.value || extraBusy.value) return 'Espera a que termine el guardado de costos.'
  if (reviewComment.value.trim().length > 300) return 'Acorta el motivo opcional a 300 caracteres.'
  return ''
})
function draftCostDifference(row: OperationsQuoteComparisonRow) {
  const cost = row.costValue
  if (!cost) return '—'
  const line = snapshotCosts.value.find(item => item.id.toLowerCase() === row.field.slice(5).toLowerCase())
  const code = currencyValue(cost.currencyCode, line?.currencyCode === cost.currencyCode ? line.currencyName : undefined)
  if (cost.quotedCurrencyCode) return code || 'Moneda por identificar'
  const delta = cost.actual - cost.quoted
  return [code || 'Moneda por identificar', (delta > 0 ? '+' : '') + amountLabel(delta)].join(' ')
}

const draftQuoteNumber = computed(() => workspace.value?.quotes.find(quote =>
  quote.quoteOptionId === comparison.value?.draft?.acceptedOptionId)?.quoteNumber || 'QUO vinculada')
const draftColumns = [
  { key: 'label', label: 'Concepto' },
  { key: 'changeType', label: 'Modificación' },
  { key: 'quoted', label: 'Valor comercial' },
  { key: 'current', label: 'Valor operativo' },
  { key: 'amount', label: 'Moneda y diferencia' },
  { key: 'reason', label: 'Motivo' },
]
const costReviewRows = computed(() => pendingReviewRows.value.filter(row => row.field.startsWith('cost:')))
const unconfirmedCount = computed(() => comparisonCounts.value.unconfirmed)
const comparisonFilter = ref('ATTENTION')
const quoSection = ref('summary')
const quoSections = computed(() => [
  { key: 'summary', label: 'Resumen y diferencias' },
  ...(auth.hasScope('operations.cost.read') ? [{ key: 'costs', label: 'Validación de costos' }] : []),
  { key: 'services', label: 'Servicios' },
  { key: 'detail', label: 'Detalle de la QUO' },
])
const comparisonFilters = computed(() => [
  { key: 'ATTENTION', label: `Por revisar (${unconfirmedCount.value + discrepancyCount.value})` },
  { key: 'ALL', label: `Todos (${comparisonRows.value.length})` },
  { key: 'MATCH', label: `Coinciden (${comparisonCounts.value.match})` },
  { key: 'UNCONFIRMED', label: `Por confirmar (${unconfirmedCount.value})` },
  { key: 'CHANGED', label: `Diferencias (${discrepancyCount.value})` },
])
const visibleComparisonRows = computed(() => comparisonRows.value.filter(row => comparisonFilter.value === 'ALL' || (comparisonFilter.value === 'ATTENTION' ? ['UNCONFIRMED', 'CHANGED'].includes(row.status) : row.status === comparisonFilter.value)))
const confirmedHold = computed(() => isOperationsCaseOnHold(record.value?.status))
const canOpenComparison = computed(() => ['EDITABLE', 'READ_ONLY'].includes(level('QUO')))
const selectedContacts = computed(() => new Set(Array.isArray(openingData.value.contactIds) ? openingData.value.contactIds.map(String) : []))
const financialQuote = computed(() => workspace.value?.quotes.find(quote =>
  quote.isPrimary && (quote.status === 'ACCEPTED' || quote.status === 'LINKED') &&
  quote.quoteId === record.value?.sourceQuoteId && quote.quoteOptionId === record.value?.sourceQuoteOptionId &&
  quote.snapshotVersion > 0))
const quoteData = computed(() => mergeCommercialOpening({}, workspace.value?.commercialData, supplemental.value))
const quoteFieldGroups = computed(() => [
  { title: 'Información comercial', fields: [['Cliente', 'clientName'], ['Ejecutivo comercial', 'executiveName'], ['Tipo de embarque', 'shipmentType'], ['Transporte', 'transportType'], ['Incoterm', 'incoterm'], ['Operación', 'provenance']] },
  { title: 'Ruta cotizada', fields: [['POL · Origen', 'pol'], ['POE · Entrada', 'poe'], ['POD · Destino', 'pod'], ['Código POL', 'polCode'], ['Código POE', 'poeCode'], ['Código POD', 'podCode'], ['Ruta de naviera', 'carrierRoute']] },
  { title: 'Proveedores y referencias', fields: [['Naviera', 'carrierReference'], ['Agente / co-loader', 'agentReference'], ['Agente de consolidación', 'lclGroupAgentReference'], ['Merchant', 'merchantReference'], ['Número de consolidado', 'consolidationNumber'], ['Referencias', 'quoteReferences']] },
  { title: 'Mercancía cotizada', fields: [['Descripción de mercancía', 'cargoDescription'], ['Bultos', 'packageCount'], ['Paletas', 'palletCount'], ['Cantidad cobrable', 'chargeableQuantity'], ['Sobrepeso', 'overweight']] },
  { title: 'Vigencia y tránsito', fields: [['Tránsito cotizado', 'transitTime'], ['Días libres', 'freeDays'], ['Válida desde', 'validFrom'], ['Válida hasta', 'validTo']] },
  { title: 'Direcciones y observaciones', fields: [['Dirección de recolecta', 'pickupAddress'], ['Dirección de entrega', 'destinationAddress'], ['Comentarios de naviera', 'carrierComments']] },
].map(group => ({ title: group.title, fields: group.fields.map(([label, key]) => ({ label: label!, value: openingField(key!, quoteData.value) })).filter(field => field.value !== '') })).filter(group => group.fields.length))
const quoteOverviewFields = computed(() => [
  { label: 'Embarque', value: [openingField('shipmentType', quoteData.value), openingField('transportType', quoteData.value)].filter(Boolean).join(' · ') },
  { label: 'Incoterm', value: openingField('incoterm', quoteData.value) },
  { label: 'Naviera / transportista', value: openingField('carrierReference', quoteData.value) },
  { label: 'Agente', value: openingField('agentReference', quoteData.value) },
  { label: 'Tránsito cotizado', value: openingField('transitTime', quoteData.value) },
  { label: 'Días libres', value: openingField('freeDays', quoteData.value) },
].filter(field => field.value !== ''))
const quoteRouteFields = computed(() => [['POL · Origen', 'pol'], ['POE · Entrada', 'poe'], ['POD · Destino', 'pod']].map(([label, key]) => ({ label: label!, value: openingField(key!, quoteData.value) })).filter(field => field.value !== ''))
const quoteServices = computed(() => serviceLabels(quoteData.value))
const quoteServiceProposals = computed(() => (commercialReviews.value?.services ?? []).filter(service => service.source === 'QUOTE_PROPOSAL'))
const canProposeQuoteService = computed(() => !!record.value?.sourceQuoteId && !!comparison.value?.hasSnapshot && !!comparison.value?.canRequest && commercialReviews.value !== null)
const quoteServiceDraft = ref<{ caseId: string; quoteOptionId: string; idempotencyKey: string; catalogServiceIds: string[]; remove: boolean; retryKeys: Record<string, string>; reason: string } | null>(null)
const quoteServiceCatalog = ref<CatalogItemSelectDto[]>([])
const quoteServiceLoading = ref(false)
const quoteServiceBusy = ref(false)
const quoteServiceError = ref('')
const quoteServiceOptions = computed(() => {
  const registered = commercialReviews.value?.services ?? []
  const removing = quoteServiceDraft.value?.remove
  return quoteServiceCatalog.value.filter(item => {
    const existing = registered.filter(service => service.pricingServiceId?.toLowerCase() === item.id.toLowerCase() ||
      service.serviceCode?.toLowerCase() === item.code.toLowerCase())
    const proposed = existing.filter(service => service.source === 'QUOTE_PROPOSAL').at(-1)
    const included = proposed ? !['PENDING_REMOVAL', 'RESOLVED_REMOVAL'].includes(proposed.reviewStatus) : existing.length > 0
    return removing ? included : item.isActive && !included
  }).map(item => ({ value: item.id, label: item.label || item.value }))
})
const quoteServiceValid = computed(() => !!quoteServiceDraft.value && canProposeQuoteService.value &&
  record.value?.sourceQuoteOptionId === quoteServiceDraft.value.quoteOptionId &&
  quoteServiceDraft.value.catalogServiceIds.length > 0 && quoteServiceDraft.value.catalogServiceIds.length <= 50 &&
  new Set(quoteServiceDraft.value.catalogServiceIds).size === quoteServiceDraft.value.catalogServiceIds.length &&
  quoteServiceDraft.value.catalogServiceIds.every(id => quoteServiceOptions.value.some(item => item.value === id)) &&
  quoteServiceDraft.value.reason.trim().length >= 10 && quoteServiceDraft.value.reason.trim().length <= 300)
function resetQuoteServiceProposal() {
  quoteServiceDraft.value = null; quoteServiceCatalog.value = []; quoteServiceLoading.value = false
  quoteServiceBusy.value = false; quoteServiceError.value = ''
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], resetQuoteServiceProposal)
async function openQuoteServiceProposal(remove = false) {
  const detail = record.value
  if (!detail?.sourceQuoteOptionId || !canProposeQuoteService.value || quoteServiceBusy.value) return
  resetQuoteServiceProposal()
  const idempotencyKey = crypto.randomUUID()
  quoteServiceDraft.value = { caseId: detail.id, quoteOptionId: detail.sourceQuoteOptionId, idempotencyKey, catalogServiceIds: [], remove, retryKeys: {}, reason: '' }
  quoteServiceLoading.value = true
  const active = () => quoteServiceDraft.value?.idempotencyKey === idempotencyKey
  try {
    const items = await CatalogItemsService.select({ catalogGroupSlug: 'pricing-services' })
    if (active()) quoteServiceCatalog.value = items
  } catch {
    if (active()) quoteServiceError.value = 'No se pudo consultar el catálogo de servicios.'
  } finally {
    if (active()) quoteServiceLoading.value = false
  }
}
async function saveQuoteServiceProposal() {
  const draft = quoteServiceDraft.value
  const detail = record.value
  if (!draft || !detail || !quoteServiceValid.value || quoteServiceBusy.value) return
  const actor = auth.userId
  const active = () => caseId.value === draft.caseId && auth.userId === actor && quoteServiceDraft.value?.idempotencyKey === draft.idempotencyKey
  quoteServiceBusy.value = true; quoteServiceError.value = ''
  try {
    const quoteProposalItems = draft.catalogServiceIds.map(catalogServiceId => ({
      catalogServiceId, remove: draft.remove, idempotencyKey: (draft.retryKeys[catalogServiceId] ??= crypto.randomUUID()),
    }))
    const save = (expectedVersion: number) => operationsApi.proposeQuoteServices(draft.caseId, {
      expectedVersion, expectedQuoteOptionId: draft.quoteOptionId,
      idempotencyKey: draft.idempotencyKey, quoteProposalItems, reason: draft.reason.trim(),
    })
    const expectedVersion = Math.max(detail.version, comparison.value?.version ?? 0)
    try {
      await save(expectedVersion)
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.code !== 'OPERATIONS_CASE_VERSION_CONFLICT') throw cause
      const current = await operationsApi.caseDetail(draft.caseId)
      if (!active() || current.sourceQuoteOptionId !== draft.quoteOptionId || current.version <= expectedVersion) throw cause
      await save(current.version)
    }
    if (!active()) return
    if (!reviewComment.value.trim()) reviewComment.value = draft.reason.trim()
    resetQuoteServiceProposal()
    try {
      await refreshCommercialProjection(draft.caseId)
      if (caseId.value === draft.caseId && auth.userId === actor) toast.success(toastText('actions.quoteServicesSaved'))
    } catch {
      if (caseId.value === draft.caseId && auth.userId === actor)
        toast.warning('Servicios guardados', 'No se pudo actualizar el estado comercial. Utiliza Actualizar.')
    }
  } catch (cause) {
    if (active()) {
      quoteServiceError.value = cause instanceof Error ? cause.message : 'No se pudieron registrar los servicios.'
      toast.backendError(cause, undefined, toastText('actions.quoteServicesFailed'))
    }
  } finally {
    if (active()) quoteServiceBusy.value = false
  }
}
let commercialProjectionSequence = 0
async function refreshCommercialProjection(id: string) {
  const actor = auth.userId
  const sequence = ++commercialProjectionSequence
  const [latest, services] = await Promise.all([
    operationsApi.caseQuoteComparison(id),
    operationsApi.caseServicesAndReviews(id),
  ])
  if (sequence !== commercialProjectionSequence || caseId.value !== id || auth.userId !== actor ||
      record.value?.id !== id || latest.version < Math.max(record.value.version, comparison.value?.version ?? 0)) return
  comparison.value = latest
  comparisonError.value = false
  commercialReviews.value = services
}
const quoteEquipment = computed(() => Array.isArray(quoteData.value.equipment)
  ? quoteData.value.equipment.map(x => {
      const item = x as Record<string, unknown>
      return [readable(item.quantity), readable(item.equipmentName) || readable(item.equipmentType)].filter(Boolean).join(' × ')
    }).filter(Boolean) : [])
const quoteCargoRows = computed(() => Array.isArray(quoteData.value.cargoLines)
  ? quoteData.value.cargoLines.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)).map((x, index) => ({
      id: String(index), description: readable(x.description) || 'Sin descripción registrada',
      packages: readable(x.packages) || '—', pallets: readable(x.pallets) || '—',
      weight: readable(x.weightKg) || '—', volume: readable(x.volumeCbm) || '—',
      dimensions: [x.lengthCm, x.widthCm, x.heightCm].map(v => readable(v) || '—').join(' × '),
      stackable: x.isStackable === true ? 'Sí' : x.isStackable === false ? 'No' : '—',
      billableVolume: readable(x.billableVolumeCbm) || '—', deadSpace: readable(x.deadSpaceCbm) || '—',
      unitType: readable(x.unitType) || '—',
    })) : [])
const quoteCargoColumns = computed<DhTableColumn<(typeof quoteCargoRows.value)[number]>[]>(() => [
  { key: 'description', label: 'Mercancía' },
  ...(quoteCargoRows.value.some(row => row.unitType !== '—') && ['LCL', 'LTL', 'AIR', 'AIRCONSOL'].includes(String(quoteData.value.shipmentType ?? '').toUpperCase()) ? [{ key: 'unitType', label: 'Tipo de unidad' }] : []),
  ...(['packages', 'pallets', 'weight', 'volume', 'dimensions', 'billableVolume', 'deadSpace'] as const).flatMap(key => {
    const labels = { packages: 'Bultos', pallets: 'Paletas', weight: 'Peso (kg)', volume: 'Volumen (CBM)', dimensions: 'L × A × H (cm)', billableVolume: 'CBM cobrable', deadSpace: 'Espacio muerto (CBM)' }
    const consolidatedOnly = ['pallets', 'dimensions', 'billableVolume', 'deadSpace'].includes(key)
    if (consolidatedOnly && !['LCL', 'LTL', 'AIR', 'AIRCONSOL'].includes(String(quoteData.value.shipmentType ?? '').toUpperCase())) return []
    return quoteCargoRows.value.some(row => row[key].split(' × ').some(value => value !== '—' && Number(value) > 0)) ? [{ key, label: labels[key] }] : []
  }),
  ...(['LCL', 'LTL', 'AIR', 'AIRCONSOL'].includes(String(quoteData.value.shipmentType ?? '').toUpperCase()) && quoteCargoRows.value.some(row => row.stackable !== '—') ? [{ key: 'stackable', label: 'Estibable' }] : []),
])
const { openingDocuments: quoteDocuments, downloadDocument: downloadQuoteDocument, documentError: quoteDocumentError } = useOpeningDocuments(() => mergeQuoteDocumentReferences(quoteData.value.supportDocuments, workspace.value?.quoteDocumentStorageIds))
const quoteTotals = computed(() => {
  const grouped = new Map<string, { cost: number; completeCost: boolean }>()
  for (const row of snapshotCosts.value) {
    const code = currency(row.currencyCode, row.currencyName)
    if (!code) return []
    const group = grouped.get(code) || { cost: 0, completeCost: true }
    if (row.costAmount === null) group.completeCost = false
    else group.cost += row.costAmount
    grouped.set(code, group)
  }
  return Array.from(grouped, ([code, group]) => ({ code, ...group }))
})
function comparisonValue(row: OperationsQuoteComparisonRow, side: 'quoted' | 'current') {
  const value = row[side]
  if (row.field.startsWith('cost:') && value) {
    const line = snapshotCosts.value.find(item => item.id === row.field.slice(5))
    const iso = line ? currency(line.currencyCode, line.currencyName) : currency(value.split(/\s+/, 1)[0])
    if (iso && /^[A-Z]{3}$/.test(iso)) {
      return value.replace(/^(?:Moneda registrada|Moneda no identificada|CUR[-_][\w-]+)(?=\s)/i, iso)
    }
  }
  if (row.field === 'incoterm' && /^(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)$/.test(value || '')) return value!
  if (row.field === 'incoterm' && side === 'quoted') return openingField('incoterm', quoteData.value) || readable(value) || 'Por identificar'
  if (row.field === 'incoterm' && side === 'current') {
    try { return openingField('incoterm', JSON.parse(record.value?.openingDataJson || '{}')) || readable(value) || 'Por identificar' }
    catch { return 'Por identificar' }
  }
  return readable(value) || 'Por confirmar'
}
function comparisonStatusLabel(status: string) {
  return ({ MATCH: 'Coincide', CHANGED: 'Cambió', UNCONFIRMED: 'Por confirmar', INFORMATIONAL: 'Informativo', AUTHORIZED: 'Validado por Pricing' } as Record<string, string>)[status] || 'Por confirmar'
}
function comparisonStatusVariant(status: string) {
  return status === 'MATCH' || status === 'AUTHORIZED' ? 'success' as const : status === 'CHANGED' ? 'danger' as const : status === 'INFORMATIONAL' ? 'neutral' as const : 'warning' as const
}
const commercialSeverity = computed(() => comparison.value?.severity || 'UNKNOWN')
const commercialLabel = computed(() => {
  if (confirmedHold.value) return 'HOLD · Trámite en espera'
  if (comparisonError.value) return 'No se pudo comparar'
  if (!comparison.value?.hasSnapshot) return 'Sin QUO comparable'
  if (comparison.value.requiresFullRequotation) return 'Recotización integral requerida'
  if (comparison.value.pricingPending && !pendingReviewRows.value.length) return 'Pendiente de Pricing'
  if (commercialSeverity.value === 'RED') return comparison.value.currentReview?.status === 'REVIEWING'
    ? 'Recotización requerida' : comparison.value.currentReview?.status === 'REJECTED'
      ? 'Revisión rechazada · requiere atención' : 'Diferencias comerciales detectadas'
  if (commercialSeverity.value === 'YELLOW') return comparison.value.pricingPending
    ? 'Pendiente de Pricing' : 'QUO · Datos por confirmar'
  if (commercialSeverity.value === 'GREEN') return comparison.value.currentReview?.status === 'RESOLVED_NO_PRICE_CHANGE' ? 'Conciliado por Pricing' : 'Sin diferencias en campos comparados'
  return 'Pendiente de comparación'
})
const commercialVariant = computed(() => confirmedHold.value ? 'danger' as const : commercialSeverity.value === 'GREEN' ? 'success' as const :
  commercialSeverity.value === 'RED' ? 'danger' as const : commercialSeverity.value === 'YELLOW' ? 'warning' as const : 'neutral' as const)
const pendingCommercialAlerts = computed(() =>
  commercialReviews.value?.alerts.filter(x =>
    x.severity !== 'GREEN' && x.status !== 'RESOLVED') ?? [])
const origin = ref<OperationsOriginProgress | null>(null)
const carrierSyncStatus = ref<OperationsCarrierSyncStatus | null>(null)
const carrierSyncUnavailable = ref(false)
const carrierStatus = computed(() => carrierStatusPresentation(carrierSyncStatus.value,
  record.value?.id, record.value?.version, carrierSyncUnavailable.value))
const originProfile = ref<OperationsOriginProfile | null>(null)
const originProfileError = ref(false)
const originProfileCurrent = computed(() => originProfile.value?.caseId === record.value?.id && originProfile.value?.version === record.value?.version ? originProfile.value : null)
const originHasShippingReferences = computed(() => !['LCL', 'LTL'].includes(record.value?.modalityCode || ''))
const originExecutionMode = computed(() => {
  if (originProfileCurrent.value) return originProfileCurrent.value.profile.code
  const route = originRouteBase.value
  if (route.transportType === 'AIR') return 'AIR'
  if (route.transportType === 'ROAD') return ['FTL', 'LTL'].includes(route.shipmentType) ? route.shipmentType : ''
  if (route.transportType === 'MARITIME') return ['FCL', 'LCL'].includes(route.shipmentType) ? route.shipmentType : ''
  if (route.transportType === 'MULTIMODAL') {
    const leg = itineraryCurrent.value?.routeOverview?.find(row => row.sequence === 1)
    if (leg?.transportCode === 'AIR') return 'AIR'
    if (!leg || (leg.transportCode === 'ROAD') !== ['FTL', 'LTL'].includes(route.shipmentType)) return ''
  }
  return route.transportType === 'MULTIMODAL' ? route.shipmentType : ''
})
const originMaritimeProfile = computed(() => ['FCL', 'LCL'].includes(originExecutionMode.value))
const originMaritimeBento = computed(() => selectedTab.value === 'COORDINACION_ORIGEN' && originMaritimeProfile.value)
const originFtlProfile = computed(() => originExecutionMode.value === 'FTL')
const originFtlBento = computed(() => selectedTab.value === 'COORDINACION_ORIGEN' && originFtlProfile.value)
const originLtlProfile = computed(() => originExecutionMode.value === 'LTL')
const originRoadProfile = computed(() => originFtlProfile.value || originLtlProfile.value)
const originLtlBento = computed(() => selectedTab.value === 'COORDINACION_ORIGEN' && originLtlProfile.value)
const operationalShipment = computed(() => String(openingData.value.shipmentType || record.value?.modalityCode || '').trim().toUpperCase())
const originAirProfile = computed(() => originExecutionMode.value === 'AIR')
function itineraryTitle(transport: string) {
  return transport === 'AIR' ? 'Itinerario aéreo' : transport === 'MARITIME' ? 'Itinerario marítimo' :
    transport === 'ROAD' ? 'Itinerario terrestre' : 'Itinerario y referencias'
}
const originItineraryTitle = computed(() => itineraryTitle(originAirProfile.value ? 'AIR' :
  originMaritimeProfile.value ? 'MARITIME' : originRoadProfile.value ? 'ROAD' : ''))
const airCutoffIncidents = computed(() => {
  if (!originAirProfile.value) return []
  const data = openingData.value
  const details = originDetailsBase.value.values
  const late = (actual: unknown, cutoff: unknown) => Date.parse(String(actual ?? '')) > Date.parse(String(cutoff ?? ''))
  return [
    ...(late(details.siSentAt, details.cutoffSiAt || data.sharedScheduleDocumentCutoffAt) ? ['Envío documental posterior al cutoff.'] : []),
    ...(late(details.terminalDeliveredAt, details.airCargoCutoffAt || details.cargoCutoffAt || data.sharedScheduleCargoCutoffAt) ? ['Entrega de carga posterior al cutoff.'] : []),
  ]
})
const originAirBento = computed(() => selectedTab.value === 'COORDINACION_ORIGEN' && originAirProfile.value)
const originBento = computed(() => selectedTab.value === 'COORDINACION_ORIGEN' && (originMaritimeProfile.value || originRoadProfile.value || originAirProfile.value))
const originFclBento = computed(() => originMaritimeBento.value && originExecutionMode.value === 'FCL')
const originLclBento = computed(() => originMaritimeBento.value && originExecutionMode.value === 'LCL')
function originGroupTitle(title: string) {
  return originLayoutGroup(title).title
}
function originMaritimeGroupClass(title: string) {
  return originLayoutGroup(title).cardClass
}
function originCargoGroup(title: string) {
  return originLayoutGroup(title).title === 'Información real de mercancía'
}
const originHasCargoLines = computed(() => cargoApplied.value ? cargoApplied.value.lines.length > 0 : workspace.value?.cargoHasLines === true)
const originInlineWeight = computed(() => !originHasCargoLines.value && !originFullEquipmentMeasurements.value && (originMaritimeBento.value || originLtlBento.value || originAirBento.value))
const originRouteFields = computed(() => [
  ...summaryRoutePoints(originRouteBase.value.transportType, {pol:openingField('pol',openingData.value),poe:openingField('poe',openingData.value),pod:openingField('pod',openingData.value)}),
  { label: 'Incoterm', value: openingField('incoterm', openingData.value) },
  { label: 'Tipo de embarque', value: openingField('shipmentType', openingData.value) || record.value?.modalityCode || '' },
  { label: 'Transporte', value: openingField('transportType', openingData.value) },
  ...(originCarrierApplicable(originRouteBase.value, originDetailsBase.value.values.consolidationType) ? [{ label: 'Naviera vigente', value: openingField('carrierReference', openingData.value) }] : []),
  ...(originRouteBase.value.transportType === 'AIR' ? [{ label: 'Aerolínea', value: originRouteBase.value.airline }] : []),
  { label: 'Agente vigente', value: openingField('agentReference', openingData.value) },
  ...(originRoadProfile.value ? [
    { label: 'Transportista registrado', value: openingField('roadCarrierReference', openingData.value) },
    { label: 'Lugar de carga', value: openingField('pickupAddress', openingData.value) },
    { label: 'Lugar de entrega', value: openingField('destinationAddress', openingData.value) },
  ] : []),
  ...(['LCL', 'LTL'].includes(record.value?.modalityCode || '') ? [{ label: 'WHS vigente', value: openingField('whsName', openingData.value) }] : []),
])
const draftTransitLabel = computed(() => {
  const { etd, eta } = originPlanning.value
  const result = originTransitPreview(etd, eta)
  if (result.state === 'INVALID') return 'Fechas incoherentes o de precisión diferente'
  if (result.state === 'PENDING' || result.days == null) return 'Por confirmar'
  return new Intl.NumberFormat('es-CR', { maximumFractionDigits: 4 }).format(result.days) + ' días' + (result.calendar ? ' (fechas calendario)' : '')
})
const estimatedTransitLabel = computed(() => {
  const duration = originProfileCurrent.value?.estimatedTransit
  if (duration?.state === 'INVALID') return 'Fechas incoherentes o de precisión diferente'
  if (duration?.state !== 'CALCULATED' || duration.days == null) return 'Por confirmar'
  return new Intl.NumberFormat('es-CR', { maximumFractionDigits: 4 }).format(duration.days) + ' días' + (duration.precision === 'DATE' ? ' (fechas calendario)' : '')
})
const originStatus = ref('ORIGIN_COORDINATION')
const savingOrigin = ref(false)
const originWeightValue = ref('')
const originWeightUnit = ref('KG')
const originWeightSaving = ref(false)
const originWeightStale = ref(false)
const invoiceEditFrom = ref('')
const invoiceEditTo = ref('')
function chooseInvoiceReference(value: unknown) {
  invoiceEditFrom.value = String(value ?? '')
  invoiceEditTo.value = invoiceEditFrom.value
}
const invoiceEditDirty = computed(() => invoiceEditTo.value.trim() !== invoiceEditFrom.value)
const originPlanning = ref({ etd: '', eta: '', consolidationReference: '', consolidationId: '', itineraryId: '', consolidationNumber: null as number | null, clientPoReference: '', invoiceReference: '', bookingNumber: '', bookingConfirmedDate: '', shippingOrderDate: '' })
const originPlanningBase = ref({ ...originPlanning.value })
const originRouteKeys = ['pol', 'poe', 'pod'] as const
type OriginRouteKey = typeof originRouteKeys[number]
const visibleOriginRouteKeys = computed(() => originRouteKeys.filter(key => key !== 'pod' || originRouteDraft.value.transportType !== 'AIR'))
const originRouteLabels = { pol: 'POL · Salida', poe: 'POE · Entrada', pod: 'POD · Destino' }
const originRouteDraft = ref({ pol: '', poe: '', pod: '', incoterm: '', shipmentType: '', transportType: '', carrier: '', agent: '', airline: '', pickupPointsJson: '[]', pickupServiceId: '', originTeamId: '', originUserId: '', equipmentJson: '[]' })
const originRouteBase = ref({ ...originRouteDraft.value })
type OriginPickupPoint = { address: string; latitude?: number | null; longitude?: number | null; cargoCondition?: 'FiscalCargo' | 'NationalizedCargo' | null }
function readOriginPickupPoints(data: Record<string, unknown>): OriginPickupPoint[] {
  const points = Array.isArray(data.pickupLocations) ? data.pickupLocations.filter((point): point is OriginPickupPoint =>
    !!point && typeof point === 'object' && typeof point.address === 'string' && !!point.address.trim()) : []
  return points.length ? points : typeof data.pickupAddress === 'string' && data.pickupAddress.trim() ? [{ address: data.pickupAddress }] : []
}
const originPickupPoints = computed<OriginPickupPoint[]>(() => {
  try { return JSON.parse(originRouteDraft.value.pickupPointsJson) as OriginPickupPoint[] } catch { return [] }
})
const originPickupCatalog = ref<CatalogItemSelectDto[]>([])
const originPickupCatalogError = ref('')
const pickupPattern = /recolec|pick[\s_-]*up/i
const originPickupServicePresent = computed(() => commercialReviews.value
  ? commercialReviews.value.services.some(row => pickupPattern.test(row.serviceCode + ' ' + row.serviceName))
  : Array.isArray(openingData.value.serviceSelections) && openingData.value.serviceSelections.some(row => row && typeof row === 'object' &&
    pickupPattern.test(String(row.code || '') + ' ' + String(row.label || ''))))
const originPickupOptions = computed(() => originPickupCatalog.value.filter(item => item.isActive &&
  pickupPattern.test(item.code + ' ' + item.label + ' ' + item.value)).map(item => ({value: item.id, label: item.label || item.value})))
const preferredPickupService = computed(() => {
  const exact = originPickupOptions.value.filter(option => /^(recolecci[oó]n(?: de carga)?|recolecta(?: de carga)?|pick[ -]?up)$/i.test(option.label.trim()))
  return exact.length === 1 ? exact[0]!.value : originPickupOptions.value.length === 1 ? originPickupOptions.value[0]!.value : ''
})
const originPickupServiceSelection = computed({
  get: () => originRouteDraft.value.pickupServiceId || preferredPickupService.value,
  set: (value: string) => { originRouteDraft.value.pickupServiceId = value },
})
const originExwPickupReady = computed(() => originRouteDraft.value.incoterm !== 'EXW' ||
  (originPickupPoints.value.length > 0 && originPickupPoints.value.every(point => point.address.trim() &&
    ['FiscalCargo','NationalizedCargo'].includes(point.cargoCondition || '')) &&
    (originPickupServicePresent.value || originPickupOptions.value.some(option => option.value === originPickupServiceSelection.value))))
const originPickupChanged = computed(() => requiresOriginPickupValidation(originRouteDraft.value, originRouteBase.value))
const originPickupSaveReady = computed(() => !originPickupChanged.value || originExwPickupReady.value)
async function loadOriginPickupCatalog() {
  const id = caseId.value, actor = auth.userId
  originPickupCatalog.value = []; originPickupCatalogError.value = ''
  try {
    const items = await CatalogItemsService.select({catalogGroupSlug:'pricing-services'})
    if (id === caseId.value && actor === auth.userId) originPickupCatalog.value = items
  } catch { if (id === caseId.value && actor === auth.userId) originPickupCatalogError.value = 'No se pudo consultar el servicio de recolección.' }
}
const originLegacyRoadDestination = computed(() => {
  if (originRouteBase.value.transportType !== 'ROAD' || originRouteDraft.value.transportType !== 'ROAD') return ''
  const points = summaryRoutePoints('ROAD', { pol: '', poe: openingField('poe', openingData.value), pod: openingField('pod', openingData.value) })
  return points[1]?.value.includes(' · vía ') ? openingField('pod', openingData.value) : ''
})
const originCarrierVisible = computed(() => originCarrierApplicable(originRouteDraft.value, originDetailsDraft.value.values.consolidationType))
const originRouteCatalogs = ref<Record<OriginRouteKey, CatalogItemSelectDto[]>>({ pol: [], poe: [], pod: [] })
const originProviderCatalogs = ref<Record<'carrier' | 'agent', CatalogItemSelectDto[]>>({ carrier: [], agent: [] })
type PlannedOriginEquipment = { equipmentCatalogId: string; equipmentType: string; quantity: number }
const originEquipmentCatalogs = ref<Record<string, CatalogItemSelectDto[]>>({})
const originPlannedEquipment = computed<PlannedOriginEquipment[]>(() => JSON.parse(originRouteDraft.value.equipmentJson))
const originNeedsPlannedEquipment = computed(() => ['FCL','FTL'].includes(originRouteDraft.value.shipmentType))
const originPlannedEquipmentChanged = computed(() => originRouteDraft.value.equipmentJson !== originRouteBase.value.equipmentJson)
const originEquipmentCatalog = computed(() => originEquipmentCatalogs.value[originRouteDraft.value.shipmentType === 'FTL' ? 'land-equipment-sizes' : 'container-types'] || [])
const originPlannedOptions = computed(() => originEquipmentCatalog.value.filter(item => item.isActive).map(item => ({ value: item.id, label: item.value || item.label })))
function originEquipmentSelection(row: PlannedOriginEquipment) {
  return row.equipmentCatalogId || resolveOperationalCatalogIdentity(originEquipmentCatalog.value, [row.equipmentType]) || ''
}
function originEquipmentOptions(row: PlannedOriginEquipment) {
  const value = originEquipmentSelection(row)
  const key = value || (row.equipmentType ? 'saved:' + row.equipmentType : '')
  return key && !originPlannedOptions.value.some(option => option.value === key)
    ? [...originPlannedOptions.value, { value: key, label: row.equipmentType || 'Equipo registrado', disabled: true }]
    : originPlannedOptions.value
}
const originEquipmentReady = computed(() => {
  if (!originNeedsPlannedEquipment.value || (!originPlannedEquipmentChanged.value && originRouteDraft.value.shipmentType === originRouteBase.value.shipmentType)) return true
  const rows = originPlannedEquipment.value
  return rows.length > 0 && new Set(rows.map(row => row.equipmentCatalogId)).size === rows.length &&
    rows.every(row => originPlannedOptions.value.some(option => option.value === row.equipmentCatalogId) && Number.isInteger(row.quantity) && row.quantity > 0) &&
    rows.reduce((total,row) => total + row.quantity, 0) <= 100
})
function updateOriginEquipment(index: number, change: Partial<PlannedOriginEquipment>) {
  originRouteDraft.value.equipmentJson = JSON.stringify(originPlannedEquipment.value.map((row,i) => i === index ? {...row,...change} : row))
}
function addOriginEquipment() {
  originRouteDraft.value.equipmentJson = JSON.stringify([...originPlannedEquipment.value, {equipmentCatalogId:'',equipmentType:'',quantity:1}])
}
function removeOriginEquipment(index: number) {
  originRouteDraft.value.equipmentJson = JSON.stringify(originPlannedEquipment.value.filter((_,i) => i !== index))
}
function selectOriginShipment(value: string) {
  if (originRouteDraft.value.shipmentType === value) return
  originRouteDraft.value.shipmentType = value
  originRouteDraft.value.equipmentJson = value === originRouteBase.value.shipmentType ? originRouteBase.value.equipmentJson : '[]'
}
const originClassificationDirty = computed(() => originRouteDraft.value.shipmentType !== originRouteBase.value.shipmentType || originRouteDraft.value.transportType !== originRouteBase.value.transportType)
const originRouteTerminalChanged = computed(() => originTerminalFor(originRouteDraft.value.transportType) !== originTerminalFor(originRouteBase.value.transportType))
const originRouteChanged = computed(() => visibleOriginRouteKeys.value.some(key => originRouteDraft.value[key] !== originRouteBase.value[key]))
const originAssignmentChanged = computed(() => originRouteDraft.value.originTeamId !== originRouteBase.value.originTeamId || originRouteDraft.value.originUserId !== originRouteBase.value.originUserId)
function originTerminalFor(transport: string) { return transport === 'AIR' ? 'APT' : transport === 'ROAD' ? 'SD' : 'CY' }
function selectOriginTransport(value: string) {
  const previousType = originTerminalFor(originRouteDraft.value.transportType)
  originRouteDraft.value.transportType = value
  const options = originShipmentOptions(value)
  if (!options.some(item => item.value === originRouteDraft.value.shipmentType)) selectOriginShipment(options.length === 1 ? options[0]!.value : '')
  if (previousType !== originTerminalFor(value)) {
    originRouteDraft.value.pol = ''
    originRouteDraft.value.poe = ''
  }
  if (!originIncotermOptions.value.some(item => item.value === originRouteDraft.value.incoterm)) originRouteDraft.value.incoterm = ''
}
const originRouteReady = computed(() => {
  if (originClassificationDirty.value && (!originRouteDraft.value.shipmentType || !originIncotermOptions.value.some(item => item.value === originRouteDraft.value.incoterm))) return false
  return visibleOriginRouteKeys.value.every(key => {
    const mustSelect = originRouteDraft.value[key] !== originRouteBase.value[key] || (originRouteTerminalChanged.value && key !== 'pod')
    return !mustSelect || originRouteCatalogs.value[key].some(item => item.isActive && item.id === originRouteDraft.value[key] && routeItemType(item, key) === (key === 'pod' ? 'SD' : originRouteTerminal.value))
  })
})
const originTeams = ref<OperationsTeam[]>([])
const originTeamError = ref('')
const editableAssignmentStage = computed(() => {
  const id = generalEditing.value ? workspace.value?.currentStageId :
    access.value.find(tab => tab.code === 'COORDINACION_ORIGEN')?.stageId
  return workspace.value?.stages.find(stage => stage.id === id)
})
const originTeamOptions = computed(() => (workspace.value?.assignmentTeams?.[editableAssignmentStage.value?.id || ''] ?? [])
  .map(team => ({ value: team.id, label: team.name })))
const canEditOriginAssignment = computed(() => originTeamOptions.value.length > 0)
const originAssignmentReady = computed(() => !originAssignmentChanged.value || (canEditOriginAssignment.value &&
  originTeamOptions.value.some(option => option.value === originRouteDraft.value.originTeamId)))
function selectOriginTeam(value: string) {
  if (originRouteDraft.value.originTeamId === value) return
  originRouteDraft.value.originTeamId = value
  originRouteDraft.value.originUserId = ''
}
async function loadOriginAssignmentOptions() {
  originTeams.value = []; originTeamError.value = ''
  if (!associatedTeamsSnapshot.value?.canManage || !record.value) return
  const id = caseId.value, actor = auth.userId, company = record.value.companyId
  const current = () => id === caseId.value && actor === auth.userId && associatedTeamsSnapshot.value?.canManage === true
  try {
    const teams = await operationsApi.teams()
    if (!current()) return
    originTeams.value = teams.filter(team => team.isActive && team.companyId === company)
  } catch { if (current()) originTeamError.value = 'No se pudieron consultar los equipos autorizados.' }
}
const associatedTeamsSnapshot = ref<OperationsAssociatedTeams | null>(null)
const associatedTeamsDraft = ref<Array<{teamId:string;userId:string}>>([])
const associatedTeamsEditing = ref(false)
const associatedTeamsBusy = ref(false)
const associatedTeamsStale = ref(false)
const associatedTeamsError = ref('')
const associatedTeamOptions = computed(() => {
  const primary = new Set((workspace.value?.stages || []).filter(stage => !['COMPLETED','SKIPPED'].includes(stage.status)).map(stage => stage.teamId))
  const options = originTeams.value.filter(team => !primary.has(team.id)).map(team => ({value:team.id,label:team.name + ' · ' + summaryDepartmentLabel(team.departmentCode)}))
  for (const team of associatedTeamsSnapshot.value?.teams || [])
    if (!options.some(option => option.value === team.teamId)) options.push({value:team.teamId,label:team.teamName + ' · registrado'})
  return options
})
const associatedTeamsValid = computed(() => associatedTeamsSnapshot.value?.canManage === true && !associatedTeamsStale.value &&
  associatedTeamsSnapshot.value.version === record.value?.version &&
  associatedTeamsDraft.value.length <= 40 && new Set(associatedTeamsDraft.value.map(row => row.teamId)).size === associatedTeamsDraft.value.length &&
  associatedTeamsDraft.value.every(row => associatedTeamOptions.value.some(option => option.value === row.teamId) || associatedTeamsSnapshot.value?.teams.some(team => team.teamId === row.teamId)))
async function startAssociatedTeamEditing() {
  if (!record.value || !associatedTeamsSnapshot.value?.canManage || associatedTeamsBusy.value || originEditing.value) return
  associatedTeamsEditing.value = true
  associatedTeamsStale.value = associatedTeamsSnapshot.value.version !== record.value.version
  associatedTeamsError.value = ''
  associatedTeamsDraft.value = associatedTeamsSnapshot.value.teams.map(({teamId,userId}) => ({teamId,userId}))
  await loadOriginAssignmentOptions()
}
function discardAssociatedTeamEditing() {
  if (associatedTeamsBusy.value) return
  associatedTeamsEditing.value = false; associatedTeamsDraft.value = []
  const stale = associatedTeamsStale.value
  associatedTeamsStale.value = false
  if (stale) void load(true)
}
function closeSummaryDetails() {
  if (associatedTeamsBusy.value) return
  discardAssociatedTeamEditing()
  summaryDetail.value = null
}
function setAssociatedTeam(index: number, teamId: string) {
  const row = associatedTeamsDraft.value[index]
  if (row && row.teamId !== teamId) { row.teamId = teamId; row.userId = '' }
}
async function saveAssociatedTeams() {
  const snapshot = associatedTeamsSnapshot.value
  if (!snapshot || !associatedTeamsEditing.value || !associatedTeamsValid.value || associatedTeamsBusy.value) return
  const actor = auth.userId, id = caseId.value
  associatedTeamsBusy.value = true; associatedTeamsError.value = ''
  try {
    const saved = await operationsApi.updateAssociatedTeams(id, {expectedVersion:snapshot.version, teams:associatedTeamsDraft.value.map(({teamId}) => ({teamId}))})
    if (id !== caseId.value || actor !== auth.userId) return
    associatedTeamsSnapshot.value = saved
    associatedTeamsEditing.value = false; associatedTeamsDraft.value = []
    await load(true)
    if (record.value?.id === id && record.value.version >= saved.version) {
      message.value = 'Equipos asociados actualizados.'
      toast.success(message.value)
    }
  } catch (cause) {
    if (id !== caseId.value || actor !== auth.userId) return
    associatedTeamsError.value = cause instanceof Error ? cause.message : 'No se pudieron guardar los equipos.'
    if (cause instanceof ApiError && cause.code === 'OPERATIONS_CASE_VERSION_CONFLICT') associatedTeamsStale.value = true
    if (cause instanceof ApiError && cause.code === 'OPERATIONS_ASSOCIATED_TEAM_NO_AVAILABLE_OPERATOR') associatedTeamsError.value = 'El equipo no tiene un operativo disponible en el pool de asignación.'
    toast.show(originPlanningFailure(cause, associatedTeamsError.value))
  } finally { if (id === caseId.value && actor === auth.userId) associatedTeamsBusy.value = false }
}
function originProviderOptions(key: 'carrier' | 'agent') {
  const options = originProviderCatalogs.value[key].filter(item => item.isActive && item.value?.trim()).map(item => ({value:item.id,label:item.value}))
  const saved = originRouteBase.value[key]
  if (saved && !options.some(item => item.value === saved)) options.unshift({ value:saved,label:openingField(key+'Reference', openingData.value) || 'Referencia registrada' })
  return options
}
const originRouteLoading = ref(false)
const originRouteError = ref('')
let originRouteSequence = 0
const originEquipmentTypes = computed(() => ['FCL','FTL'].includes(record.value?.modalityCode || '') ? openingEquipmentTypes(openingData.value.equipment) : null)
const originRouteTerminal = computed(() => originTerminalFor(originRouteDraft.value.transportType))
const originIncotermOptions = computed(() => ['EXW','FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP'].filter(code => originRouteTerminal.value === 'CY' || !['FAS','FOB','CFR','CIF'].includes(code)).map(code => ({ value: code, label: code })))
function routeItemType(item: CatalogItemSelectDto, key: OriginRouteKey) {
  try { const value = String(JSON.parse(item.metadataJson || '{}').terminalType || '').toUpperCase(); if (['CY','SD','APT'].includes(value)) return value } catch { /* legacy catalog */ }
  return item.code.toUpperCase().split('_').find(value => ['CY','SD','APT'].includes(value)) || (key === 'pod' ? 'SD' : 'CY')
}
function originRouteOptions(key: OriginRouteKey) {
  const options = originRouteCatalogs.value[key].filter(item => item.isActive && item.value?.trim() && routeItemType(item, key) === (key === 'pod' ? 'SD' : originRouteTerminal.value)).map(item => ({ value: item.id, label: item.value }))
  const saved = originRouteBase.value[key]
  if (!(originRouteTerminalChanged.value && key !== 'pod') && !options.some(option => option.value === saved)) options.unshift({ value: saved, label: openingField(key, openingData.value) || 'Por confirmar' })
  return options
}
async function loadOriginRouteCatalogs() {
  const seq = ++originRouteSequence, id = caseId.value, actor = auth.userId, session = auth.sessionId
  const current = () => seq === originRouteSequence && caseId.value === id && auth.userId === actor && auth.sessionId === session
  originRouteLoading.value = true
  originRouteError.value = ''
  try {
    const names = [...originRouteKeys, 'carriers', 'agents', 'container-types', 'land-equipment-sizes'] as const
    const results = await Promise.allSettled(names.map(key => CatalogItemsService.select({ catalogGroupSlug: key })))
    if (!current()) return
    const failed: string[] = []
    for (const [index, key] of names.entries()) {
      const row = results[index]!
      if (row.status === 'rejected') {
        failed.push(key)
        if (!(row.reason instanceof ApiError) || ![401, 403].includes(row.reason.status ?? 0)) continue
      }
      const items = row.status === 'fulfilled' ? row.value : []
      if (key === 'pol' || key === 'poe' || key === 'pod') originRouteCatalogs.value[key] = items
      else if (key === 'carriers') originProviderCatalogs.value.carrier = items
      else if (key === 'agents') originProviderCatalogs.value.agent = items
      else originEquipmentCatalogs.value[key] = items
    }
    if (failed.length) originRouteError.value = `Catálogos no disponibles: ${failed.join(', ')}.`
  } finally { if (current()) originRouteLoading.value = false }
}
const originEditing = ref(false)

const equipmentExtraIndex = ref<number | null>(null)
function openEquipmentExtra(index: number) {
  if (originDetailsDraft.value.equipment[index]) equipmentExtraIndex.value = index
}
function closeEquipmentExtra() { equipmentExtraIndex.value = null }
watch(originEditing, active => { if (!active) closeEquipmentExtra() })
const generalEditing = ref(false)
const canEditGeneral = ref(false)
const caseEditContext = ref<OperationsCaseEditContext | null>(null)
const currentEditContext = computed(() => caseEditContext.value?.caseId === caseId.value && caseEditContext.value.version === record.value?.version ? caseEditContext.value : null)
const polCorrectionGeneral = computed(() => !!record.value && canEditGeneral.value &&
  ['SuperAdmin','Jefe Operaciones','Jefe de Operaciones'].some(role=>auth.hasRole(role)))
const polCorrectionOperational = computed(() => !!origin.value?.progress?.actualDepartureAtUtc && canEditOriginPlanning.value)
const polCorrectionAllowed = computed(() => !!record.value && !['COMPLETED','CANCELLED','CLOSED'].includes(record.value.status) &&
  (polCorrectionGeneral.value || polCorrectionOperational.value))
const polCorrectionDraft=ref<PolCorrectionDraft|null>(null)
const polCorrectionCatalog=ref<CatalogItemSelectDto[]>([])
const polCorrectionBusy=ref(false)
const polCorrectionError=ref('')
const polCorrectionPayload=computed(()=>buildPolCorrectionPayload(polCorrectionDraft.value,record.value?.id,record.value?.version,!polCorrectionOperational.value))
async function openPolCorrection(selected: PolCorrectionDraft['selected'] = null) {
  const detail=record.value, actor=auth.userId
  if(!detail||!polCorrectionAllowed.value||polCorrectionBusy.value) return
  polCorrectionDraft.value={caseId:detail.id,version:detail.version,selected,reason:''}
  polCorrectionCatalog.value=[];polCorrectionError.value='';polCorrectionBusy.value=true
  try {
    const rows=await CatalogItemsService.select({catalogGroupSlug:'pol'})
    if(caseId.value===detail.id&&auth.userId===actor&&polCorrectionDraft.value?.version===detail.version)
      polCorrectionCatalog.value=rows.filter(row=>row.isActive && !!row.value?.trim() && routeItemType(row,'pol')===originTerminalFor(originRouteBase.value.transportType))
  } catch { if(caseId.value===detail.id&&auth.userId===actor) polCorrectionError.value='No se pudo consultar el catálogo POL.' }
  finally { if(caseId.value===detail.id&&auth.userId===actor) polCorrectionBusy.value=false }
}
function selectPolCorrection(id:string) {
  const row=polCorrectionCatalog.value.find(item=>item.id===id)
  if(polCorrectionDraft.value) polCorrectionDraft.value.selected=row?.value ? {id:row.id,code:row.code,label:row.value}:null
}
async function savePolCorrection() {
  const payload=polCorrectionPayload.value,id=record.value?.id,actor=auth.userId
  if(!id||!payload||!polCorrectionAllowed.value||polCorrectionBusy.value) return
  polCorrectionBusy.value=true;polCorrectionError.value=''
  try {
    const saved = await operationsApi.updateOriginPlanning(id,payload,selectedOriginStageId.value)
    if(caseId.value===id&&auth.userId===actor) {
      polCorrectionDraft.value=null
      error.value = ''
      originAutosaveFailed.value = false
      toast.show(originPlanningFeedback(saved.warnings))
      const scroll = window.scrollY
      const tab = selectedTab.value
      if (originEditing.value) {
        await refreshOriginSnapshot(true)
      } else {
        if (record.value && record.value.version < saved.version) record.value = { ...record.value, version: saved.version }
        await load(true, undefined, true)
      }
      if (caseId.value === id && auth.userId === actor && selectedTab.value === tab) {
        await nextTick()
        window.scrollTo({ top: scroll, behavior: 'instant' })
      }
    }
  } catch(cause) {
    if(caseId.value===id&&auth.userId===actor) {
      polCorrectionError.value=workflowFailure(cause)
      toast.show(originPlanningFailure(cause, polCorrectionError.value))
    }
  }
  finally { if(caseId.value===id&&auth.userId===actor) polCorrectionBusy.value=false }
}
watch([caseId,()=>auth.userId],()=>{polCorrectionDraft.value=null;polCorrectionCatalog.value=[];polCorrectionBusy.value=false;polCorrectionError.value=''})
const originRouteHost = ref<HTMLElement | null>(null)
const originCargoHost = ref<HTMLElement | null>(null)

const generalRouteHost = ref<HTMLElement | null>(null)
const reviewRouteHost = ref<HTMLElement | null>(null)
const routeEditorHost = computed(() => reviewRouteOpen.value ? reviewRouteHost.value :
  generalEditing.value ? generalRouteHost.value : originRouteHost.value)
const originPlanningSaving = ref(false)
const originPlanningStale = ref(false)
let originDraftVersion: number | undefined
const originAutosaveFailed = ref(false)
let originRealtimePending = false
let originPartialSnapshot = false
const originDetailsDraft = ref(hydrateOriginDetails(null))
const originDetailsBase = ref(hydrateOriginDetails(null))
const originGcfMode = ref<'AUTO' | 'MANUAL'>('AUTO')
const originGcfManual = ref('')
const originGcfFromConsolidation = computed(() => record.value?.modalityCode === 'LTL' &&
  originDetailsDraft.value.values.consolidationType === 'OWN' && Boolean(originPlanning.value.itineraryId))
const originGcfOptions = [{ value: 'AUTO', label: 'Generar automáticamente' }, { value: 'MANUAL', label: 'Ingresar manualmente' }]
const originContainerPage = ref(1)
const originContainerPageSize = ref(10)
const originContainerRows = computed(() => originDetailsDraft.value.equipment.map((equipment,index) => ({ id: String(index), index, type: originEquipmentTypes.value?.[index] || 'Por conciliar', container: equipment.containerNumber || 'Pendiente', seal: equipment.sealNumber || 'Pendiente', loaded: equipment.equipmentLoadedDate || 'Pendiente', weight: equipment.weightValue ? equipment.weightValue + ' ' + (equipment.weightUnit || '') : 'Pendiente', volume: equipment.volumeValue ? equipment.volumeValue + ' ' + (equipment.volumeUnit || '') : 'Pendiente', packages: equipment.packageCount || 'Pendiente', packageType: equipment.packageType || 'Pendiente', description: equipment.cargoDescription || 'Pendiente' })))
const originContainerColumns = computed<DhTableColumn<(typeof originContainerRows.value)[number]>[]>(() => [{key:'type',label:'Equipo'},{key:'container',label:originFtlProfile.value ? 'Furgón' : 'Contenedor'},{key:'seal',label:'Marchamo'},{key:'loaded',label:'Cargue'},{key:'actions',label:'Detalle'}])
const originContainerCurrentPage = computed(() => Math.min(originContainerPage.value, Math.max(1, Math.ceil(originContainerRows.value.length / originContainerPageSize.value))))
const originContainerPageRows = computed(() => originContainerRows.value.slice((originContainerCurrentPage.value-1)*originContainerPageSize.value, originContainerCurrentPage.value*originContainerPageSize.value))
const originContainerMismatch = computed(() => !originEquipmentTypes.value || originEquipmentTypes.value.length !== originDetailsDraft.value.equipment.length)
watch([caseId,originContainerPageSize], () => { originContainerPage.value = 1 })
const originGroups = computed(() => originFieldGroups(
  originAirProfile.value && consolidatedCargo(operationalShipment.value) ? 'AIRCONSOL' : originExecutionMode.value,
  true, originProfileCurrent.value?.profile.isUnitedStates === true,
  originProfileCurrent.value?.profile.fields.some(field => field.code === 'proNumber') === true,
).map(group => ({ ...group, fields: group.fields.filter(field => field.key !== 'tracking' && (!originHasCargoLines.value || !['volumeValue','volumeUnit','packageCount'].includes(field.key))) })).filter(group => group.fields.length))
const originAirItineraryFields = computed(() => originGroups.value.find(group => group.title === 'Itinerario aéreo')?.fields ?? [])

type OriginPartyOption = { value: string; label: string; taxId?: string | null }
type OriginPartyResponse = { originPartyRole?: string; items: { id: string; displayName: string; legalName?: string | null; taxId?: string | null; kind: string }[] }
const originPartyOptions = ref<Record<OriginPartyKey, OriginPartyOption[]>>({ shippers: [], consignee: [], notify: [] })
const originPartyErrors = ref<Record<OriginPartyKey, string>>({ shippers: '', consignee: '', notify: '' })
const originPartyBusy = ref<Record<OriginPartyKey, boolean>>({ shippers: false, consignee: false, notify: false })
const originPartySequence: Record<OriginPartyKey, number> = { shippers: 0, consignee: 0, notify: 0 }
async function loadOriginPartyOptions(key: OriginPartyKey) {
  const role = originPartyRoles.find(item => item.key === key)
  if (!role || !record.value) return
  const seq = ++originPartySequence[key], id = caseId.value, actor = auth.userId
  const current = () => seq === originPartySequence[key] && id === caseId.value && actor === auth.userId
  originPartyBusy.value[key] = true
  originPartyErrors.value[key] = ''
  const selected = hydrateSharedOriginDetails(openingData.value).parties[key]
  const request = (params: Record<string, string>) => crmRequest<OriginPartyResponse>(
    crmPath('pricing-client-options') + '?' + new URLSearchParams({ mode: 'operations', originPartyRole: role.role, pageSize: '25', ...params }))
  try {
    const responses = selected.length ? [await request({ selectedPartyIds: selected.join(',') })] : []
    if (!current()) return
    if (responses.some(result => result.originPartyRole !== role.role || !Array.isArray(result.items))) throw new Error('El filtro CRM de participantes no está disponible.')
    const options = new Map<string, OriginPartyOption>()
    for (const result of responses) for (const account of result.items) if (account.kind === 'account' && account.id && account.displayName)
      options.set(account.id, { value: account.id, label: account.displayName, taxId: account.taxId })
    for (const value of selected) if (!options.has(value))
      options.set(value, { value, label: 'Cuenta vinculada no disponible para este rol' })
    originPartyOptions.value[key] = [...options.values()]
  } catch (cause) {
    if (current()) {
      originPartyErrors.value[key] = cause instanceof Error ? cause.message : 'No se pudieron consultar cuentas CRM.'
      originPartyOptions.value[key] = selected.map(value => ({ value, label: 'Cuenta vinculada no verificada' }))
    }
  } finally { if (current()) originPartyBusy.value[key] = false }
}
function originPartyLabel(key: OriginPartyKey) {
  return hydrateSharedOriginDetails(openingData.value).parties[key].map(id => originPartyOptions.value[key].find(option => option.value === id)?.label || 'Cuenta vinculada no verificada').join(', ') || 'Por confirmar'
}
function setOriginParty(key: OriginPartyKey, index: number, value: string) {
  const values = [...originDetailsDraft.value.parties[key]]
  if (value && values.some((id, position) => id === value && position !== index)) return
  if (value) values[index] = value
  else values.splice(index, 1)
  originDetailsDraft.value.parties[key] = values.filter(Boolean).slice(0, key === 'shippers' ? 25 : 1)
}
type OriginCatalogKey = 'whs' | 'carrier' | 'roadCarrier' | 'airConnectionAirport'
const originCatalogOptions = ref<Record<OriginCatalogKey, OriginPartyOption[]>>({ whs: [], carrier: [], roadCarrier: [], airConnectionAirport: [] })
const originCatalogError = ref<Record<OriginCatalogKey, string>>({ whs: '', carrier: '', roadCarrier: '', airConnectionAirport: '' })
const originCatalogBusy = ref<Record<OriginCatalogKey, boolean>>({ whs: false, carrier: false, roadCarrier: false, airConnectionAirport: false })
let originCatalogSequence = 0
const canReadRoadSupplierCoverage = computed(() => auth.isAuthenticated && auth.hasScope(SRM_CONFIG_SCOPES.operationsRoadSupplierCoverageView))
const originConsolidationTypeOptions = [{ label: 'Por confirmar', value: '' }, { label: 'Propio', value: 'OWN' }, { label: 'Coloader / de terceros', value: 'EXTERNAL' }]
async function loadOriginCatalogs() {
  const seq = ++originCatalogSequence, id = caseId.value, actor = auth.userId, session = auth.sessionId
  const current = () => seq === originCatalogSequence && id === caseId.value && actor === auth.userId && session === auth.sessionId
  const groups: Record<OriginCatalogKey, string[]> = {
    whs: ['pricing-warehouses', 'warehouses', 'whs', 'fca-warehouses'],
    carrier: ['carriers'],
    roadCarrier: [],
    airConnectionAirport: ['pol'],
  }
  const keys: OriginCatalogKey[] = generalEditing.value ? [] : ['LCL', 'LTL'].includes(record.value?.modalityCode || '') ? ['whs'] : []
  if (generalEditing.value) {
    if (originRouteDraft.value.transportType === 'ROAD') keys.push('roadCarrier')
  } else if (originAirProfile.value) keys.push('whs', 'airConnectionAirport')
  else if (originRoadProfile.value) keys.push('roadCarrier')
  else if (originProfileCurrent.value?.profile.isUnitedStates) keys.push('carrier')
  await Promise.all([...new Set(keys)].map(async key => {
    originCatalogBusy.value[key] = true
    originCatalogError.value[key] = ''
    try {
      if (key === 'roadCarrier') {
        if (!canReadRoadSupplierCoverage.value) { originCatalogOptions.value.roadCarrier = []; originCatalogError.value.roadCarrier = 'No tenés permiso para consultar transportistas SRM.'; return }
        const from = originRouteDraft.value.pol, to = originRouteDraft.value.poe
        const hasCatalogRoute = !!from && !!to && !from.startsWith('saved:') && !to.startsWith('saved:')
        const rows = await SrmApi.operationsRoadSupplierCoverage(hasCatalogRoute ? from : undefined, hasCatalogRoute ? to : undefined)
        if (!current() || !canReadRoadSupplierCoverage.value) return
        const options = new Map(rows.map(row => [row.supplierId, { value: row.supplierId, label: row.supplierName }]))
        const selected = originDetailsDraft.value.values[key]
        if (selected && !options.has(selected)) options.set(selected, { value: selected, label: 'Transportista registrado no disponible en SRM' })
        originCatalogOptions.value[key] = [{ label: 'Por confirmar', value: '' }, ...options.values()]
        return
      }
      const lists = await Promise.all(groups[key].map(catalogGroupSlug => CatalogItemsService.select({ catalogGroupSlug })))
      if (!current()) return
      const options = new Map<string, OriginPartyOption>()
      for (const item of lists.flat()) if (item.isActive && item.id && item.value?.trim() && (key !== 'airConnectionAirport' || routeItemType(item, 'pol') === 'APT'))
        options.set(item.id, { value: item.id, label: item.value })
      const selected = originDetailsDraft.value.values[key]
      if (selected && !options.has(selected)) options.set(selected, { value: selected, label: (key === 'airConnectionAirport' && String(openingData.value.airConnectionAirportName || '')) || 'Referencia registrada no disponible' })
      originCatalogOptions.value[key] = [{ label: 'Por confirmar', value: '' }, ...options.values()]
    } catch {
      if (current()) { originCatalogOptions.value[key] = []; originCatalogError.value[key] = key === 'roadCarrier' ? 'No se pudieron consultar los transportistas SRM.' : 'No se pudo consultar el catálogo Config.' }
    } finally { if (current()) originCatalogBusy.value[key] = false }
  }))
}
useRealtimeListRefresh({
  prefixes: ['/api/config/srm', '/api/config/catalog-items'],
  refresh: () => {
    if (record.value && (generalEditing.value || selectedTab.value === 'COORDINACION_ORIGEN' && originRoadProfile.value)) return loadOriginCatalogs()
  },
})
watch([canReadRoadSupplierCoverage, () => auth.userId, () => auth.sessionId], () => {
  ++originCatalogSequence
  originCatalogOptions.value.roadCarrier = []
  originCatalogBusy.value.roadCarrier = false
  originCatalogError.value.roadCarrier = ''
  if (record.value && (generalEditing.value || selectedTab.value === 'COORDINACION_ORIGEN' && originRoadProfile.value)) void loadOriginCatalogs()
}, { flush: 'sync' })
function originSelectOptions(field: OriginField): OriginPartyOption[] {
  if (field.type === 'flag') return originFlagOptions
  if (field.type === 'unit') return originVolumeOptions
  if (field.type === 'consolidationType') return originConsolidationTypeOptions
  if (field.key === 'roadCarrier' && !canReadRoadSupplierCoverage.value) return []
  return originCatalogOptions.value[field.key as OriginCatalogKey] || []
}
function originCatalogFieldBusy(field: OriginField) {
  return field.type === 'catalog' && originCatalogBusy.value[field.key as OriginCatalogKey]
}
function originCatalogFieldError(field: OriginField) {
  return field.type === 'catalog' ? originCatalogError.value[field.key as OriginCatalogKey] : ''
}
const originFlagOptions = [{ label: 'Por confirmar', value: '' }, { label: 'Sí', value: 'true' }, { label: 'No', value: 'false' }]
const originVolumeOptions = [{ label: 'Por confirmar', value: '' }, { label: 'CBM', value: 'CBM' }, { label: 'CFT', value: 'CFT' }]
function originInheritedCutoff(key: string): string {
  if (originAirProfile.value && !originDetailsDraft.value.values[key]) {
    if (key === 'airCargoCutoffAt') return String(openingData.value.sharedScheduleCargoCutoffAt || originDetailsBase.value.values.cargoCutoffAt || '')
    if (key === 'cutoffSiAt') return String(openingData.value.sharedScheduleDocumentCutoffAt || '')
  }
  if (!originPlanning.value.itineraryId || !originConsolidationApplicable.value) return ''
  const row = originSelectedItinerary.value
  if (key === 'cargoCutoffAt') return String(row ? row.cargoCutoffAt ?? '' : originPlanning.value.itineraryId === originPlanningBase.value.itineraryId ? openingData.value.sharedScheduleCargoCutoffAt ?? '' : '')
  if (key === 'cutoffSiAt') return String(row ? row.documentCutoffAt ?? '' : originPlanning.value.itineraryId === originPlanningBase.value.itineraryId ? openingData.value.sharedScheduleDocumentCutoffAt ?? '' : '')
  return ''
}
function originFieldLabelValue(field: OriginField) {
  const value = field.key === 'consolidationCutoffDate' && originSelectedItinerary.value ? originSelectedItinerary.value.cutoff : originInheritedCutoff(field.key) || originDetailsDraft.value.values[field.key]
  if (field.key === 'airlineId') return String(openingData.value.airline || (value ? 'Aerolínea registrada' : 'Por confirmar'))
  if (!value) return 'Por confirmar'
  if (field.key === 'airConnectionAirport' && value === originDetailsBase.value.values[field.key] && openingData.value.airConnectionAirportName)
    return String(openingData.value.airConnectionAirportName)
  if (field.type === 'catalog' || field.type === 'consolidationType') return originSelectOptions(field).find(option => option.value === value)?.label || 'Referencia registrada no verificada'
  if (originFclBento.value && originInstantFields.includes(field.key)) return originCutoffLocal(value).replace('T',' ') || 'Por confirmar'
  if (originInstantFields.includes(field.key) && originInstantLocal(value)) return originInstantLocal(value).replace('T', ' ') + ' UTC' + originInstantOffset(value)
  return field.type === 'flag' ? (value === 'true' ? 'Sí' : 'No') : value
}
const originGcfRequested = ref(false)
const originGcfDirty = computed(() => originGcfRequested.value || originGcfMode.value !== (openingData.value.gcfMode === 'MANUAL' || (!openingData.value.gcfMode && openingData.value.gcf) ? 'MANUAL' : 'AUTO') ||
  (originGcfMode.value === 'MANUAL' && originGcfManual.value !== String(openingData.value.gcf ?? '')))
const originStatusDirty = computed(() => originEditing.value && !generalEditing.value && originStatus.value !== (origin.value?.progress?.statusCode || 'ORIGIN_COORDINATION'))
const originPlanningDirty = computed(() => invoiceEditDirty.value || originStatusDirty.value || JSON.stringify(originPlanning.value) !== JSON.stringify(originPlanningBase.value) ||
  JSON.stringify(originDetailsDraft.value) !== JSON.stringify(originDetailsBase.value) || JSON.stringify(originRouteDraft.value) !== JSON.stringify(originRouteBase.value))
const originSaveDirty = computed(() => originPlanningDirty.value || (!generalEditing.value && (weightDirty.value || !!cargoEdit.value || originGcfDirty.value)))
const originSavePermission = computed(() => generalEditing.value ? canEditGeneral.value : canEditOriginPlanning.value && level('COORDINACION_ORIGEN') === 'EDITABLE')
const originSaveError = computed(() => {
  if (!originSavePermission.value) return 'No tiene permisos para guardar los cambios.'
  if (originPlanningStale.value || originWeightStale.value) return 'El expediente cambió. Actualice antes de guardar.'
  if (!originEquipmentReady.value) return 'Seleccione los tipos y cantidades de equipo compatibles.'
  if (!originAssignmentReady.value) return 'Seleccione un equipo operativo válido.'
  if (!originRouteReady.value) return 'Seleccione las ubicaciones y el Incoterm compatibles con el transporte.'
  if (!originPickupSaveReady.value) return 'EXW requiere un punto de recolección y el servicio de recolección del catálogo.'
  if (!generalEditing.value && originGcfDirty.value && originGcfMode.value === 'MANUAL' && !originGcfManual.value.trim()) return 'Ingrese una referencia GCF válida.'
  if (!generalEditing.value && weightDirty.value && !cargoEdit.value && pendingWeightKg.value == null) return 'Indique un peso real válido o conserve el peso anterior.'
  if (!generalEditing.value) {
    try {
      buildOriginDetailsPatch(originDetailsDraft.value, originDetailsBase.value,
        originGroups.value.flatMap(group => group.fields).filter(field => !originInheritedCutoff(field.key)),
        originMaritimeProfile.value && record.value?.modalityCode === 'FCL', originFtlProfile.value)
    } catch (cause) { return cause instanceof Error ? cause.message : 'Revise los campos modificados.' }
  }
  return ''
})
const originCanSave = computed(() => originEditing.value && originSaveDirty.value && !originPlanningSaving.value && !cargoBusy.value && !originSaveError.value)
const originConsolidationApplicable = computed(() => ['LCL','LTL'].includes(record.value?.modalityCode || ''))
const originSelectedConsolidation = computed(() => consolidationRows.value.find(row => originPlanning.value.consolidationId ? row.id === originPlanning.value.consolidationId : originPlanning.value.consolidationNumber != null ? row.number === originPlanning.value.consolidationNumber : false))
const originTransportSnapshot = computed(() => {
  const value = openingData.value.sharedTransport as SharedConsolidationTransport | undefined
  return value && (value.modality === 'LCL' && originMaritimeProfile.value || value.modality === 'LTL' && originLtlProfile.value) && typeof value.scheduleId === 'string' && Array.isArray(value.equipment) ? value : null
})
const originTransportInherited = computed(() => Boolean(originTransportSnapshot.value && originTransportSnapshot.value.scheduleId === originPlanning.value.itineraryId))
const originSelectedItinerary = computed(() => itineraryRows.value.find(row => row.id === originPlanning.value.itineraryId))
const originConsolidationOptions = computed(() => {
  const options = itineraryRows.value.map(row => ({ label: itineraryOptionLabel(row), value: row.id }))
  const saved = originPlanning.value.itineraryId
  if (saved && !options.some(row => row.value === saved))
    options.unshift({ value: saved, label: originPlanning.value.consolidationReference || 'Itinerario registrado (no disponible)' })
  return [{ label: 'Por confirmar / sin consolidado propio', value: '' }, ...options]
})
function setOriginConsolidationType(value: string) {
  originDetailsDraft.value.values.consolidationType = value
  if (value === 'OWN') originDetailsDraft.value.values.externalConsolidationReference = ''
  else if (value === 'EXTERNAL' || !value) selectOriginConsolidation('')
}
const originInternationalRoad = computed(() => {
  const from = record.value?.originCountryCode?.trim().toUpperCase(), to = record.value?.destinationCountryCode?.trim().toUpperCase()
  return originRoadProfile.value && Boolean(from && to && from !== to)
})
const originExportCoordinationRequired = computed(() => {
  const incoterm = originRouteDraft.value.incoterm || String(openingData.value.incoterm || '')
  const services = [openingData.value.serviceSelections, openingData.value.services].flatMap(value => Array.isArray(value) ? value : [])
  return ['FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP'].includes(incoterm.toUpperCase()) ||
    services.some(value => /(?:aduana|customs|despacho).*(?:export|origen)|(?:export|origen).*(?:aduana|customs|despacho)/i.test(typeof value === 'string' ? value : JSON.stringify(value)))
})
const visibleOriginGroups = computed(() => originGroups.value.filter(group => group.title !== 'Itinerario aéreo' && (!originFclBento.value || !['Preparación y reserva','Equipos y contenedores'].includes(group.title)) && (!originLclBento.value || group.title !== 'Preparación LCL')).map(group => ({ ...group, fields: group.fields.filter(field => (!originMaritimeBento.value || !['departureVessel','departureVoyage'].includes(field.key)) && (!originFullEquipmentMeasurements.value || !['volumeValue','volumeUnit'].includes(field.key)) && (!originFullEquipmentMeasurements.value || !['packageCount','cargoDescription','imo','dangerousGoods','overweight'].includes(field.key)) && (field.key !== 'externalConsolidationReference' || originDetailsDraft.value.values.consolidationType === 'EXTERNAL') && (!['imoClass','unNumber'].includes(field.key) || originDetailsDraft.value.values.imo === 'true') && (field.key !== 'airDgAccepted' || originDetailsDraft.value.values.dangerousGoods === 'true') && (!['roadBorderDate','roadBorderNotes','roadExportConfirmedDate'].includes(field.key) || originInternationalRoad.value) && (field.key !== 'roadExportConfirmedDate' || originExportCoordinationRequired.value)) })).filter(group => group.fields.length))
function applyOwnLclConsolidation(row: OperationsConsolidation | undefined) {
  if (!originLclBento.value || originDetailsDraft.value.values.consolidationType !== 'OWN' || !row) return
  const defaults = originLclPricingDefaults(row, { bookingNumber: originPlanning.value.bookingNumber, etd: originPlanning.value.etd, carrier: originRouteDraft.value.carrier }, originProviderCatalogs.value.carrier.filter(item => item.isActive).map(item => item.id))
  originPlanning.value.bookingNumber = defaults.bookingNumber
  originPlanning.value.etd = originSelectedItinerary.value?.etd?.slice(0, 10) || defaults.etd
  originRouteDraft.value.carrier = defaults.carrier
}
const originConsolidationReferenceFacts = computed(() => {
  const row = originSelectedConsolidation.value
  if (!row || !originLclBento.value || originDetailsDraft.value.values.consolidationType !== 'OWN') return []
  return [{label:'Equipo del consolidado',value:row.containerName},{label:'Ruta del consolidado',value:[row.polName,row.poeName].filter(Boolean).join(' → ')}, ...(row.booking && row.booking !== originPlanning.value.bookingNumber ? [{label:'Booking del consolidado',value:row.booking}] : []), ...(row.etd && row.etd !== originPlanning.value.etd ? [{label:'ETD del consolidado',value:row.etd}] : [])].filter(f => f.value)
})
function selectOriginConsolidation(value: string | number) {
  const row = itineraryRows.value.find(item => item.id === String(value))
  if (value && !row) return
  originPlanning.value.itineraryId = row?.id || ''
  const pricing = row?.source === 'PRICING' ? consolidationRows.value.find(item => item.id === row.id) : undefined
  originPlanning.value.consolidationId = row?.source === 'PRICING' ? row.id : ''
  originPlanning.value.consolidationNumber = pricing?.number ?? null
  originPlanning.value.consolidationReference = row?.name || ''
  if (row) originDetailsDraft.value.values.consolidationType = 'OWN'
  applyOwnLclConsolidation(pricing)
  if (row?.etd) originPlanning.value.etd = row.etd.slice(0, 10)
  originDetailsDraft.value.values.consolidationCutoffDate = row?.cutoff?.slice(0, 10) || ''
}
function hydrateOriginPlanning() {
  originDraftVersion = record.value?.version
  const data = openingData.value
  const date = (value: unknown) => /^\d{4}-\d{2}-\d{2}/.test(String(value ?? '')) ? String(value).slice(0, 10) : ''
  originPlanningBase.value = { etd: date(data.etm), eta: date(data.eta), consolidationReference: originConsolidationApplicable.value ? String(data.consolidationReference ?? '') : '', consolidationId: String(data.consolidationId ?? ''), itineraryId: String(data.sharedItineraryId || data.consolidationId || ''), consolidationNumber: typeof data.consolidationNumber === 'number' ? data.consolidationNumber : null, clientPoReference: String(data.clientPoReference ?? ''), invoiceReference: String(data.invoiceReference ?? ''), bookingNumber: String(data.bookingNumber ?? ''), bookingConfirmedDate: date(data.bookingConfirmedDate), shippingOrderDate: date(data.shippingOrderDate) }
  originPlanning.value = { ...originPlanningBase.value }
  invoiceEditFrom.value = ''
  invoiceEditTo.value = ''
  const count = originEquipmentTypes.value?.length
  originDetailsBase.value = hydrateSharedOriginDetails(data, count)
  originDetailsDraft.value = hydrateSharedOriginDetails(data, count)
  if (trackingSnapshot.value) {
    originDetailsBase.value.values.tracking = trackingPublished.value
    originDetailsDraft.value.values.tracking = trackingPublished.value
  }
  originGcfRequested.value = false
  originGcfMode.value = data.gcfMode === 'MANUAL' || (!data.gcfMode && data.gcf) ? 'MANUAL' : 'AUTO'
  originGcfManual.value = String(data.gcf ?? '')
  if (originEditing.value && !generalEditing.value && originFtlProfile.value && originClassificationDirty.value) seedSingleFtlCargoDescription(originDetailsDraft.value)
  if (!originDetailsDraft.value.values.consolidationType && (data.sharedItineraryId || data.consolidationId || data.consolidationNumber)) {
    originDetailsDraft.value.values.consolidationType = 'OWN'
    originDetailsBase.value.values.consolidationType = 'OWN'
  }
  originRouteBase.value = { ...originRouteSeed(data, { pol: openingField('pol', data), poe: openingField('poe', data), pod: openingField('pod', data), incoterm: openingField('incoterm', data) }), ...originShipmentSeed(data, record.value?.modalityCode || ''), airline: String(data.airline ?? ''), pickupPointsJson: JSON.stringify(readOriginPickupPoints(data)), pickupServiceId: '', originTeamId: editableAssignmentStage.value?.teamId || '', originUserId: editableAssignmentStage.value?.assignedUserId || '', equipmentJson: JSON.stringify(Array.isArray(data.equipment) ? data.equipment.map(row => ({ equipmentCatalogId: String(row.equipmentCatalogId || ''), equipmentType: String(row.equipmentType || row.equipmentName || ''), quantity: Number(row.quantity) })) : []) }
  originRouteDraft.value = { ...originRouteBase.value }
  originPlanningStale.value = false
}
async function startOriginEditing(general?: true | MouseEvent) {
  if (originEditing.value || documentationEditing.value || commonDraft.value || destinationDraft.value || transitFormOpen.value || cargoBusy.value) return
  if (general === true) {
    if (!canEditGeneral.value) return
  } else {
    if (!canEditOriginPlanning.value) return
    if (level('COORDINACION_ORIGEN') !== 'EDITABLE') return
  }
  if (loading.value || originPlanningSaving.value) return
  generalEditing.value = general === true
  resetCargoDraft()
  hydrateOriginPlanning()
  hydrateOriginWeight()
  originAutosaveFailed.value = false
  originStatus.value = origin.value?.progress?.statusCode || 'ORIGIN_COORDINATION'
  originEditing.value = true
  if (originFtlProfile.value && originClassificationDirty.value) seedSingleFtlCargoDescription(originDetailsDraft.value)
  applyOwnLclConsolidation(originSelectedConsolidation.value)
  if (originConsolidationApplicable.value && consolidationCatalogError.value) void loadConsolidationCatalog()
  const editingCase = caseId.value
  void loadOriginRouteCatalogs().then(() => { if (caseId.value === editingCase && originEditing.value) applyOwnLclConsolidation(originSelectedConsolidation.value) })
  void loadOriginCatalogs()
  void loadOriginPickupCatalog()
  void loadOriginAssignmentOptions()
}
async function finishOriginEditing() {
  if (originPlanningSaving.value || cargoBusy.value) return
  if (originSaveError.value) { error.value = originSaveError.value; toast.error('No se pudieron guardar los cambios.', error.value); return }
  if (originCanSave.value) await saveOriginPlanning(!generalEditing.value && originGcfDirty.value ? originGcfMode.value : undefined)
  if (!originPlanningDirty.value && !weightDirty.value && !cargoEdit.value && !originGcfDirty.value && !originAutosaveFailed.value) { originEditing.value = false; generalEditing.value = false }
}
function discardOriginEditing() {
  if (originPlanningSaving.value) return
  reviewRouteOpen.value = false
  const stale = originPlanningStale.value || originWeightStale.value
  originEditing.value = false
  generalEditing.value = false
  resetCargoDraft()
  originStatus.value = origin.value?.progress?.statusCode || 'ORIGIN_COORDINATION'
  hydrateOriginPlanning()
  hydrateOriginWeight()
  originAutosaveFailed.value = false
  if (stale) void load(true)
}
function captureOriginDraft() {
  return {
    planning: { ...originPlanning.value }, route: { ...originRouteDraft.value },
    details: JSON.parse(JSON.stringify(originDetailsDraft.value)) as typeof originDetailsDraft.value,
    weight: originWeightValue.value, unit: originWeightUnit.value,
  }
}
type OriginDraftSnapshot = ReturnType<typeof captureOriginDraft>
// Refresh the authorized case and Origin projections without clearing the workspace
// or recreating form controls. The committed server revision remains authoritative.
async function refreshOriginSnapshot(retry = false): Promise<boolean> {
  const id = caseId.value, actor = auth.userId, generation = sequence
  const active = () => id === caseId.value && actor === auth.userId && generation === sequence && record.value?.id === id
  try {
    const [{ detail, workspace: work }, tabs] = await Promise.all([
      readOperationsCaseSnapshot(id), operationsApi.caseTabs(id),
    ])
    if (!active()) return false
    canEditGeneral.value = detail.status !== 'CANCELLED' && tabs.canEditGeneral === true
    if (detail.version < (record.value?.version ?? 0)) return false
    if (originPlanningSaving.value && !retry) { originRealtimePending = true; return false }
    if (JSON.stringify(access.value) !== JSON.stringify(tabs.tabs)) {
      if (!originEditing.value) {
        await load(true)
        return false
      }
      access.value = tabs.tabs
    }
    if (originEditing.value && !originSavePermission.value) {
      record.value = detail
      workspace.value = work
      collaboration.value = null
      error.value = 'Cambió su acceso a la etapa. Se conservaron sus cambios locales.'
      return false
    }
    const changed = detail.version !== (originEditing.value ? originDraftVersion : record.value?.version)
    if (changed && originEditing.value && originPlanningStale.value) return false
    if (changed && originEditing.value && cargoBusy.value) return false
    const persistedCargo = originEditing.value && cargoEdit.value && cargoEdit.value.expectedVersion !== detail.version
      ? await operationsApi.cargoDetail(id, 'COORDINACION_ORIGEN', selectedOriginStageId.value) : null
    const persistedProgress = (changed || retry) && originStatusDirty.value
      ? await operationsApi.caseOriginProgress(id, selectedOriginStageId.value) : null
    if (!active() || detail.version < (record.value?.version ?? 0) || cargoBusy.value ||
        originPlanningSaving.value && !retry || persistedCargo && persistedCargo.version !== detail.version) return false
    const savedStatus = persistedProgress?.progress?.statusCode || 'ORIGIN_COORDINATION'
    const previousStatus = origin.value?.progress?.statusCode || 'ORIGIN_COORDINATION'
    if (persistedCargo && !cargoUnchanged(persistedCargo, cargoBase) ||
        persistedProgress && savedStatus !== previousStatus && savedStatus !== originStatus.value) {
      originPlanningStale.value = true
      error.value = 'Otro usuario cambió un dato que está editando. Se conservaron sus cambios locales.'
      return false
    }
    if (persistedProgress) origin.value = persistedProgress
    if (persistedCargo) {
      cargoBase = persistedCargo
      rebaseCargoVersion(detail.version)
    }
    const draft = originEditing.value ? captureOriginDraft() : null
    const invoiceDraft = { from: invoiceEditFrom.value, to: invoiceEditTo.value, dirty: invoiceEditDirty.value }
    const gcfDraft = { requested: originGcfRequested.value, mode: originGcfMode.value, value: originGcfManual.value }
    const gcfDirty = originGcfDirty.value
    const storedGcf = openingData.value.gcf
    const base = {
      planning: originPlanningBase.value, route: originRouteBase.value, details: originDetailsBase.value,
      weight: String(openingData.value.actualWeightValue ?? ''), unit: String(openingData.value.actualWeightUnit ?? 'KG'),
    }
    if (changed) {
      record.value = detail
      workspace.value = work
      access.value = tabs.tabs
      hydrateOriginPlanning()
      hydrateOriginWeight()
      if (draft) {
        const server = captureOriginDraft()
        const baseWeight = { measurement: { value: base.weight, unit: base.unit } }
        const draftWeight = { measurement: { value: draft.weight, unit: draft.unit } }
        const serverWeight = { measurement: { value: server.weight, unit: server.unit } }
        originPlanningStale.value = originFieldsConflict(server.planning, base.planning, draft.planning) ||
          originFieldsConflict(server.route, base.route, draft.route) ||
          originFieldsConflict(server.details.values, base.details.values, draft.details.values) ||
          originFieldsConflict(server.details.parties, base.details.parties, draft.details.parties) ||
          originFieldsConflict({ equipment: server.details.equipment }, { equipment: base.details.equipment }, { equipment: draft.details.equipment }) ||
          originFieldsConflict(serverWeight, baseWeight, draftWeight)
        originPlanning.value = rebaseOriginFields(server.planning, base.planning, draft.planning)
        originRouteDraft.value = rebaseOriginFields(server.route, base.route, draft.route)
        originDetailsDraft.value.values = rebaseOriginFields(server.details.values, base.details.values, draft.details.values)
        originDetailsDraft.value.parties = rebaseOriginFields(server.details.parties, base.details.parties, draft.details.parties)
        originDetailsDraft.value.equipment = rebaseOriginFields(
          { equipment: server.details.equipment }, { equipment: base.details.equipment }, { equipment: draft.details.equipment },
        ).equipment
        if (invoiceDraft.dirty) {
          originPlanningStale.value ||= server.planning.invoiceReference !== base.planning.invoiceReference
          invoiceEditFrom.value = invoiceDraft.from
          invoiceEditTo.value = invoiceDraft.to
        }
        if (gcfDirty) {
          originPlanningStale.value ||= openingData.value.gcf !== storedGcf
          originGcfRequested.value = gcfDraft.requested
          originGcfMode.value = gcfDraft.mode
          originGcfManual.value = gcfDraft.value
        }
        const { measurement } = rebaseOriginFields(serverWeight, baseWeight, draftWeight)
        originWeightValue.value = measurement.value
        originWeightUnit.value = measurement.unit
        if (originPlanningStale.value) error.value = 'Otro usuario cambió un dato que está editando. Se conservaron sus cambios locales.'
      }
      captureEdit(detail)
    } else {
      workspace.value = work
    }
    originPartialSnapshot = true
    const versionCurrent = () => active() && record.value?.version === detail.version
    await Promise.all([
      ...(routingViewAllowed.value ? [routing.refresh()] : []),
      ...(itinerary.value?.caseId === id ? [operationsApi.caseItinerary(id).then(x => {
        if (versionCurrent() && x.caseId === id && x.caseVersion === detail.version) itinerary.value = x
      }).catch(() => { if (versionCurrent()) itineraryError.value = 'No se pudo actualizar el itinerario.' })] : []),
      operationsApi.caseOriginProfile(id, selectedOriginStageId.value).then(x => { if (versionCurrent() && x.caseId === id && x.version === detail.version) { originProfile.value = x; originProfileError.value = false } }).catch(() => { if (versionCurrent()) originProfileError.value = true }),
      operationsApi.caseOriginProgress(id, selectedOriginStageId.value).then(x => { if (versionCurrent()) { const dirty = originStatusDirty.value; origin.value = x; if (!dirty) originStatus.value = x.progress?.statusCode || 'ORIGIN_COORDINATION' } }).catch(() => {}),
      operationsApi.originCarrierSyncStatus(id).then(x => { if (versionCurrent() && x.caseId === id) { carrierSyncStatus.value = x; carrierSyncUnavailable.value = false } }).catch(() => { if (versionCurrent()) carrierSyncUnavailable.value = true }),
      operationsApi.collaboration(id).then(x => { if (versionCurrent() && x.caseId === id) { collaboration.value = x; collaborationError.value = '' } }).catch(() => { if (versionCurrent()) { collaboration.value = null; collaborationError.value = 'No se pudo consultar la colaboración del trámite.' } }),
      operationsApi.caseDocumentsV2(id).then(x => { if (versionCurrent() && x.caseId === id) { protectedDocuments.value = x; protectedDocumentsError.value = false } }).catch(() => { if (versionCurrent()) { protectedDocuments.value = null; protectedDocumentsError.value = true } }),
      operationsApi.caseServicesAndReviews(id).then(x => { if (versionCurrent()) commercialReviews.value = x }).catch(() => { if (versionCurrent()) commercialReviews.value = null }),
      ...(auth.hasScope('operations.cost.read') ? [operationsApi.caseCostChecks(id).then(x => { if (versionCurrent() && x.caseId === id) { costChecks.value = x; costChecksError.value = false } }).catch(() => { if (versionCurrent()) { costChecks.value = null; costChecksError.value = true } })] : []),
      ...(detail.sourceQuoteId ? [operationsApi.caseQuoteComparison(id).then(x => { if (versionCurrent()) { comparison.value = x; comparisonError.value = false } }).catch(() => { if (versionCurrent()) { comparison.value = null; comparisonError.value = true } })] : []),
    ])
    return versionCurrent() && !originPlanningStale.value
  } catch (cause) {
    if (!active()) return false
    if (cause instanceof ApiError && [401,403,404].includes(cause.status ?? 0)) {
      originEditing.value = false
      await load(true)
    } else {
      error.value = 'No se pudo verificar la versión del expediente. Se conservaron los cambios locales.'
    }
    return false
  }
}
async function saveOriginPlanning(gcfMode?: 'AUTO' | 'MANUAL', retry = false) {
  const isGeneral = generalEditing.value
  if (isGeneral ? !canEditGeneral.value : !canEditOriginPlanning.value) return
  const detail = record.value
  if (!detail || !originEditing.value || (!isGeneral && level('COORDINACION_ORIGEN') !== 'EDITABLE') || (!originPlanningDirty.value && !weightDirty.value && !cargoEdit.value && !gcfMode) || originPlanningStale.value || originPlanningSaving.value || originWeightStale.value) return
  if (!originPickupSaveReady.value) { error.value = 'EXW requiere un punto de recolección y el servicio de recolección del catálogo.'; toast.error('No se pudieron guardar los cambios.', error.value); return }
  const actor = auth.userId
  const stageId = selectedRoutingId.value
  let retrySave = false
  originPlanningSaving.value = true
  originAutosaveFailed.value = false
  error.value = ''
  if (originDraftVersion !== detail.version || (cargoEdit.value && cargoEdit.value.expectedVersion !== detail.version)) {
    try {
      retrySave = !retry && await refreshOriginSnapshot(true) && selectedRoutingId.value === stageId
    } finally { originPlanningSaving.value = false }
    if (retrySave) await saveOriginPlanning(gcfMode, true)
    else if (caseId.value === detail.id && auth.userId === actor && error.value)
      toast.warning('Revisa los cambios antes de volver a guardar.', error.value)
    return
  }
  try {
    const patch: Parameters<typeof operationsApi.updateOriginPlanning>[1] = isGeneral ? { expectedVersion: detail.version, generalEdit: true } : buildOriginPlanningPatch(originPlanning.value, originPlanningBase.value,
      detail.version, detail.modalityCode, originHasShippingReferences.value)
    if (!isGeneral) {
      const originDetails = buildOriginDetailsPatch(originDetailsDraft.value, originDetailsBase.value,
        originGroups.value.flatMap(group => group.fields).filter(field => !originInheritedCutoff(field.key)), originMaritimeProfile.value && detail.modalityCode === 'FCL', originFtlProfile.value)
      if (originDetailsDraft.value.values.tracking !== originDetailsBase.value.values.tracking)
        originDetails.tracking = originDetailsDraft.value.values.tracking || null
      delete originDetails.invoiceReference
      delete originDetails.equipment
      if (Object.keys(originDetails).length) patch.originDetails = originDetails
      if (invoiceEditDirty.value) {
        if (!invoiceEditTo.value.trim()) throw new Error('Introduzca el número de factura; no se eliminan referencias desde Origen.')
        patch.invoiceReference = invoiceEditTo.value.trim()
        if (invoiceEditFrom.value) patch.previousInvoiceReference = invoiceEditFrom.value
      }
      if (cargoEdit.value) patch.cargo = { ...cargoEdit.value, stage: 'COORDINACION_ORIGEN' }
      if (originStatusDirty.value) {
        if (!origin.value || !canEditOriginProgress.value) throw new Error('No tiene permisos para cambiar el estado de Origen.')
        patch.status = {expectedVersion: origin.value.progress?.version ?? 0,statusCode:originStatus.value}
      }
    } else {
      // The general endpoint accepts only verified provider references here.
      const providerKey = originRouteDraft.value.transportType === 'ROAD' ? 'roadCarrier' : originRouteDraft.value.transportType === 'AIR' ? 'airlineId' : null
      if (providerKey && originDetailsDraft.value.values[providerKey] !== originDetailsBase.value.values[providerKey])
        patch.originDetails = { [providerKey]: originDetailsDraft.value.values[providerKey] || null }
    }
    if (gcfMode) {
      patch.gcfMode = gcfMode
      if (gcfMode === 'MANUAL') patch.gcfValue = originGcfManual.value.trim()
    }
    for (const key of visibleOriginRouteKeys.value) {
      if (originRouteDraft.value[key] === originRouteBase.value[key] && !(originRouteTerminalChanged.value && key !== 'pod')) continue
      const item = originRouteCatalogs.value[key].find(row => row.id === originRouteDraft.value[key] && row.isActive)
      if (!item) throw new Error('Seleccione una ubicación vigente para ' + key.toUpperCase())
      ;(patch.route ??= {})[key] = { id: item.id, code: item.code, label: item.value }
    }
    if (originRouteDraft.value.incoterm !== originRouteBase.value.incoterm) patch.incoterm = originRouteDraft.value.incoterm
    if (originPickupChanged.value) {
      patch.pickupLocations = originPickupPoints.value.map(point => ({address: point.address, latitude: point.latitude ?? null, longitude: point.longitude ?? null, cargoCondition: point.cargoCondition ?? null}))
      if (!originPickupServicePresent.value) patch.pickupServiceId = originPickupServiceSelection.value
    }
    if (originClassificationDirty.value) {
      if (!originShipmentOptions(originRouteDraft.value.transportType).some(item => item.value === originRouteDraft.value.shipmentType)) throw new Error('Seleccione un tipo de embarque compatible con el transporte.')
      patch.shipmentType = originRouteDraft.value.shipmentType
      patch.transportType = originRouteDraft.value.transportType
    }
    if (originRouteDraft.value.transportType === 'AIR' &&
        originDetailsDraft.value.values.airlineId !== originDetailsBase.value.values.airlineId)
      patch.originDetails = { ...patch.originDetails, airlineId: originDetailsDraft.value.values.airlineId || null }
    for (const key of ['carrier','agent'] as const) {
      if (key === 'carrier' && !originCarrierVisible.value) continue
      if (originRouteDraft.value[key] === originRouteBase.value[key]) continue
      const item = originProviderCatalogs.value[key].find(row => row.id === originRouteDraft.value[key] && row.isActive)
      if (!item) throw new Error('Seleccione un proveedor vigente.')
      if (key === 'carrier') patch.carrierId = item.id
      else patch.agentId = item.id
    }
    if (originNeedsPlannedEquipment.value && (originPlannedEquipmentChanged.value || originRouteDraft.value.shipmentType !== originRouteBase.value.shipmentType)) {
      if (!originEquipmentReady.value) throw new Error('Seleccione equipos compatibles con el nuevo embarque.')
      patch.equipment = originPlannedEquipment.value.map(row => ({ equipmentCatalogId: row.equipmentCatalogId, quantity: row.quantity }))
    }
    if (originAssignmentChanged.value && canEditOriginAssignment.value) {
      if (!originAssignmentReady.value) throw new Error('Seleccione un equipo operativo válido.')
      if (isGeneral) {
        if (!editableAssignmentStage.value) throw new Error('No hay una etapa activa para asignar.')
        patch.assignmentStageId = editableAssignmentStage.value.id
        patch.assignmentTeamId = originRouteDraft.value.originTeamId
      } else {
        patch.originTeamId = originRouteDraft.value.originTeamId
      }
    }
    if (!isGeneral && weightDirty.value && !cargoEdit.value) {
      if (pendingWeightKg.value == null) throw new Error('Indique un peso real válido o conserve el peso anterior.')
      if (originFtlWeightFromEquipment.value) {
        patch.actualWeightValue = pendingWeightKg.value
        patch.actualWeightUnit = 'KG'
      } else {
        patch.actualWeightValue = Number(originWeightValue.value)
        patch.actualWeightUnit = originWeightUnit.value
      }
    }
    if (Object.keys(patch).length === (isGeneral ? 2 : 1)) return
    const saved = await operationsApi.updateOriginPlanning(detail.id, patch, selectedOriginStageId.value)
    if (caseId.value === detail.id && auth.userId === actor) {
      reviewRouteOpen.value = false
      if (record.value?.id === detail.id && record.value.version < saved.version)
        record.value = { ...record.value, version: saved.version }
      originEditing.value = false
      generalEditing.value = false
      error.value = ''
      if (!isGeneral) resetCargoDraft()
      toast.show(originPlanningFeedback(saved.warnings))
      const scroll = window.scrollY
      const tab = selectedTab.value
      await load(true, undefined, true)
      if (caseId.value === detail.id && auth.userId === actor && selectedTab.value === tab) {
        await nextTick()
        window.scrollTo({ top: scroll, behavior: 'instant' })
      }
    }
  } catch (cause) {
    if (caseId.value === detail.id && auth.userId === actor && selectedRoutingId.value === stageId) {
      originAutosaveFailed.value = true
      const code = cause instanceof ApiError ? cause.code : ''
      const routeReview = cause instanceof ApiError ? cause.data as { field?: string; legId?: string; correction?: string } | undefined : undefined
      const selectedPol = originRouteCatalogs.value.pol.find(row => row.id === originRouteDraft.value.pol)
      if (code === 'OPERATIONS_ORIGIN_ROUTE_ITINERARY_REVIEW_REQUIRED' &&
          routeReview?.correction === 'POL_RECTIFICATION' && selectedPol?.value && polCorrectionAllowed.value) {
        await openPolCorrection({ id: selectedPol.id, code: selectedPol.code, label: selectedPol.value })
        return
      }
      const detailMessage = code === 'OPERATIONS_GCF_REFERENCE_CONFLICT' ? 'El GCF ya está asignado o pertenece a un consolidado propio.' :
        code === 'OPERATIONS_GCF_REFERENCE_INVALID' ? 'Ingrese una referencia GCF válida.' :
        code === 'OPERATIONS_ORIGIN_ROUTE_COUNTRY_REVIEW_REQUIRED' ? 'El cambio de país requiere revisión de equipos y destino.' :
        code === 'OPERATIONS_ORIGIN_ROUTE_ITINERARY_REVIEW_REQUIRED' ?
          (routeReview?.field === 'pol' ? 'Hay una salida confirmada. Usa Rectificar POL en Origen e indica el motivo.' :
            'El arribo ya está confirmado. Revisa la ubicación ' + (routeReview?.field?.toUpperCase() || 'del tramo') + ' en el itinerario antes de reintentar.') :
        code === 'OPERATIONS_ORIGIN_CLASSIFICATION_ITINERARY_REVIEW_REQUIRED' ? 'El itinerario o zarpe confirmado requiere conciliación antes de cambiar el transporte.' :
        code === 'OPERATIONS_ORIGIN_CLASSIFICATION_STATUS_REVIEW_REQUIRED' ? 'El estado operativo actual debe conciliarse antes de cambiar el embarque.' :
        code === 'OPERATIONS_ORIGIN_CLASSIFICATION_EQUIPMENT_REVIEW_REQUIRED' ? 'Concilie los equipos de apertura antes de cambiar el tipo de embarque.' :
        code === 'OPERATIONS_ORIGIN_ASSIGNMENT_INVALID' ? 'El equipo seleccionado no dispone de un operativo válido o no corresponde a la etapa.' :
        code === 'OPERATIONS_ORIGIN_CLASSIFICATION_ROUTE_REQUIRED' ? 'Seleccione POL y POE compatibles con el nuevo transporte.' :
        code === 'OPERATIONS_ORIGIN_CATALOG_INVALID' ? 'Seleccione un tipo o tamaño vigente del catálogo de equipos.' :
        code === 'OPERATIONS_CARGO_TEAM_REQUIRED' ? 'Seleccione el equipo operativo responsable en el detalle de mercancía.' :
        code === 'OPERATIONS_CARGO_DETAIL_EQUIPMENT_REVIEW_REQUIRED'  ? 'El cambio de equipo requiere conciliar las mercancías asignadas.' :
        code === 'ROUTING_PLAN_REVIEW_REQUIRED' ? 'El cambio altera una ruta que requiere revisión. Sus datos siguen en el formulario. ' +
          (((cause as ApiError).data as { reviewReasons?: string[] } | undefined)?.reviewReasons?.map(reason => routingReviewMessage(reason)).join(' ') ?? '') :
        code === 'OPERATIONS_RELATIONAL_CARGO_NOT_RECONCILED' ? 'La mercancía requiere conciliación antes de editarla.' :
        getApiErrorMessage(cause, 'Revisa los datos y vuelve a intentarlo.')
      const feedback = originPlanningFailure(cause, detailMessage)
      error.value = feedback.message ?? feedback.title
      toast.show(feedback)
      if (feedback.type === 'warning') await refreshOriginSnapshot(true)
    }
  } finally {
    originPlanningSaving.value = false
    if (caseId.value === detail.id && auth.userId === actor) {
      if (originRealtimePending) {
        originRealtimePending = false
        void refreshOriginSnapshot()
      }
    }
  }
}
const weightUnitOptions = [{ label: 'KG', value: 'KG' }, { label: 'LB', value: 'LB' }]
function weightKg(value: unknown, unit: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 && n <= 1e12 && (unit === 'KG' || unit === 'LB')
    ? n * (unit === 'LB' ? 0.45359237 : 1) : null
}
const estimatedWeightKg = computed(() => weightKg(openingData.value.estimatedWeightValue, openingData.value.estimatedWeightUnit))
const confirmedWeightKg = computed(() => weightKg(openingData.value.actualWeightValue, openingData.value.actualWeightUnit))
const originFullEquipmentMeasurements = computed(() => ['FCL', 'FTL'].includes(operationalShipment.value))
const originFtlEquipmentWeightKg = computed(() => {
  if (!originFullEquipmentMeasurements.value || originContainerMismatch.value) return null
  const weights = originDetailsDraft.value.equipment.map(unit => weightKg(unit.weightValue, unit.weightUnit))
  if (weights.some(weight => weight == null)) return null
  const total = weights.reduce<number>((sum, weight) => sum + (weight ?? 0), 0)
  return total > 0 && total <= 1e12 ? Number(total.toFixed(6)) : null
})
const originFtlWeightFromEquipment = computed(() => originFullEquipmentMeasurements.value)
const originEquipmentVolumeCbm = computed(() => {
  if (!originFullEquipmentMeasurements.value || originContainerMismatch.value) return null
  const volumes = originDetailsDraft.value.equipment.map(unit => {
    const n = Number(unit.volumeValue)
    return Number.isFinite(n) && n > 0 && n <= 1e12 && ['CBM','CFT'].includes(unit.volumeUnit || '') ? n * (unit.volumeUnit === 'CFT' ? 0.028316846592 : 1) : null
  })
  if (volumes.some(volume => volume == null)) return null
  const total = volumes.reduce<number>((sum, volume) => sum + (volume ?? 0), 0)
  return total > 0 && total <= 1e12 ? Number(total.toFixed(6)) : null
})
const pendingWeightKg = computed(() => originFtlWeightFromEquipment.value ? originFtlEquipmentWeightKg.value : weightKg(originWeightValue.value, originWeightUnit.value))
const weightDifference = computed(() => estimatedWeightKg.value != null && confirmedWeightKg.value != null
  ? confirmedWeightKg.value - estimatedWeightKg.value : null)
const draftWeightDifference = computed(() => estimatedWeightKg.value != null && pendingWeightKg.value != null ? pendingWeightKg.value - estimatedWeightKg.value : null)
const draftVolumeEquivalence = computed(() => {
  const result = originVolumeEquivalence(originDetailsDraft.value.values.volumeValue || '', originDetailsDraft.value.values.volumeUnit || '')
  return result ? `${amountLabel(result.cbm)} CBM · ${amountLabel(result.cft)} CFT` : ''
})
const weightDirty = computed(() => originFtlWeightFromEquipment.value
  ? originEditing.value && JSON.stringify(originDetailsDraft.value.equipment.map(row => [row.weightValue, row.weightUnit])) !== JSON.stringify(originDetailsBase.value.equipment.map(row => [row.weightValue, row.weightUnit])) && originFtlEquipmentWeightKg.value != null && (confirmedWeightKg.value == null || Math.abs(originFtlEquipmentWeightKg.value - confirmedWeightKg.value) > 0.000001)
  : originWeightValue.value !== String(openingData.value.actualWeightValue ?? '') || originWeightUnit.value !== String(openingData.value.actualWeightUnit ?? 'KG'))
function hydrateOriginWeight() {
  originWeightValue.value = String(openingData.value.actualWeightValue ?? '')
  originWeightUnit.value = String(openingData.value.actualWeightUnit ?? 'KG')
  originWeightStale.value = false
}
const originStatusChoices = computed(() => {
  const pickup = openingData.value.requiresPickup === true ? [{ label: 'Recolecta de carga', value: 'CARGO_PICKUP' }] : []
  switch (record.value?.modalityCode) {
    case 'FCL': return [
      { label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' },
      ...pickup,
      { label: 'Booking listo', value: 'BOOKING_READY' },
      { label: 'Carga en puerto de salida', value: 'PORT_OF_LOADING' },
    ]
    case 'LCL': return [
      { label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' },
      ...pickup,
      { label: 'Carga WHS Origen', value: 'ORIGIN_WAREHOUSE' },
      { label: 'Booking listo', value: 'BOOKING_READY' },
      { label: 'Carga en puerto de salida', value: 'PORT_OF_LOADING' },
    ]
    case 'AIR': return [
      { label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' },
      ...pickup,
      { label: 'Carga WHS Origen', value: 'ORIGIN_WAREHOUSE' },
      { label: 'Booking listo', value: 'BOOKING_READY' },
      { label: 'Carga en aeropuerto salida', value: 'DEPARTURE_AIRPORT' },
    ]
    case 'FTL': case 'MULTIMODAL': return [
      { label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' },
      ...pickup,
      { label: 'Preparando envío', value: 'PREPARING_DISPATCH' },
    ]
    case 'LTL': return [
      { label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' },
      ...pickup,
      { label: 'Carga WHS Origen', value: 'ORIGIN_WAREHOUSE' },
      { label: 'Preparando envío', value: 'PREPARING_DISPATCH' },
    ]
    default: return [{ label: 'Coordinación en Origen', value: 'ORIGIN_COORDINATION' }, ...pickup]
  }
})
const audit = ref<OperationsAudit[]>([])
const actors = ref<OperationsUser[]>([])
const accountName = ref('')
type CustomerOption = { id: string; displayName: string; taxId?: string; divisions: Array<{ id: string; name: string; accountId: string }> }
const changeCustomerOpen = ref(false)
const changeCustomerBusy = ref(false)
const changeCustomerLoading = ref(false)
const changeCustomerError = ref('')
const changeCustomerQuery = ref('')
const changeCustomerOptions = ref<CustomerOption[]>([])
const changeCustomerDraft = ref<{caseId: string; expectedVersion: number; accountId: string; divisionId: string; originalAccountId: string; originalDivisionId: string; reason: string} | null>(null)
let customerLookupGeneration = 0
const mayChangeAccount = computed(() => auth.hasScope(OPERATIONS_SCOPES.cases.changeAccount))
const mayChangeDivision = computed(() => auth.hasScope(OPERATIONS_SCOPES.cases.changeDivision))
const mayChangeCustomer = computed(() => Boolean(record.value && !['CANCELLED', 'COMPLETED'].includes(record.value.status) &&
  (mayChangeAccount.value || mayChangeDivision.value) && auth.hasScope(OPERATIONS_SCOPES.crm.accountSelect)))
const customerChangeDivisionOptions = computed(() => [
  {value: 'general', label: 'Cuenta general (sin división)'},
  ...changeCustomerOptions.value.flatMap(a => (mayChangeAccount.value || a.id === changeCustomerDraft.value?.originalAccountId)
    ? a.divisions.map(d => ({value: d.id, label: d.name + ' · ' + a.displayName})) : []),
])
const customerChangeAccountOptions = computed(() => {
  const draft = changeCustomerDraft.value
  return changeCustomerOptions.value.filter(a => (!draft?.divisionId || a.divisions.some(d => d.id === draft.divisionId)) &&
    (mayChangeAccount.value || a.id === draft?.originalAccountId))
    .map(a => ({value: a.id, label: a.displayName + (a.taxId ? ' · ' + a.taxId : '')}))
})
const customerChangeValid = computed(() => {
  const d = changeCustomerDraft.value
  return Boolean(d && record.value?.id === d.caseId && record.value.version === d.expectedVersion &&
    d.accountId && d.reason.trim() && d.reason.trim().length <= 1000 &&
    (d.accountId !== d.originalAccountId || d.divisionId !== d.originalDivisionId) &&
    (d.accountId === d.originalAccountId || mayChangeAccount.value) &&
    (d.divisionId === d.originalDivisionId || mayChangeDivision.value) &&
    customerChangeAccountOptions.value.some(a => a.value === d.accountId))
})
async function searchCustomerOptions() {
  const d = changeCustomerDraft.value
  if (!d) return
  const seq = ++customerLookupGeneration
  changeCustomerLoading.value = true
  changeCustomerError.value = ''
  try {
    const path = crmPath('operations/customer-options')
    const query = new URLSearchParams({q: changeCustomerQuery.value.trim(), pageSize: '50'})
    const [page, original] = await Promise.all([
      crmRequest<{items: CustomerOption[]}>(path + '?' + query),
      crmRequest<{items: CustomerOption[]}>(path + '?' + new URLSearchParams({q: d.originalAccountId, pageSize: '1'})),
    ])
    if (seq !== customerLookupGeneration || !changeCustomerOpen.value) return
    const entries = new Map([...original.items, ...page.items].map(a => [a.id, a]))
    // Retain the selected canonical option when a later search hides it.
    const selected = changeCustomerOptions.value.find(a => a.id === d.accountId)
    if (selected && !entries.has(selected.id)) entries.set(selected.id, selected)
    changeCustomerOptions.value = [...entries.values()]
  } catch (cause) {
    if (seq === customerLookupGeneration) changeCustomerError.value = cause instanceof Error ? cause.message : 'No se pudieron consultar cuentas y divisiones CRM.'
  } finally { if (seq === customerLookupGeneration) changeCustomerLoading.value = false }
}
function openCustomerChange() {
  const detail = record.value
  if (!detail || !mayChangeCustomer.value || originEditing.value || documentationEditing.value || editing.value) return
  const division = String(openingData.value.crmDivisionId || '')
  changeCustomerDraft.value = {caseId: detail.id, expectedVersion: detail.version, accountId: detail.accountId,
    divisionId: division, originalAccountId: detail.accountId, originalDivisionId: division, reason: ''}
  changeCustomerQuery.value = ''; changeCustomerOptions.value = []; changeCustomerError.value = ''
  changeCustomerOpen.value = true
  void searchCustomerOptions()
}
function closeCustomerChange() {
  if (changeCustomerBusy.value) return
  ++customerLookupGeneration
  changeCustomerOpen.value = false; changeCustomerDraft.value = null; changeCustomerOptions.value = []
  changeCustomerLoading.value = false; changeCustomerQuery.value = ''; changeCustomerError.value = ''
}
function chooseCustomerDivision(value: string | number) {
  const d = changeCustomerDraft.value
  if (!d || !mayChangeDivision.value) return
  const division = value === 'general' ? '' : String(value)
  const owner = changeCustomerOptions.value.find(a => a.divisions.some(x => x.id === division))
  if (division && (!owner || (!mayChangeAccount.value && owner.id !== d.originalAccountId))) return
  d.divisionId = division
  if (owner && owner.id !== d.accountId) d.accountId = owner.id
}
async function persistCustomerChange() {
  const d = changeCustomerDraft.value
  if (!d || !customerChangeValid.value || changeCustomerBusy.value) return
  changeCustomerBusy.value = true
  changeCustomerError.value = ''
  try {
    const result = await operationsApi.changeCaseCustomer(d.caseId, {accountId: d.accountId,
      divisionId: d.divisionId || null, reason: d.reason.trim(), expectedVersion: d.expectedVersion})
    if (record.value?.id === d.caseId) {
      accountName.value = result.accountName
      changeCustomerOpen.value = false
      changeCustomerDraft.value = null
      toast.success(toastText('actions.customerChanged'))
      await load(true)
    }
  } catch (cause) {
    const title = toastText('actions.customerChangeFailed')
    changeCustomerError.value = normalizeToastError(cause, title).message
    if (record.value?.id === d.caseId) toast.backendError(cause, undefined, title)
  } finally { changeCustomerBusy.value = false }
}
watch(() => record.value?.accountId, (account, previous) => {
  if (!account || account === previous || !previous) return
  const id = record.value?.id
  accountName.value = readable(openingData.value.clientName)
  clientExecutiveName.value = ''; accountDetails.value = {}
  void crmRequest<Record<string, unknown>>(crmPath('operations/accounts', account))
    .then(data => {
      if (record.value?.id !== id || record.value?.accountId !== account) return
      accountDetails.value = data
      accountName.value = String(data.displayName || data.legalName || '').trim() || readable(openingData.value.clientName)
      clientExecutiveName.value = String(data.executiveName || '').trim()
    }).catch(() => {})
})
const accountDetails = ref<Record<string, unknown>>({})
const notificationHistory = ref<NotificationMessageDto[]>([])
const notificationHistoryUnavailable = ref(false)
const notificationHistoryTruncated = ref(false)
const customerHistory = ref<CustomerNotificationHistory|null>(null)
const customerDialog = ref(false)
const customerDraft = ref<{requestId:string;expectedVersion:number;statusCode:string;label:string}|null>(null)
const customerContactIds = ref<string[]>([])
const customerFiles = ref<File[]>([])
const customerBusy = ref(false)
const customerError = ref('')
const customerSuccess = ref('')
const customerContactOptions = computed(() => contacts.value.filter(c => c.email?.trim()).map(c=>({value:c.id,label:c.name || c.email || c.id,description:c.email || ''})))
const customerNotificationRows = computed(() => {
  const snapshots = customerHistory.value?.items || []
  return snapshots.map(row => {
    const delivery = notificationHistory.value.find(n => n.id === row.notificationId && n.notificationType === 'operations.customer.status')
    const recipients = row.recipients.map(recipient => {
      const target = delivery?.recipients.find(r => r.address.trim().toLowerCase() === recipient.address.trim().toLowerCase())
      const attempts = delivery?.deliveryAttempts.filter(a => a.notificationRecipientId === target?.id) || []
      const sent = attempts.filter(a => a.succeeded).sort((a,b)=>b.completedAtUtc.localeCompare(a.completedAtUtc))[0]
      return {...recipient, delivered:!!sent, date:sent?.completedAtUtc || null, status:sent ? 'Enviada' : delivery?.status === 'Sent' ? 'Sin confirmación individual' : delivery?.status || 'Sin confirmación de envío'}
    })
    return {...row, recipients}
  })
})
watch(caseId, () => { customerHistory.value = null; customerDialog.value = false; customerDraft.value = null; customerFiles.value = []; customerError.value = ''; customerSuccess.value = ''; notificationHistory.value = [] })
async function refreshCustomerDeliveries(id = caseId.value, current = sequence) {
  if (!id || !auth.hasScope('notifications.history.view')) return
  notificationHistoryUnavailable.value = false
  try {
    const result: NotificationMessageDto[] = []
    let total = 0
    for (let page=1;page<=10;page++) {
      const response = await NotificationsService.historyByEntity('OperationsCase',id,page,50)
      if (caseId.value !== id || sequence !== current) return
      result.push(...response.items)
      total = response.totalCount ?? result.length
      if (result.length >= total || !response.items.length) break
    }
    notificationHistory.value = result
    notificationHistoryTruncated.value = total > result.length
  } catch { if (caseId.value === id && current === sequence) notificationHistoryUnavailable.value = true }
}
function openCustomerNotification() {
  const state = customerHistory.value?.state, detail = record.value
  if (!state || !detail || !customerHistory.value?.canSend) return
  customerDraft.value = {requestId:crypto.randomUUID(),expectedVersion:detail.version,statusCode:state.code,label:state.label}
  customerContactIds.value = customerContactOptions.value.filter(c => selectedContacts.value.has(c.value)).map(c=>c.value)
  customerFiles.value = []; customerError.value = ''; customerSuccess.value = ''; customerDialog.value = true
}
function queueCustomerFiles(files:File[]) {
  const next = [...customerFiles.value,...files]
  if (next.length > 10 || next.reduce((n,f)=>n+f.size,0)>5*1024*1024) { customerError.value = 'Máximo 10 documentos PDF y 5 MiB en total.'; return }
  customerFiles.value = next; customerError.value = ''
}
function fileBase64(file:File):Promise<string> {
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.readAsDataURL(file)
  })
}
async function sendCustomerNotification() {
  const draft = customerDraft.value, id = caseId.value
  if (!draft || !id || customerBusy.value || !customerContactIds.value.length) return
  customerBusy.value = true; customerError.value = ''
  const notice = toast.loading(toastText('actions.customerNotificationPreparing'))
  let queued = false
  try {
    const attachments = await Promise.all(customerFiles.value.map(async file=>({fileName:file.name,contentBase64:await fileBase64(file)})))
    if (caseId.value !== id) return
    await operationsApi.sendCustomerNotification(id,{requestId:draft.requestId,expectedVersion:draft.expectedVersion,statusCode:draft.statusCode,contactIds:[...customerContactIds.value],attachments})
    if (caseId.value !== id) return
    queued = true
    toast.update(notice, { type: 'info', title: toastText('actions.customerNotificationQueued') })
    customerDialog.value = false; customerDraft.value = null; customerFiles.value = []
    customerSuccess.value = 'Solicitud registrada en la cola. El envío se confirma en el historial de entregas.'
    const history = await operationsApi.customerNotifications(id)
    if (caseId.value === id) {customerHistory.value = history; await refreshCustomerDeliveries(id)}
  } catch (cause) {
    if (caseId.value === id) {
      customerError.value = 'No se pudo confirmar la solicitud. Verifique permisos, versión y contactos antes de reintentar.'
      if (!queued) toast.update(notice, { type: 'error', title: toastText('actions.customerNotificationFailed'), ...normalizeToastError(cause) })
    }
  }
  finally {
    if (!queued && caseId.value !== id) toast.dismiss(notice)
    customerBusy.value = false
  }
}
const clientExecutiveName = ref('')
const responsibleNames = ref<Record<string, string>>({})
const managementRows = computed(() => (record.value?.managementValidationStages || []).filter(stage =>
  selectedTab.value === 'RESUMEN' || (selectedTab.value === 'DESTINO'
    ? authorizedDestinationStageIds.value.has(stage.stageId)
    : selectedRoutingId.value ? stage.stageId === selectedRoutingId.value :
      selectedLegacyStageId.value ? stage.stageId === selectedLegacyStageId.value : stage.departmentCode === selectedTab.value)))
const managementBusy = ref(false)
const managementStage = (stageId:string) => managementRows.value.find(stage=>stage.stageId===stageId)
const managementPending = (stageId:string) => !!managementStage(stageId)?.pending
const managementSelectable = (stageId:string) => { const row=managementStage(stageId); return !!record.value?.managementValidationLabel && !!row && (row.canRequest || row.pending) }
const managementOptions = (stageId:string, choices:{value:string;label:string}[], current:string) => managementStatusChoices(choices,current,record.value?.managementValidationLabel,managementStage(stageId))
const displayedStageStatus = (stageId:string, current:string) => managementPending(stageId) ? MANAGEMENT_VALIDATION_CODE : current
const originRegularStatusEditable = computed(()=>canEditOriginProgress.value && level('COORDINACION_ORIGEN')==='EDITABLE' && !origin.value?.progress?.actualDepartureAtUtc && ((originEditing.value && !generalEditing.value) || !canEditOriginPlanning.value))
const managementError = ref('')
let managementRefreshPending = false
let managementRequestGeneration = 0
watch([caseId,()=>auth.userId,()=>auth.sessionId],()=>{++managementRequestGeneration;managementBusy.value=false;managementRefreshPending=false;managementError.value=''})

async function selectStageStatus(stageId:string, value:string, onRegular?: (code:string)=>void) {
  const row=managementStage(stageId), current=record.value, actor=auth.userId, session=auth.sessionId
  if (managementBusy.value || !current) return
  const pending=value===MANAGEMENT_VALIDATION_CODE
  if (!pending && !row?.pending) {onRegular?.(value);return}
  if (!row || row.pending===pending || !(pending ? row.canRequest : row.canResolve)) return
  const generation=++managementRequestGeneration
  const active=()=>generation===managementRequestGeneration && caseId.value===current.id && record.value?.id===current.id && auth.userId===actor && auth.sessionId===session
  managementBusy.value=true;managementError.value=''
  try {
    const saved=await operationsApi.recordManagementValidation(current.id,stageId,{pending,expectedCaseVersion:current.version,expectedStageVersion:row.stageVersion,reason:'Cambio de estado operativo desde el selector'})
    if(active()) {
      await load(true,{baseVersion:current.version,baseStageVersion:row.stageVersion,saved})
      if(active() && !!record.value?.managementValidationStages?.find(stage=>stage.stageId===stageId)?.pending!==pending)
        managementError.value='El estado guardado no coincide con la revisión vigente. Actualice el expediente.'
    }
  } catch(e) {
    if(active()) {
      managementError.value=e instanceof Error?e.message:'No se pudo actualizar el estado operativo.'
      await load(true)
    }
  } finally {
    if(generation===managementRequestGeneration) {
      managementBusy.value=false
      if(managementRefreshPending && active()) {
        managementRefreshPending=false
        void load(true)
      }
    }
  }
}
const financeStatusDraft = ref('')
const financeEvidenceDraft = ref('')
const financeStatusBusy = ref(false)
const financeStatusError = ref('')
watch([caseId,()=>auth.userId],()=>{financeStatusDraft.value='';financeEvidenceDraft.value='';financeStatusError.value=''})
async function saveFinancialStatus() {
  const current=record.value, actor=auth.userId
  if(!current || financeStatusBusy.value || !financeEvidenceDraft.value.trim() ||
      !current.financialStatusOptions?.some(option=>option.code===financeStatusDraft.value)) return
  financeStatusBusy.value=true;financeStatusError.value=''
  try {
    await operationsApi.recordFinancialStatus(current.id,{expectedCaseVersion:current.version,statusCode:financeStatusDraft.value,evidence:financeEvidenceDraft.value.trim()})
    if(caseId.value===current.id&&auth.userId===actor) {
      toast.success(toastText('actions.financeSaved'))
      financeStatusDraft.value='';financeEvidenceDraft.value='';await load(true)
    }
  } catch(e) {
    if (caseId.value === current.id && auth.userId === actor) {
      financeStatusError.value = e instanceof Error ? e.message : 'No se pudo registrar el avance financiero.'
      toast.backendError(e, undefined, toastText('actions.financeFailed'))
    }
  } finally {financeStatusBusy.value=false}
}
const currentResponsibility = computed(() => workspaceResponsibility(workspace.value))
const currentDepartmentStatus = computed(() => effectiveOperationsStatus(record.value?.operationalStatusLabel, record.value?.operationalStatusCode))
function responsibleName(id: string | null | undefined): string {
  return id ? responsibleNames.value[id] || 'Nombre pendiente de consulta' : 'Sin operativo asignado'
}
const { openingDocuments, downloadDocument, documentError } = useOpeningDocuments(() => openingData.value.supportDocuments)
const openingServices = computed(() => serviceLabels(openingData.value))
const openingSummaryStep = computed(() => summaryLifecycleSteps(workspace.value?.stages ?? [],
  currentResponsibility.value?.id, record.value?.status, record.value?.apertureType)[0])
const summaryItinerary = computed(() => {
  const projected = workspace.value?.summaryLegs
  return projected?.length ? projected : itineraryCurrent.value?.routeOverview ?? []
})
const summaryStageRows = computed(() => {
  const route = workspace.value?.summaryStages
  if (route?.length) {
    const legs = summaryItinerary.value
    const transversal = route.find(stage => stage.kind === 'TRANSVERSAL')
    const transit = route.filter(stage => stage.kind === 'TRANSIT')
    const active = (state: string) => ['READY', 'IN_PROGRESS'].includes(state)
    let hub = 0
    const hubCount = route.filter(stage => stage.kind === 'HUB').length
    const rows = route.map(stage => {
      const label = stage.kind === 'HUB' ? 'Destino HUB' + (hubCount > 1 ? ' ' + ++hub : '') :
        stage.kind === 'DESTINATION' ? (stage.department === 'COORDINACION_ORIGEN' ? 'Destino Regional' : 'Destino final') :
        ['TRANSVERSAL', 'TRANSIT', 'REGIONAL'].includes(stage.kind) ? 'Tránsito' :
        stage.kind === 'ORIGIN' ? 'Origen' : summaryDepartmentLabel(stage.department)
      return { ...stage, label }
    })
    if (transversal) {
      const index = rows.findIndex(row => row.id === transversal.id)
      rows.splice(index, 1)
      const origin = rows.findIndex(row => row.kind === 'ORIGIN')
      const arrived = legs.length > 0 && legs.every(leg => leg.status === 'COMPLETED')
      const departed = legs.some(leg => leg.actualDepartureAtUtc)
      rows.splice(origin + 1, 0, { ...transversal, label: 'Tránsito',
        status: arrived ? 'COMPLETED' : departed ? 'IN_PROGRESS' : transversal.status,
        location: legs.length ? [legs[0]?.fromLabel, legs.at(-1)?.toLabel].filter(Boolean).join(' → ') : transversal.location })
      return rows
    }
    if (!transit.length && !legs.length) return rows
    const first = transit[0]
    const allArrived = legs.length > 0 && legs.every(leg => leg.status === 'COMPLETED')
    const started = transit.some(stage => active(stage.status) || stage.status === 'COMPLETED') ||
      legs.some(leg => !!leg.actualDepartureAtUtc || ['IN_PROGRESS', 'COMPLETED'].includes(leg.status))
    const completed = (allArrived || !legs.length) && transit.every(stage => stage.status === 'COMPLETED')
    const transitRow = {
      id: first?.id ?? 'route-transit', kind: 'TRANSIT', department: first?.department ?? 'TRANSITO',
      label: 'Tránsito',
      location: legs.length ? [legs[0]?.fromLabel, legs.at(-1)?.toLabel].filter(Boolean).join(' → ') : first?.location ?? '',
      teamName: [...new Set(transit.map(stage => stage.teamName).filter(Boolean))].join(' · ') || null,
      status: completed ? 'COMPLETED' : started ? 'IN_PROGRESS' : 'PENDING',
      startedAtUtc: first?.startedAtUtc ?? legs.find(leg => leg.actualDepartureAtUtc)?.actualDepartureAtUtc ?? null,
      completedAtUtc: completed ? transit.at(-1)?.completedAtUtc ?? legs.at(-1)?.actualArrivalAtUtc ?? null : null,
    }
    const index = first ? rows.findIndex(row => row.id === first.id) : rows.findIndex(row => row.kind !== 'ORIGIN')
    rows.splice(index < 0 ? rows.length : index, first ? 1 : 0, transitRow)
    return rows.filter(row => row.kind !== 'TRANSIT' || row === transitRow)
  }
  const rank = (code: string) => code === 'COORDINACION_ORIGEN' ? 0 : code === 'TRANSITO' ? 1 : code === 'FINANZAS' ? 3 : 2
  return (workspace.value?.stages ?? []).filter(stage => !['APERTURAS','DOCUMENTACION','QUO'].includes(stage.departmentCode) &&
    !['SKIPPED','SUPERSEDED','CANCELLED'].includes(stage.status))
    .sort((a,b) => rank(a.departmentCode) - rank(b.departmentCode)).map(stage => ({
      ...stage, label: summaryDepartmentLabel(stage.departmentCode), location: '',
    }))
})
const summarySteps = computed(() => summaryStageRows.value.map(stage => {
  const checks = routing.stages.value.find(instance => instance.id === stage.id)?.checklist
    .filter(check => !check.transitionOnly)
  const progress = stage.status === 'COMPLETED' ? 100 : checks?.length
    ? Math.round(100 * checks.filter(check => check.completedBy).length / checks.length)
    : stage.status === 'PENDING' ? 0 : null
  return {
    key: stage.id, label: stage.label, location: stage.location,
    transversal: 'kind' in stage && stage.kind === 'TRANSVERSAL',
    state: stage.status === 'COMPLETED' ? 'completed' : ['READY', 'IN_PROGRESS', 'CHANGES_REQUIRED'].includes(stage.status) ? 'current' : 'upcoming',
    hint: operationsStageState(stage.status).label, team: stage.teamName,
    progress,
  }
}))
const summaryStageCards = computed(() => summaryStageRows.value.map(stage => ({
  id: stage.id, label: [stage.label, stage.location].filter(Boolean).join(' · '), team: stage.teamName,
  status: operationsStageState(stage.status).label, started: stage.startedAtUtc ? dateLabel(stage.startedAtUtc) : null,
  completed: stage.completedAtUtc ? dateLabel(stage.completedAtUtc) : null,
})))
const summaryLegCards = computed(() => summaryItinerary.value.map(leg => ({
  id: leg.id, sequence: leg.sequence, from: leg.fromLabel, to: leg.toLabel,
  transport: statusLabel(leg.transportCode), reference: leg.consolidationReference,
  status: operationsStageState(leg.status === 'DRAFT' ? 'PLANNED' : leg.status).label,
  etd: formatLegCalendarDate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes),
  eta: formatLegCalendarDate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes),
  atd: leg.actualDepartureAtUtc ? dateLabel(leg.actualDepartureAtUtc) : null,
  ata: leg.actualArrivalAtUtc ? dateLabel(leg.actualArrivalAtUtc) : null,
})))
const summaryRoute = computed(() => summaryRoutePoints(
  originShipmentSeed(openingData.value, record.value?.modalityCode || '').transportType,
  {pol: openingField('pol',openingData.value), poe: openingField('poe',openingData.value), pod: openingField('pod',openingData.value)}))
const summaryMilestone = computed(() => nextSummaryMilestone(workspace.value?.milestones ?? []))
const summarySemaphore = computed(() => !completeness.value ? 'Sin consultar' :
  isOperationsCaseOnHold(record.value?.status) ? 'En espera' :
  completeness.value.missingFields.length || commercialSeverity.value === 'RED' ? 'Atención requerida' :
  completeness.value.fields.some(field => field.completionStatus === 'PENDIENTE_PERMITIDO') || commercialSeverity.value === 'YELLOW' ? 'Datos por confirmar' : 'Sin bloqueantes conocidos')
const summaryGeneral = computed(() => [
  {label:'Estado del expediente',value:operationsLabel(record.value?.status)},
  {label:'Tipo de operación',value:summaryOperationLabel(openingData.value) || 'Por confirmar'},
  {label:'Última actualización',value:formatCaseLastUpdate(record.value?.updatedAtUtc)},
])
const summaryCommercialFields = computed(() => [
  {label:'Ejecutivo comercial',value:clientExecutiveName.value || readable(openingData.value.executiveName) || responsibleName(record.value?.executiveUserId)},
  {label:'PO / referencia del cliente',value:openingField('clientPoReference',openingData.value) || 'Sin referencia'},
])
const summaryAssignmentFields = computed(() => [
  {label:'Equipo',value:currentResponsibility.value?.teamName || 'Por asignar'},
  {label:'Operativo',value:responsibleName(currentResponsibility.value?.assignedUserId)},
  {label:'Etapa actual',value:currentResponsibility.value ? summaryDepartmentLabel(currentResponsibility.value.departmentCode) : 'Por iniciar'},
  {label:'Fecha de asignación',value:dateLabel(currentResponsibility.value?.assignedAtUtc)},
])
const summaryOriginDeparture = computed(() => origin.value?.progress?.actualDepartureAtUtc || null)
const summaryLogistics = computed(() => {
  const rows = openingSections.value.flatMap(section => section.rows)
  const labels = ['Peso estimado','Peso real','Volumen','Bultos']
  return labels.flatMap(label => rows.filter(row => row.label === label))
})
const summaryDetailSections = computed(() => {
  const groups = [
    {title:'Ruta, condiciones y proveedores',phase:'opening',keys:['carrierReference','agentReference','airline','roadCarrierReference','lclGroupAgentReference','haulageMode','portHandlingMode','pickupAddress','destinationAddress','whsName','warehouseAddress','consolidationType','consolidationNumber','consolidationReference','externalConsolidationReference']},
    {title:'Mercancía y condiciones especiales',phase:'opening',keys:['cargoDescription','cabysCode','cargoNature','isImo','stackable','overweight','packageType','cargoValue']},
    {title:'Participantes y referencias de transporte',phase:'origin',keys:['shippers','consignee','notify','bookingNumber','hblNumber','mblNumber','gcf','tracking','invoiceReference','departureVessel','departureVoyage']},
    {title:'Fechas y almacén de origen',phase:'origin',keys:['etm','eta','shippingOrderDate','bookingConfirmedDate','cargoReadyDate','estimatedLoadingDate','warehouseEntryNumber','warehouseEntryDate','estimatedWarehouseEntryDate']},
    {title:'Condiciones comerciales de referencia',phase:'opening',keys:['transitTime','freeDays','validFrom','validTo','observations']},
  ]
  const rows = openingSections.value.flatMap(section => section.rows)
  return groups.map(group => ({title:group.title, phase:group.phase, rows:group.keys.flatMap(key => rows.filter(row => row.key === key))})).filter(group => group.rows.length)
})
const summaryTransportIcon = computed(() => {
  const mode = String(openingData.value.transportType || record.value?.modalityCode || '').toUpperCase()
  return /AIR|A[EÉ]REO/.test(mode) ? Plane : /FTL|LTL|ROAD|TERRESTRE/.test(mode) ? Truck : Ship
})
async function loadResponsibleNames(ids: Array<string | null | undefined>, current: number) {
  const uniques = [...new Set(ids.filter((x): x is string => Boolean(x)))]
  if (!uniques.length || !auth.hasScope('operations.audit.read')) return
  try {
    const found = await operationsApi.auditActors(uniques)
    if (current === sequence) responsibleNames.value = {
      ...responsibleNames.value,
      ...Object.fromEntries(found.items.map(p => [p.id, p.displayName || p.userName])),
    }
  } catch { /* A missing Auth display name must not hide the expediente. */ }
}
type WorkspaceTabCode = OperationsTabCode | 'DESTINO'
const selectedTab = ref<WorkspaceTabCode>('RESUMEN')
watch([caseId,()=>auth.userId,selectedTab],()=>{managementError.value=''})
watch([caseId, () => auth.userId, () => auth.sessionId], () => { documentationEditing.value = false; documentationVersion.value = null; resetCargoDraft() })
watch([selectedTab, () => record.value?.id, () => record.value?.version], async ([tab, id, version]) => {
  documentationCargoEditable.value = false
  if (tab !== 'DOCUMENTACION' || !id) return
  try {
    const snapshot = await operationsApi.cargoDetail(id, 'DOCUMENTACION')
    if (selectedTab.value === tab && record.value?.id === id && record.value.version === version)
      documentationCargoEditable.value = snapshot.canEdit && snapshot.version === version
  } catch { /* deny by default */ }
})
watch([caseId, selectedTab], closeEquipmentExtra)
const directOriginTracking = computed(() => !activeRouting.value && !routing.state.readFailed &&
  access.value.find(tab => tab.code === 'TRANSITO')?.ownerDepartment === 'COORDINACION_ORIGEN')
const selectedLegacyStageId = computed(() => {
  const tab = access.value.find(item => item.code === selectedTab.value)
  return tab?.ownerDepartment && tab.ownerDepartment !== tab.code ? undefined : tab?.stageId
})
const summaryDetailTitles = { cuenta: 'Cuenta y contactos', validacion: 'Validación de apertura', responsables: 'Responsables por etapa', documentos: 'Documentos y trámites vinculados', pricing: 'Alertas comerciales', embarque: 'Detalle del embarque', notificaciones: 'Notificaciones al cliente', historial: 'Historial del expediente' } as const
const summaryDetail = ref<keyof typeof summaryDetailTitles | null>(null)
const summaryDetailTitle = computed(() => summaryDetail.value ? summaryDetailTitles[summaryDetail.value] : '')
watch([caseId, selectedTab], () => { summaryDetail.value = null; associatedTeamsEditing.value = false; associatedTeamsDraft.value = [] })
const transitTracking = ref<OperationsTransitTracking | null>(null)
const transitTrackingError = ref('')
const panamaTracking = ref<OperationsTransitTracking | null>(null)
const panamaTrackingError = ref('')
const transitReviewOpen = ref(false)
const transitReviewReason = ref('')
const transitReviewVersion = ref<number | null>(null)
const transitReviewBusy = ref(false)
const transitReviewError = ref('')
const transitTrackingCurrent = computed(() => {
  const tracking = selectedTab.value === 'DESTINO' ? panamaTracking.value : transitTracking.value
  return tracking?.caseId === record.value?.id && tracking?.caseVersion === record.value?.version &&
    (!selectedRoutingId.value || tracking?.stageId === selectedRoutingId.value) ? tracking : null
})
const transitHistory = computed(() => [...(transitTrackingCurrent.value?.observations || [])].reverse().sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)))
const transitLatest = computed(() => transitHistory.value[0])
const transitLatestLocation = computed(() => transitHistory.value.find(row => row.location?.trim())?.location || '')
function openTransitReview() {
  const current = transitTrackingCurrent.value
  if (!current?.canReviewOrigin || transitReviewBusy.value || transitFormOpen.value) return
  transitReviewVersion.value = current.caseVersion
  transitReviewReason.value = ''; transitReviewError.value = ''; transitReviewOpen.value = true
}
async function submitTransitReview() {
  const current = transitTrackingCurrent.value, id = record.value?.id, actor = auth.userId
  if (!id || !current?.canReviewOrigin || transitReviewBusy.value || transitReviewVersion.value !== current.caseVersion ||
      (current.originReview?.reviewedAt && !transitReviewReason.value.trim()) || transitReviewReason.value.trim().length > 2000) return
  transitReviewBusy.value = true; transitReviewError.value = ''
  try {
    await operationsApi.reviewTransitOrigin(id, {expectedCaseVersion: current.caseVersion, reason: transitReviewReason.value.trim() || null})
    if (caseId.value !== id || auth.userId !== actor) return
    transitReviewOpen.value = false; transitReviewReason.value = ''; transitReviewVersion.value = null
    await load(true)
    if (caseId.value === id && auth.userId === actor) {
      message.value = 'Revisión de Origen registrada.'
      toast.success(toastText('actions.originReview'))
    }
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) {
      transitReviewError.value = 'No se pudo registrar la revisión. Verifica los datos y la versión vigente.'
      toast.backendError(cause, undefined, toastText('actions.originReviewFailed'))
    }
  } finally { if (caseId.value === id && auth.userId === actor) transitReviewBusy.value = false }
}

const transitStatusOptions = computed(() => {
  const mode = transitTrackingCurrent.value?.transport
  return [{value:'IN_TRANSIT',label:'En tránsito'}, {value:'DELAYED',label:'Retrasado'}, {value:'CUSTOMS_HOLD',label:'Retenido en aduana'},
    ...(mode === 'ROAD' ? [{value:'AT_BORDER',label:'En frontera'}] : []),
    ...(mode === 'MARITIME' ? [{value:'TRANSSHIPMENT',label:'En transbordo'}] : []),
    ...(mode === 'AIR' || mode === 'MULTIMODAL' ? [{value:'CONNECTION',label:'En conexión'}] : [])]
})
const transitEventOptions = computed(() => {
  const mode = transitTrackingCurrent.value?.transport
  return [{value:'TRACKING',label:'Seguimiento / actualización'}, {value:'INCIDENT',label:'Incidencia / revisión de incidencias'}, {value:'DELAY',label:'Retraso'}, {value:'DELAY_NOTICE',label:'Carta de retraso / revisión de aplicabilidad'},
    ...(mode === 'ROAD' ? [{value:'BORDER',label:'Cruce fronterizo'}, {value:'VEHICLE_CHANGE',label:'Cambio de conductor o equipo'}] : []),
    ...(mode === 'MARITIME' ? [{value:'TRANSSHIPMENT',label:'Transbordo / roleo'}] : []),
    ...(['AIR','MARITIME','MULTIMODAL'].includes(mode || '') ? [{value:'CONNECTION',label:'Conexión'}] : [])]
})
const transitStateLabel = (code?: string) => transitStatusOptions.value.find(x => x.value === code)?.label || code || 'Sin seguimiento registrado'
const transitEventLabel = (code: string) => transitEventOptions.value.find(x => x.value === code)?.label || code
const localTransitDate = (value?: string | null) => {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value + 'T00:00'
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) return ''
  return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
const transitIso = (value: string) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null
const transitForm = ref<{expectedCaseVersion:number; requestId:string; status:string; location:string; occurred:string; next:string; kind:string; detail:string; reference:string; eta:string; initialEta:string} | null>(null)
const transitArrivalForm = ref<{expectedCaseVersion:number; actualAt:string; evidence:string} | null>(null)
const transitHandoffForm = ref<{expectedCaseVersion:number} | null>(null)
const transitBusy = ref(false)
const transitFormError = ref('')
const transitFormOpen = computed(() => !!(transitForm.value || transitArrivalForm.value || transitHandoffForm.value))
const transitFormStale = computed(() => (transitForm.value || transitArrivalForm.value || transitHandoffForm.value)?.expectedCaseVersion !== record.value?.version)
let transitDraftBase: string | undefined
function transitSnapshotKey(snapshot: OperationsTransitTracking) {
  const { caseVersion: _version, ...facts } = snapshot
  return JSON.stringify(facts)
}
function rebaseTransitForm(snapshot: OperationsTransitTracking | null | undefined) {
  const form = transitForm.value || transitArrivalForm.value || transitHandoffForm.value
  if (!form || !snapshot || transitSnapshotKey(snapshot) !== transitDraftBase) return false
  form.expectedCaseVersion = snapshot.caseVersion
  return true
}
watch(transitTrackingCurrent, rebaseTransitForm)
// The persisted stage, not the itinerary badge, owns the administrative handoff.
const transitHandoffStageStatus = computed(() => transitTrackingCurrent.value?.stageStatus ||
  workspace.value?.stages.find(s => s.id === transitTrackingCurrent.value?.stageId)?.status ||
  workspace.value?.stages.find(s => s.departmentCode === 'TRANSITO')?.status)
const transitHandoffDone = computed(() => transitHandoffStageStatus.value === 'COMPLETED' &&
  (transitTrackingCurrent.value?.handoffCompleted ?? !!transitTrackingCurrent.value?.arrivalAt))
const transitHandoffPanama = computed(() => transitTrackingCurrent.value?.handoffTarget === 'PANAMA' ||
  transitTrackingCurrent.value?.panamaHandoffPending === true ||
  (!transitTrackingCurrent.value?.handoffTarget && !!itineraryCurrent.value?.panamaHandoff))
const transitHandoffLabel = computed(() => transitHandoffPanama.value ? 'Cerrar Tránsito y transferir a Panamá' : 'Cerrar Tránsito y transferir a Destino')
const transitHandoffReady = computed(() => {
  const current = transitTrackingCurrent.value
  if (!current || activeRouting.value || transitHandoffDone.value || directOriginTracking.value || !current.arrivalAt) return false
  const gateReady = stageCanAdvance(current.stageId)
  if (current.canHandoff) return current.panamaHandoffPending === true || gateReady
  // Rolling-deploy compatibility only: older projections could claim Panama
  // handoff before the workspace had closed. The API still validates scope,
  // assignment, current version and verified arrival in the transaction.
  return current.stageStatus === undefined && !!itineraryCurrent.value?.panamaHandoff &&
    ['READY','IN_PROGRESS'].includes(transitHandoffStageStatus.value || '') &&
    level('TRANSITO') === 'EDITABLE' && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.transitHandoff) && gateReady
})
function openTransitForm() {
  const current = transitTrackingCurrent.value
  if (!current?.canEdit || transitBusy.value || transitFormOpen.value || originEditing.value || documentationEditing.value || commonDraft.value || destinationDraft.value) return
  const previous = transitLatest.value
  transitFormError.value = ''
  const initialEta = current.hasLegs ? '' : localTransitDate(current.legacyEta || openingField('eta', openingData.value))
  transitDraftBase = transitSnapshotKey(current)
  transitForm.value = {expectedCaseVersion:current.caseVersion,requestId:crypto.randomUUID(),status:previous?.status || 'IN_TRANSIT',
    location:transitLatestLocation.value,occurred:localTransitDate(new Date().toISOString()),next:localTransitDate(previous?.nextUpdateAt && Date.parse(previous.nextUpdateAt) >= Date.now() ? previous.nextUpdateAt : null),kind:'TRACKING',detail:'',reference:'',eta:initialEta,initialEta}
}
function openTransitArrival() {
  const current = transitTrackingCurrent.value
  if (!current?.canConfirmArrival || transitBusy.value || transitFormOpen.value) return
  transitFormError.value = ''
  transitDraftBase = transitSnapshotKey(current)
  transitArrivalForm.value = {expectedCaseVersion:current.caseVersion,actualAt:localTransitDate(new Date().toISOString()),evidence:''}
}
function openTransitHandoff() {
  const current = transitTrackingCurrent.value
  if (!current || !transitHandoffReady.value || transitBusy.value || transitFormOpen.value) return
  transitFormError.value = ''
  transitDraftBase = transitSnapshotKey(current)
  transitHandoffForm.value = {expectedCaseVersion:current.caseVersion}
}
function closeTransitForm() {
  if (transitBusy.value) return
  transitForm.value = null; transitArrivalForm.value = null; transitHandoffForm.value = null; transitFormError.value = ''
}
const transitRoutineUpdate = computed(() => transitForm.value?.kind === 'TRACKING')
const transitPayload = computed<TransitTrackingInput | null>(() => {
  const form = transitForm.value, current = transitTrackingCurrent.value
  if (!form || !current?.canEdit || transitFormStale.value ||
      (!transitRoutineUpdate.value && (!form.location.trim() || !form.detail.trim())) || form.location.length > 250 ||
      form.detail.length > 4000 || form.reference.length > 250 ||
      !transitStatusOptions.value.some(x=>x.value===form.status) || !transitEventOptions.value.some(x=>x.value===form.kind)) return null
  const occurredAt = transitIso(form.occurred), nextUpdateAt = transitIso(form.next), legacyEta = current.hasLegs || form.eta === form.initialEta ? null : transitIso(form.eta)
  if (transitRoutineUpdate.value && current.transport !== 'MARITIME' &&
      !form.location.trim() && !form.detail.trim() && !form.reference.trim() && !nextUpdateAt && !legacyEta &&
      form.status === (transitLatest.value?.status || 'IN_TRANSIT')) return null
  if (!occurredAt || Date.parse(occurredAt)>Date.now() || (form.next && (!nextUpdateAt || Date.parse(nextUpdateAt)<Date.parse(occurredAt))) ||
    (!current.hasLegs && form.eta !== form.initialEta && form.eta && (!legacyEta || (current.departureAt && Date.parse(legacyEta)<Date.parse(current.departureAt))))) return null
  return {requestId:form.requestId,expectedCaseVersion:form.expectedCaseVersion,status:form.status,location:form.location.trim(),occurredAt,
    nextUpdateAt,kind:form.kind,detail:form.detail.trim(),reference:form.reference.trim() || null,legacyEta}
})
const transitArrivalValid = computed(() => {
  const form=transitArrivalForm.value, current=transitTrackingCurrent.value
  const at=form && transitIso(form.actualAt)
  return !!(form && at && current?.canConfirmArrival && current.departureAt && !transitFormStale.value &&
    Date.parse(at)>=Date.parse(current.departureAt) && Date.parse(at)<=Date.now() && form.evidence.trim().length>=10 && form.evidence.trim().length<=2000)
})
async function submitTransitForm() {
  const id=record.value?.id, actor=auth.userId, payload=transitPayload.value, arrival=transitArrivalForm.value, handoff=transitHandoffForm.value
  if (!id || transitBusy.value || transitFormStale.value || (!payload && !transitArrivalValid.value && !(handoff && transitHandoffReady.value))) return
  transitBusy.value=true; transitFormError.value=''
  try {
    const save = () => {
      const current = transitTrackingCurrent.value
      if (payload && transitForm.value && current) return operationsApi.saveTransitTracking(id,
        { ...payload, expectedCaseVersion: transitForm.value.expectedCaseVersion },
        current.ownerDepartment === 'PANAMA' ? 'PANAMA' : undefined, selectedRoutingId.value)
      if (arrival && transitArrivalValid.value) return operationsApi.confirmTransitArrival(id,{expectedCaseVersion:arrival.expectedCaseVersion,actualAt:transitIso(arrival.actualAt)!,evidence:arrival.evidence.trim()})
      if (handoff && transitHandoffReady.value) return operationsApi.transferTransitDestination(id,handoff)
      throw new Error('Los datos vigentes impiden guardar el cambio. El borrador sigue disponible.')
    }
    const version = record.value?.version
    try { await save() }
    catch (cause) {
      if (!(cause instanceof ApiError) || cause.code !== 'OPERATIONS_CASE_VERSION_CONFLICT') throw cause
      await load(true)
      if (caseId.value !== id || auth.userId !== actor) return
      if (record.value?.version === version || !rebaseTransitForm(transitTrackingCurrent.value)) throw cause
      await save()
    }
    if (caseId.value!==id || auth.userId!==actor) return
    transitForm.value=null; transitArrivalForm.value=null; transitHandoffForm.value=null
    await load(true)
    if (caseId.value===id && auth.userId===actor) {
      message.value=handoff ? 'Transferencia a Destino registrada.' : arrival ? 'Llegada real confirmada. Ahora puedes transferir el expediente cuando corresponda.' : 'Seguimiento guardado y auditado.'
      toast.success(message.value)
      if (handoff && hasAuthorizedDestination.value) selectCaseTab('DESTINO')
    }
  } catch (cause) {
    if (caseId.value===id && auth.userId===actor) { transitFormError.value=workflowFailure(cause); toast.error(transitFormError.value) }
  } finally { if (caseId.value===id && auth.userId===actor) transitBusy.value=false }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => {
  transitTracking.value=null; panamaTracking.value=null; panamaTrackingError.value=''; transitTrackingError.value=''; transitBusy.value=false; closeTransitForm()
  transitReviewOpen.value=false; transitReviewReason.value=''; transitReviewVersion.value=null; transitReviewBusy.value=false; transitReviewError.value=''
})
const itinerary = ref<OperationsItinerary | null>(null)
const itineraryError = ref('')
const itineraryCurrent = computed(() => currentItinerary(itinerary.value, record.value?.id, record.value?.version))
const authorizedDestinations = computed(() => destinationSections(itineraryCurrent.value))
const destinationEstimateLeg = (legId: string | null) => authorizedDestinations.value.find(section => section.legId === legId)
const panamaRoadLegs = computed(() => (itineraryCurrent.value?.transit || []).filter(leg => leg.transportCode === 'ROAD' && leg.ownerDepartment === 'PANAMA' && !!leg.ownerStageId && authorizedDestinationStageIds.value.has(leg.ownerStageId)))
const hubLegs = computed(() => (itineraryCurrent.value?.transit || []).filter(leg => !!leg.ownerDepartment && leg.ownerDepartment !== 'TRANSITO' && leg.ownerDepartment !== 'COORDINACION_ORIGEN' && !!leg.ownerStageId && authorizedDestinationStageIds.value.has(leg.ownerStageId)))
const transitOwnedLegs = computed(() => (itineraryCurrent.value?.transit || []).filter(leg =>
  selectedRoutingStage.value?.kind === 'TRANSVERSAL' || leg.ownerDepartment === 'TRANSITO'))
const destinationItineraryLegIds = computed(() => new Set([
  ...(itineraryCurrent.value?.destinations ?? []).filter(section => authorizedDestinationStageIds.value.has(section.stageId)).map(section => section.legId),
  ...hubLegs.value.map(leg => leg.id),
]))
function stageItineraryLeg(leg: { id: string; sequence: number }) {
  if (selectedTab.value === 'COORDINACION_ORIGEN') return leg.sequence === 1
  if (selectedTab.value === 'DESTINO') return destinationItineraryLegIds.value.has(leg.id)
  return true
}
const transitRouteOverview = computed(() => (itineraryCurrent.value?.routeOverview ?? []).filter(stageItineraryLeg))
const sharedItineraryLegs = computed(() => {
  const current = itineraryCurrent.value
  if (!current) return []
  const owned = selectedTab.value === 'TRANSITO' ? transitOwnedLegs.value : []
  const destinationOwned = selectedTab.value === 'DESTINO'
    ? new Set(current.transit.filter(leg => leg.ownerDepartment && leg.ownerDepartment !== 'TRANSITO' &&
        leg.ownerStageId && authorizedDestinationStageIds.value.has(leg.ownerStageId)).map(leg => leg.id))
    : new Set<string>()
  const shared = (current.sharedPlanningLegs ?? []).filter(leg =>
    stageItineraryLeg(leg) && !owned.some(row => row.id === leg.id) && !destinationOwned.has(leg.id))
  return [...owned, ...shared].sort((a,b) => a.sequence - b.sequence)
})
const legConsolidationDraft = ref<{caseId:string;caseVersion:number;legId:string;legVersion:number;idtra:string;scheduleId:string}|null>(null)
const legConsolidationOptions = ref<ScheduleRow[]>([])
const legConsolidationBusy = ref(false)
const legConsolidationError = ref('')
async function openLegConsolidation(leg: OperationsItineraryLeg) {
  const current=itineraryCurrent.value, detail=record.value
  if (!current || !detail || !leg.canLinkConsolidation || legConsolidationBusy.value) return
  const draft={caseId:detail.id,caseVersion:current.caseVersion,legId:leg.id,legVersion:leg.version,idtra:detail.idtra,scheduleId:leg.consolidationScheduleId||''}
  legConsolidationDraft.value=draft; legConsolidationBusy.value=true; legConsolidationOptions.value=[]; legConsolidationError.value=''
  try {
    const rows=await consolidationItinerariesForModality(leg.transportCode==='MARITIME'?'LCL':'LTL', {planningCaseId:detail.id,planningLegId:leg.id})
    if(legConsolidationDraft.value?.legId===draft.legId && caseId.value===draft.caseId)
      legConsolidationOptions.value=rows.filter(row=>row.canLink)
  } catch {
    if(legConsolidationDraft.value?.legId===draft.legId) legConsolidationError.value='No se pudo cargar el catálogo de consolidados.'
  } finally { legConsolidationBusy.value=false }
}
async function saveLegConsolidation() {
  const draft=legConsolidationDraft.value, current=itineraryCurrent.value
  if(!draft || !current || caseId.value!==draft.caseId || current.caseVersion!==draft.caseVersion ||
      ![...current.transit,...(current.sharedPlanningLegs ?? [])].some(leg=>leg.id===draft.legId && leg.version===draft.legVersion && leg.canLinkConsolidation) ||
      !legConsolidationOptions.value.some(row=>row.id===draft.scheduleId) || legConsolidationBusy.value) return
  legConsolidationBusy.value=true; legConsolidationError.value=''
  try {
    await consolidationItineraryApi.linkLeg(draft.scheduleId,{idtra:draft.idtra,legId:draft.legId,expectedCaseVersion:draft.caseVersion,expectedLegVersion:draft.legVersion})
    if(caseId.value===draft.caseId) { toast.success(toastText('actions.itineraryConsolidation')); legConsolidationDraft.value=null; await load(true) }
  } catch(cause) {
    if (caseId.value === draft.caseId) {
      legConsolidationError.value = workflowFailure(cause)
      toast.backendError(cause, legConsolidationError.value, toastText('actions.itineraryConsolidationFailed'))
    }
  } finally { legConsolidationBusy.value=false }
}
watch([caseId,()=>auth.userId],()=>{legConsolidationDraft.value=null;legConsolidationOptions.value=[];legConsolidationError.value=''})
const isPanamaEntry = (section: OperationsDestinationSection) => section.countryCode === 'PA' && section.kind === 'ENTRY_TRANSFER' && !!itineraryCurrent.value?.panamaHandoff
const previousDestination = (leg: OperationsItineraryLeg) => authorizedDestinations.value.find(section => section.sequence === leg.sequence - 1 && section.kind === 'ENTRY_TRANSFER' && !section.destinationCompleted)
const intermediateDestinationLabel = (leg: OperationsItineraryLeg) => itineraryCurrent.value?.transit.find(previous => previous.sequence === leg.sequence - 1)?.toLabel || 'destino intermedio'
const destinationCommon = ref<DestinationCommonWorkspace|null>(null)
const destinationCommonError = ref('')
const destinationCommonLoading = ref(false)
const destinationCommonRows = computed(() => destinationCommon.value?.caseId===caseId.value ?
  destinationCommon.value.sections.filter(row => !selectedRoutingId.value || row.scope.stageId === selectedRoutingId.value) : [])
const commonDraft = ref<{caseId:string;caseVersion:number;stageId:string;stageVersion:number;key:string;fields:Record<string,string>;units:DestinationCommonUnit[];baseFields:Record<string,string>;baseUnits:DestinationCommonUnit[]}|null>(null)
const commonDraftPatch = computed(() => {
  const draft=commonDraft.value
  if(!draft) return null
  const fields=Object.fromEntries(Object.entries(draft.fields).filter(([key,value]) => value !== (draft.baseFields[key] ?? '')))
  const units=JSON.stringify(draft.units)===JSON.stringify(draft.baseUnits) ? undefined : draft.units
  return {fields,units,dirty:Object.keys(fields).length>0 || units!==undefined}
})
const commonOptions = ref<DestinationCommonOptions|null>(null)
const commonOptionsBusy = ref(false)
const commonSaveBusy = ref(false)
const commonSaveError = ref('')
const commonConflictFields = ref<string[]>([])
const commonConflictVersion = ref<number>()
let commonLoadSequence = 0
let commonEditSequence = 0
const commonIdentity = (section:DestinationCommonSection) => section.scope.stageId+':'+section.scope.key
const commonEditing = (section:DestinationCommonSection) => !!commonDraft.value && commonDraft.value.stageId===section.scope.stageId && commonDraft.value.key===section.scope.key
const commonDraftCurrent = computed(() => {
  const draft=commonDraft.value, snapshot=destinationCommon.value
  return !!draft && !!snapshot && draft.caseId===caseId.value && snapshot.caseId===draft.caseId &&
    snapshot.caseVersion===draft.caseVersion && record.value?.version===draft.caseVersion &&
    snapshot.sections.some(s=>s.scope.stageId===draft.stageId&&s.scope.key===draft.key&&s.stageVersion===draft.stageVersion&&s.canEdit)
})
async function loadDestinationCommon() {
  const id=caseId.value, actor=auth.userId, seq=++commonLoadSequence
  if(selectedTab.value!=='DESTINO'||!record.value||!id) return
  destinationCommonLoading.value=true; destinationCommonError.value=''
  try {
    const result=await operationsApi.caseDestinationCommon(id)
    if(seq===commonLoadSequence&&caseId.value===id&&auth.userId===actor&&result.caseId===id) destinationCommon.value=result
  } catch {
    if(seq===commonLoadSequence&&caseId.value===id&&auth.userId===actor) { destinationCommon.value=null; destinationCommonError.value='No se pudo consultar el avance común de Destino.' }
  } finally { if(seq===commonLoadSequence) destinationCommonLoading.value=false }
}
function emptyDestinationUnit(number:string):DestinationCommonUnit {
  return {number,start:null,counting:null,authorizedDays:null,conditionDocumentId:null,plannedReturn:null,actualReturn:null,returnLocationId:null,proofId:null}
}
async function editDestinationCommon(section:DestinationCommonSection) {
  const snapshot=destinationCommon.value
  if(!snapshot||snapshot.caseVersion!==record.value?.version||!section.canEdit||commonDraft.value||destinationDraft.value) return
  const seq=++commonEditSequence, actor=auth.userId, id=snapshot.caseId
  const units=section.progress.units.map(unit=>({...unit}))
  if(section.scope.equipment&&!section.scope.explicitEquipmentAssociation)
    for(const number of section.scope.equipmentNumbers) if(!units.some(unit=>unit.number===number)) units.push(emptyDestinationUnit(number))
  commonDraft.value={caseId:id,caseVersion:snapshot.caseVersion,stageId:section.scope.stageId,stageVersion:section.stageVersion,
    key:section.scope.key,fields:{...section.progress.fields},units,
    baseFields:{...section.progress.fields},baseUnits:units.map(unit=>({...unit}))}
  commonOptions.value=null; commonSaveError.value='';commonConflictFields.value=[];commonConflictVersion.value=undefined;commonOptionsBusy.value=true
  try {
    const result=await operationsApi.destinationCommonOptions(id,section.scope.stageId,section.scope.key)
    if(seq===commonEditSequence&&caseId.value===id&&auth.userId===actor&&commonEditing(section)) commonOptions.value=result
  } catch { if(seq===commonEditSequence) commonSaveError.value='No se pudieron consultar todos los catálogos. Los demás datos se conservan.' }
  finally { if(seq===commonEditSequence) commonOptionsBusy.value=false }
}
function cancelDestinationCommon() { ++commonEditSequence; commonDraft.value=null; commonOptions.value=null;commonOptionsBusy.value=false;commonSaveError.value='';commonConflictFields.value=[];commonConflictVersion.value=undefined }
watch([caseId,()=>auth.userId],()=>{++commonLoadSequence;destinationCommon.value=null;destinationCommonLoading.value=false;destinationCommonError.value='';cancelDestinationCommon()})
watch(selectedTab,()=>{if(selectedTab.value==='DESTINO') void loadDestinationCommon()})
const commonPhaseTitles = ['','1. Arribo y descarga','2. Días libres y devolución de equipo','3. Aduanas y liberaciones','4. Transporte local y entrega','5. Incidencias, sobrecostos y seguimiento']
const crWarehouseFields = new Set(['WAREHOUSE','WAREHOUSE_TYPE','PLANNED_WAREHOUSE_ENTRY','ACTUAL_WAREHOUSE_ENTRY','WAREHOUSE_ENTRY_REFERENCE','RECEIVED_PACKAGES','RECEIPT_DIFFERENCES'])
const crDeconsolidationFields = new Set(['ESTIMATED_DECONSOLIDATION','ACTUAL_DECONSOLIDATION','DECONSOLIDATION_REFERENCE','DECONSOLIDATION_PROOF'])
const regionalCountries = new Set(['GT','SV','HN','NI','CO','CW','BZ'])
const isRegionalDestination = (section:DestinationCommonSection) => !!section.scope.regionalCrPartial || regionalCountries.has(section.scope.country)
const regionalWarehouseFields = new Set(['WAREHOUSE','PLANNED_WAREHOUSE_ENTRY','ACTUAL_WAREHOUSE_ENTRY','WAREHOUSE_ENTRY_REFERENCE','ESTIMATED_DECONSOLIDATION','ACTUAL_DECONSOLIDATION','DECONSOLIDATION_REFERENCE'])
const commonFields = (section:DestinationCommonSection,phase:number) => section.fields.filter(f=>{
  if(isRegionalDestination(section) && regionalWarehouseFields.has(f.code)) return phase===17
  if(section.scope.country==='PA') {
    if(f.phase!==phase) return false
    if(f.code.startsWith('PA_EXIT_REEXPORT_') && f.code!=='PA_EXIT_REEXPORT_APPLIES') {
      const values=commonEditing(section) ? commonDraft.value?.fields : section.progress.fields
      return values?.PA_EXIT_REEXPORT_APPLIES==='YES' || !!values?.[f.code]
    }
    const kind=['ZLC','TI','DMC','TRANSFER','PORT_MOVE'].find(k=>f.code.startsWith('PA_'+k+'_'))
    if(!kind || f.kind==='pa-applicability') return true
    const values=commonEditing(section) ? commonDraft.value?.fields : section.progress.fields
    return !!section.scope.panamaRequired?.includes(kind) || values?.['PA_'+kind+'_APPLIES']==='YES' || !!values?.[f.code]
  }
  if(section.scope.country!=='CR') return f.phase===phase
  if(crWarehouseFields.has(f.code)) return phase===6
  if(crDeconsolidationFields.has(f.code)) return phase===7
  return f.phase===phase
})
function regionalBorderDuration(section:DestinationCommonSection) {
  const fields=commonEditing(section) ? commonDraft.value?.fields : section.progress.fields
  const start=Date.parse(fields?.REG_BORDER_ENTRY||''), end=Date.parse(fields?.REG_BORDER_EXIT||'')
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start) return 'Pendiente'
  const minutes=Math.floor((end-start)/60000)
  return Math.floor(minutes/60)+' h '+minutes%60+' min'
}
function commonReceiptDifference(section:DestinationCommonSection) {
  const raw = (commonEditing(section) ? commonDraft.value?.fields : section.progress.fields)?.RECEIVED_PACKAGES
  const expected = section.scope.expectedPackages
  return expected == null || !raw?.trim() || !Number.isSafeInteger(Number(raw)) ? null : Number(raw) - expected
}
const commonPhases = (section:DestinationCommonSection) => orderDestinationFormPhases(isRegionalDestination(section) ? 'REGIONAL' : section.scope.country==='PA' ? 'PANAMA' : section.scope.country==='CR' ? 'COSTA_RICA' : 'DESTINO', (section.scope.country==='PA' ? (section.scope.kind==='LOCAL_EXPORT' ? [1,9,10,11,3,4,12,8,5,14] : [1,9,10,11,3,4,12,13,2,5,14]) : isRegionalDestination(section) ? (section.scope.kind==='LOCAL_EXPORT' ? [15,3,4,8,5] : [15,16,1,3,19,17,4,18,2,5]) : section.scope.kind==='LOCAL_EXPORT' ? [8] : section.scope.country==='CR' ? [1,6,7,3,4,2,5] : [1,2,3,4,5]).filter(n=>section.scope.country==='PA' ? (n===1 && section.scope.kind!=='LOCAL_EXPORT' || n===3 && section.scope.kind!=='LOCAL_EXPORT' || n===2 && section.scope.equipment || commonFields(section,n).length>0) : isRegionalDestination(section) && section.scope.kind==='LOCAL_EXPORT' ? commonFields(section,n).length>0 : n===1||n===3||n===5||n===2&&section.scope.equipment||commonFields(section,n).length>0))
const crPhaseTitles: Record<number,string> = {1:'Arribo y descarga',6:'Almacén y recepción',7:'Desconsolidación',3:'Aduanas y liberaciones',4:'Transporte local y entrega',2:'Días libres y devolución de equipo',5:'Incidencias y coordinación',8:'Gestión local de exportación y transferencia'}
const paPhaseTitles: Record<number,string> = {1:'Arribo, puerto y almacenes',9:'Zona Libre de Colón',10:'Tránsito interno (TI)',11:'DMC de entrada',3:'Aduanas y liberaciones',4:'Transporte local y retiro',12:'Traspasos',13:'Transferencia y conexión multimodal',2:'Días libres y devolución de equipo',5:'Incidencias y sobrecostos',14:'Liquidación operativa',8:'Gestión local de exportación y transferencia'}
const regionalPhaseTitles: Record<number,string> = {8:'Gestión local de exportación',19:'Pago de impuestos',15:'Cobertura y coordinación regional',16:'Control fronterizo',1:'Arribo y descarga',3:'Aduanas y liberaciones',17:'Almacenaje',4:'Transporte local y entrega',18:'Seguimiento y conexión con Tránsito',2:'Días libres y devolución de equipo',5:'Incidencias y cierre'}
const commonPhaseTitle = (section:DestinationCommonSection,phase:number) => isRegionalDestination(section) ? (commonPhases(section).indexOf(phase)+1)+'. '+regionalPhaseTitles[phase] : section.scope.country==='CR' ? (commonPhases(section).indexOf(phase)+1)+'. '+crPhaseTitles[phase] : section.scope.country==='PA' ? (commonPhases(section).indexOf(phase)+1)+'. '+paPhaseTitles[phase] : commonPhaseTitles[phase]
const destinationSteps = (section: DestinationCommonSection) =>
  destinationTimelineGroups(isRegionalDestination(section) ? 'REGIONAL' : section.scope.country === 'PA' ? 'PANAMA' : section.scope.country === 'CR' ? 'COSTA_RICA' : 'DESTINO', commonPhases(section))
    .map((group, index) => ({ ...group, id: String(index + 1).padStart(2, '0'), order: index * 100 + 10, stageId: section.scope.stageId }))
const destinationCardOrder = (section: DestinationCommonSection, phase: number) => {
  const group = destinationSteps(section).find(step => step.phases.includes(phase))
  return group ? group.order + 1 + group.phases.indexOf(phase) : 999
}

function commonFieldOptions(section:DestinationCommonSection,field:DestinationCommonField):DestinationOption[] {
  const blank={value:'',label:'Por confirmar'}
  let rows:DestinationOption[]=[]
  if(field.kind==='document' || field.kind==='document-list') rows=section.documents[field.code]||[]
  else if(field.kind==='address') rows=section.scope.addresses.map(value=>({value,label:value}))
  else if(field.kind==='pickup-address') rows=(section.scope.regionalPickupAddresses||[]).map(value=>({value,label:value}))
  else if(field.kind==='contact') rows=section.scope.contactIds.map(value=>({value,label:contacts.value.find(c=>c.id===value)?.name||'Contacto registrado · '+value}))
  else if(field.kind==='cost' || field.kind==='cost-list') rows=destinationCommon.value?.costs||[]
  else if(field.kind==='service-list') rows=section.scope.localServices||[]
  else if(field.kind==='pa-applicability') rows=[{value:'YES',label:'Aplica'},{value:'NO',label:'No aplica'}]
  else if(field.kind==='pa-ti-status') rows=[{value:'PENDING',label:'Pendiente'},{value:'REQUESTED',label:'Solicitado'},{value:'AUTHORIZED',label:'Autorizado'},{value:'EXECUTED',label:'Ejecutado'},{value:'REJECTED',label:'Rechazado'}]
  else if(field.kind==='pa-dmc-status') rows=[{value:'PENDING',label:'Pendiente'},{value:'REGISTERED',label:'Registrado (sin aprobación requerida)'},{value:'APPROVED',label:'Aprobado'},{value:'REJECTED',label:'Rechazado'}]
  else if(field.kind==='pa-settlement-status') rows=[{value:'PENDING',label:'Pendiente'},{value:'VALIDATED',label:'Validada operativamente'},{value:'ESCALATED',label:'Escalada a Jefatura / Finanzas'}]
  else if(field.kind==='warehouse-type') rows=[{value:'FISCAL',label:'Fiscal'},{value:'GENERAL',label:'General'}]
  else if(field.kind==='coordination-status') rows=[{value:'NONE',label:'Sin pendientes'},{value:'RECORDED',label:'Comunicación registrada'}]
  else if(field.kind==='customs-status') rows=[{value:'PENDING',label:'Pendiente'},{value:'SUBMITTED',label:'Presentada'},{value:'HOLD',label:'Retenida'},{value:'RELEASED',label:'Liberada'}]
  else if(field.kind==='incident-status') rows=[{value:'NONE',label:'Sin incidencias ni sobrecostos'},{value:'OPEN',label:'Pendiente de resolución'},{value:'RESOLVED',label:'Resuelta'},{value:'ESCALATED',label:'Escalada a Pricing / Finanzas'}]
  else rows=commonOptions.value?.options[field.kind]||[]
  return field.kind.endsWith('-list') ? rows : [blank,...rows]
}
function commonFieldValue(section:DestinationCommonSection,field:DestinationCommonField) {
  const value=section.progress.fields[field.code]
  if(!value && field.code==='ARRIVAL_NOTICE' && section.scope.noticeUnambiguous && section.documents.ARRIVAL_NOTICE?.length===1) return section.documents.ARRIVAL_NOTICE[0]!.label
  if(!value) return 'Pendiente'
  if(field.kind==='instant' && originInstantLocal(value)) return originInstantLocal(value).replace('T',' ')+' UTC'+originInstantOffset(value)
  return section.progress.labels?.[field.code] || commonFieldOptions(section,field).find(x=>x.value===value)?.label || value
}
function commonCatalogUnavailable(kind:string) { return ['location','warehouse','customs','carrier','agent','currency'].includes(kind) && (commonOptionsBusy.value || !commonOptions.value || commonOptions.value.unavailable.includes(kind)) }
function setCommonField(code:string,value:string|null) { if(commonDraft.value) commonDraft.value.fields[code]=value??'' }
function commonUnits(section:DestinationCommonSection) { return commonEditing(section) ? commonDraft.value?.units||[] : section.progress.units }
function addCommonUnit(section:DestinationCommonSection,number:string) {
  const draft=commonDraft.value
  if(draft&&commonEditing(section)&&section.scope.equipmentNumbers.includes(number)&&!draft.units.some(u=>u.number===number)) draft.units.push(emptyDestinationUnit(number))
}
function removeCommonUnit(number:string) { if(commonDraft.value) commonDraft.value.units=commonDraft.value.units.filter(u=>u.number!==number) }
const commonCountingOptions=[{value:'',label:'Por confirmar'},{value:'CALENDAR_INCLUSIVE',label:'Calendario · día inicial incluido'},{value:'CALENDAR_EXCLUSIVE',label:'Calendario · día inicial excluido'}]
function commonDayStatus(section:DestinationCommonSection,unit:DestinationCommonUnit) {
  if(!commonEditing(section)) return section.freeDays.find(row=>row.number===unit.number)?.details||destinationFreeDayStatus(section.scope.quotedDays,unit,section.today,(section.documents.FREE_DAYS_CONDITION||[]).map(x=>x.value))
  return destinationFreeDayStatus(section.scope.quotedDays,unit,section.today,(section.documents.FREE_DAYS_CONDITION||[]).map(x=>x.value))
}
const commonAlertLabel=(alert:string)=>({PENDING:'Pendiente de condición',RETURNED:'Devuelto a tiempo',RETURNED_LATE:'Devuelto fuera de plazo',EXPIRED:'Vencido',DUE_TODAY:'Vence hoy',DUE_SOON:'Próximo a vencer',OK:'Vigente'} as Record<string,string>)[alert]||alert
function rebaseDestinationCommon(acceptConflicts = false) {
  const draft = commonDraft.value, snapshot = destinationCommon.value, patch = commonDraftPatch.value
  const section = snapshot?.sections.find(row => row.scope.stageId === draft?.stageId && row.scope.key === draft?.key)
  if (!draft || !snapshot || !patch || !section?.canEdit || snapshot.caseId !== draft.caseId ||
      snapshot.caseId !== caseId.value || snapshot.caseVersion !== record.value?.version) return false
  const fields = section.progress.fields
  const units = section.progress.units.map(unit => ({ ...unit }))
  if (section.scope.equipment && !section.scope.explicitEquipmentAssociation)
    for (const number of section.scope.equipmentNumbers) if (!units.some(unit => unit.number === number)) units.push(emptyDestinationUnit(number))
  const conflicts = Object.entries(patch.fields).filter(([key, value]) =>
    (fields[key] ?? '') !== (draft.baseFields[key] ?? '') && (fields[key] ?? '') !== value)
    .map(([key]) => section.fields.find(field => field.code === key)?.label || 'Campo operativo')
  if (patch.units && JSON.stringify(units) !== JSON.stringify(draft.baseUnits) &&
      JSON.stringify(units) !== JSON.stringify(patch.units)) conflicts.push('Equipo y devolución')
  if (conflicts.length && (!acceptConflicts || commonConflictVersion.value !== snapshot.caseVersion)) {
    commonConflictFields.value = conflicts
    commonConflictVersion.value = snapshot.caseVersion
    return false
  }
  commonConflictFields.value = []
  commonConflictVersion.value = undefined
  draft.fields = { ...fields, ...patch.fields }
  draft.baseFields = { ...fields }
  draft.units = patch.units ?? units.map(unit => ({ ...unit }))
  draft.baseUnits = units
  draft.caseVersion = snapshot.caseVersion
  draft.stageVersion = section.stageVersion
  return true
}
async function saveDestinationCommon(validate=false) {
  const draft=commonDraft.value, actor=auth.userId
  if (!draft || commonSaveBusy.value || (!validate && !commonDraftPatch.value?.dirty)) return
  commonSaveBusy.value=true;commonSaveError.value=''
  const current = () => caseId.value === draft.caseId && auth.userId === actor && commonDraft.value === draft
  const reconcile = async () => {
    await load(true)
    return current() && rebaseDestinationCommon()
  }
  try {
    for (const retry of [false, true]) {
      if (!commonDraftCurrent.value && (retry || !await reconcile())) {
        if (current()) commonSaveError.value = 'El expediente cambió mientras editaba. Sus datos siguen en el formulario. Revise los cambios vigentes antes de guardar.'
        return
      }
      const patch = commonDraftPatch.value
      if (!patch) return
      if (!validate && !patch.dirty) { cancelDestinationCommon(); return }
      try {
        const saved = await operationsApi.saveDestinationCommon(draft.caseId, draft.stageId, draft.key, {
          expectedCaseVersion: draft.caseVersion, expectedStageVersion: draft.stageVersion,
          fields: validate ? draft.fields : patch.fields,
          units: validate ? draft.units : patch.units, validate, partial: !validate,
          savePartialOnValidationFailure: validate,
        })
        if (!current()) return
        if (record.value?.id === draft.caseId && record.value.version < saved.caseVersion)
          record.value = { ...record.value, version: saved.caseVersion }
        cancelDestinationCommon()
        await load(true, undefined, true)
        if (caseId.value !== draft.caseId || auth.userId !== actor) return
        const pending = (saved.pending || []).filter(check => check.code !== 'DES-12').map(check => check.title)
        message.value = validate && saved.validated === false
          ? 'Avance guardado. Validación pendiente: ' + (pending.join('; ') || 'revisa los requisitos del checklist.')
          : validate ? 'Gestiones de Destino validadas.' : 'Avance de Destino guardado.'
        if (validate && saved.validated === false) toast.warning(message.value)
        else toast.success(message.value)
        return
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.code !== 'OPERATIONS_CASE_VERSION_CONFLICT') throw cause
        if (!retry && await reconcile()) continue
        if (current()) commonSaveError.value = 'Los datos vigentes cambiaron. Sus cambios siguen disponibles en el formulario.'
        return
      }
    }
  } catch (cause) {
    if (current()) { commonSaveError.value = getApiErrorMessage(cause, 'No se pudo guardar el avance.'); toast.backendError(cause, 'No se pudo guardar el avance de Destino') }
  } finally { commonSaveBusy.value=false }
}
async function startDestinationCommon(section:DestinationCommonSection) {
  const snapshot=destinationCommon.value, actor=auth.userId
  if(!snapshot || snapshot.caseVersion!==record.value?.version || !section.canEdit || section.stageStatus!=='READY' || commonDraft.value || destinationDraft.value || commonSaveBusy.value) return
  commonSaveBusy.value=true; commonSaveError.value=''
  try {
    await operationsApi.startDestinationCommon(snapshot.caseId,section.scope.stageId,section.scope.key,{expectedCaseVersion:snapshot.caseVersion,expectedStageVersion:section.stageVersion})
    if(caseId.value!==snapshot.caseId || auth.userId!==actor) return
    await load(true)
    if (caseId.value === snapshot.caseId && auth.userId === actor) {
      message.value = 'Gestión de Destino iniciada y auditada.'
      toast.success(message.value)
    }
  } catch (cause) {
    if (caseId.value === snapshot.caseId && auth.userId === actor) {
      commonSaveError.value = normalizeToastError(cause, 'No se pudo iniciar la gestión de Destino').message
      toast.backendError(cause, 'No se pudo iniciar la gestión de Destino')
    }
  } finally { commonSaveBusy.value=false }
}
async function validateDestinationCommon(section:DestinationCommonSection) {
  if(!section.canEdit||commonDraft.value||destinationDraft.value||!destinationCommon.value) return
  await editDestinationCommon(section)
  if(commonEditing(section)) await saveDestinationCommon(true)
}
async function completeLegacyDestination(section:DestinationCommonSection) {
  const snapshot=destinationCommon.value,actor=auth.userId
  if(!snapshot||snapshot.caseVersion!==record.value?.version||!section.canEdit||section.scope.legId||!section.checks.every(c=>c.complete)||!stageCanAdvance(section.scope.stageId)||commonSaveBusy.value) return
  commonSaveBusy.value=true;commonSaveError.value=''
  try {
    await operationsApi.completeLegacyDestination(snapshot.caseId,section.scope.stageId,{expectedCaseVersion:snapshot.caseVersion,expectedStageVersion:section.stageVersion})
    if(caseId.value!==snapshot.caseId||auth.userId!==actor) return
    toast.success(toastText('actions.destinationCompleted'))
    await load(true)
    message.value='Destino completado. Resultados transferidos al flujo operativo.'
  } catch (cause) {
    if (caseId.value === snapshot.caseId && auth.userId === actor) {
      const title = toastText('actions.destinationCompleteFailed')
      commonSaveError.value = normalizeToastError(cause, title).message
      toast.backendError(cause, undefined, title)
    }
  }
  finally {commonSaveBusy.value=false}
}
function destinationCommonForLeg(legId:string) { return destinationCommonRows.value.find(row=>row.scope.legId===legId) }
function destinationCanAdvance(section:OperationsDestinationSection) {
  const common=destinationCommonForLeg(section.legId)
  if(!common||destinationCommon.value?.caseVersion!==record.value?.version||!common.checks.every(c=>c.complete)) return false
  return authorizedDestinations.value.some(x=>x.stageId===section.stageId&&x.legId!==section.legId&&!x.destinationCompleted) || stageCanAdvance(section.stageId)
}
function openDestinationForCommon(section:DestinationCommonSection) {
  const profile=authorizedDestinations.value.find(item=>item.legId===section.scope.legId)
  if(profile && profile.canComplete && !profile.destinationCompleted && destinationCanAdvance(profile)) openDestination(profile)
}
function destinationProfileShared(legId:string,code:string) {
  const common=destinationCommonForLeg(legId)
  return !!common && common.fields.some(field=>field.code===code)
}
function destinationProfileValues(section:OperationsDestinationSection) {
  const common=destinationCommonForLeg(section.legId)
  return Object.fromEntries(section.fields.map(code=>[code,destinationProfileShared(section.legId,code)?common?.progress.fields[code]??'':section.draftFields?.[code]??'']))
}
const destinationDraft = ref<{ caseId: string; legId: string; caseVersion: number; legVersion: number; profileId: string; profileVersion: number; fields: Record<string,string>; baseFields: Record<string,string> } | null>(null)
const destinationDraftBusy = ref(false)
const destinationDraftError = ref('')
function editDestinationDraft(section: OperationsDestinationSection) {
  const current = itineraryCurrent.value
  if (!canResolveDestinationProfiles.value || !current?.workflowEnabled || !section.canComplete || !section.profileId || !section.profileVersion || !section.legVersion || destinationDraftBusy.value || commonDraft.value) return
  destinationDraft.value = {caseId: current.caseId, legId:section.legId, caseVersion:current.caseVersion, legVersion:section.legVersion,
    profileId:section.profileId, profileVersion:section.profileVersion, fields:destinationProfileValues(section),baseFields:destinationProfileValues(section)}
  destinationDraftError.value = ''
}
const destinationDraftCurrent = computed(() => {
  const draft = destinationDraft.value, current = itineraryCurrent.value
  return canResolveDestinationProfiles.value && !!draft && !!current?.workflowEnabled && current.caseId === draft.caseId && current.caseVersion === draft.caseVersion &&
    current.destinations.some(section => section.legId === draft.legId && section.canComplete &&
      section.legVersion === draft.legVersion && section.profileId === draft.profileId && section.profileVersion === draft.profileVersion)
})
const destinationProfilePatch = computed(() => {
  const draft=destinationDraft.value
  return draft ? Object.fromEntries(Object.entries(draft.fields).filter(([key,value])=>value!==draft.baseFields[key])) : {}
})
async function saveDestinationDraft() {
  const draft = destinationDraft.value, actor = auth.userId
  if (!draft || !destinationDraftCurrent.value || destinationDraftBusy.value || !Object.keys(destinationProfilePatch.value).length || Object.values(destinationProfilePatch.value).some(value=>value.length>2000)) return
  destinationDraftBusy.value = true
  destinationDraftError.value = ''
  try {
    await operationsApi.saveDestinationDraft(draft.caseId,draft.legId,{expectedCaseVersion:draft.caseVersion,expectedLegVersion:draft.legVersion,
      profileId:draft.profileId,profileVersion:draft.profileVersion,fields:destinationProfilePatch.value,partial:true})
    if (caseId.value!==draft.caseId || auth.userId!==actor) return
    destinationDraft.value = null
    await load(true)
    if (caseId.value===draft.caseId && auth.userId===actor) {
      message.value = 'Avance de destino guardado sin cerrar la etapa.'
      toast.success(message.value)
    }
  } catch {
    if (caseId.value===draft.caseId && auth.userId===actor) {
      destinationDraftError.value = 'No se pudo guardar el avance. Revisa la versión y el perfil autorizado.'
      toast.error(destinationDraftError.value)
    }
  } finally { destinationDraftBusy.value = false }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => { destinationDraft.value = null; destinationDraftError.value = '' })
type WorkflowAction = { kind: 'DEPARTURE' | 'ARRIVAL'; caseVersion: number; legId: string; legVersion: number; actualAt: string; evidence: string }
  | { kind: 'DESTINATION'; caseVersion: number; legId: string; legVersion: number; profileId: string; profileVersion: number; fields: Record<string, string>; fieldCodes: string[]; evidence: string }
  | { kind: 'DOCUMENTATION'; caseVersion: number; stageVersion: number; evidence: string }
const workflowAction = ref<WorkflowAction | null>(null)
const workflowBusy = ref(false)
const workflowError = ref('')
const workflowActualScope = computed(() => auth.hasScope(OPERATIONS_SCOPES.granular.itineraryConfirmActuals) || auth.hasRole('SuperAdmin'))
const workflowErrorLabels: Record<string, string> = {
  OPERATIONS_CONSOLIDATION_TRANSPORT_AUTHORITATIVE: 'La fecha pertenece al calendario compartido. Modifícala desde Itinerarios.',
  OPERATIONS_DESTINATION_COVERAGE_UNVERIFIED: 'El destino o los servicios de conexión todavía no están verificados.',
  OPERATIONS_OPENING_NOT_VALIDATED: 'La apertura del expediente todavía no está validada.',
  OPERATIONS_HUB_REPLAN_BLOCKED: 'La ruta tiene movimientos, evidencias o vinculaciones protegidas. No se puede reescribir la planificación existente.',

  OPERATIONS_ORIGIN_NOT_COMPLETED: 'Coordinación Origen todavía no ha finalizado. Finaliza su transferencia antes de confirmar la salida del tramo.',
  OPERATIONS_PREVIOUS_ARRIVAL_REQUIRED: 'Confirma primero la llegada del tramo anterior.',
  OPERATIONS_PREVIOUS_DESTINATION_REQUIRED: 'Completa la gestión de destino del tramo anterior antes de confirmar esta salida.',
  OPERATIONS_ACTUAL_BEFORE_PREVIOUS_ARRIVAL: 'La salida no puede ser anterior al arribo del tramo anterior.',
  OPERATIONS_ACTUAL_IN_FUTURE: 'La fecha real no puede estar en el futuro.',
  OPERATIONS_ARRIVAL_BEFORE_DEPARTURE: 'El arribo no puede ser anterior a la salida real.',
  OPERATIONS_DEPARTURE_BLOCKED: 'El estado actual del tramo no permite confirmar la salida. Verifica Origen y el itinerario.',
  OPERATIONS_ARRIVAL_BLOCKED: 'El estado del tramo no permite confirmar el arribo. Verifica la salida real.',
  OPERATIONS_ACTUAL_ALREADY_RECORDED: 'La fecha real ya está registrada. Actualiza el expediente para consultar el dato guardado.',
  OPERATIONS_TRANSIT_NOT_ASSIGNED: 'Tránsito todavía no está asignado o no está en una etapa activa.',
  OPERATIONS_ACTUAL_NOT_AUTHORIZED: 'La etapa no está activa o tu usuario no tiene autorización para confirmar fechas reales.',
  OPERATIONS_SCOPE_REQUIRED: 'Tu usuario no tiene el permiso de confirmación requerido.',
  OPERATIONS_ACTUAL_INPUT_INVALID: 'Verifica la fecha, hora y evidencia de la confirmación.',
  OPERATIONS_CASE_VERSION_CONFLICT: 'El expediente cambió. Cierra esta acción y actualiza los datos antes de confirmar nuevamente.',
  OPERATIONS_WORKFLOW_DISABLED: 'El flujo de itinerarios está deshabilitado.',
  OPERATIONS_DESTINATION_UNVERIFIED: 'El destino del tramo todavía no está verificado.',
  OPERATIONS_STAGE_COSTS_PENDING: routingTransferReason('OPERATIONS_STAGE_COSTS_PENDING'),
  OPERATIONS_COST_ASSIGNMENT_REQUIRED: routingTransferReason('OPERATIONS_COST_ASSIGNMENT_REQUIRED'),
  OPERATIONS_COMMERCIAL_REVIEW_REQUIRED: routingTransferReason('OPERATIONS_COMMERCIAL_REVIEW_REQUIRED'),
  OPERATIONS_TRANSIT_QUOTE_NOT_VALIDATED: routingTransferReason('OPERATIONS_COMMERCIAL_REVIEW_REQUIRED'),
  OPERATIONS_STAGE_CHECKLIST_INCOMPLETE: 'Hay requisitos pendientes en el checklist. Revísalos antes de transferir.',
  OPERATIONS_TRANSIT_ORIGIN_REVIEW_REQUIRED: 'Confirma la revisión vigente de los datos de Origen antes de transferir.',
  OPERATIONS_POL_CORRECTION_COUNTRY_MISMATCH: 'Selecciona un POL del mismo país que el puerto confirmado.',
  OPERATIONS_POL_CORRECTION_ROUTE_CONFLICT: 'El POL no coincide con el tramo inicial. Revisa sus ubicaciones en el itinerario.',
  OPERATIONS_HUB_CONSOLIDATION_REVIEW_REQUIRED: 'El calendario del consolidado tiene otro puerto de salida. Revisa el calendario vinculado antes de rectificar.',
  OPERATIONS_PANAMA_HANDOFF_BLOCKED: 'El arribo ya está registrado, pero la transferencia a Panamá no pudo completarse. Verifica la etapa, el servicio contratado y la ruta aprobada.',
}
function workflowFailure(cause: unknown) {
  if (!(cause instanceof ApiError)) return 'No se pudo confirmar. Verifica la conexión y vuelve a consultar el expediente.'
  const code = cause.code && /^[A-Z][A-Z0-9_]{2,100}$/.test(cause.code) ? cause.code : ''
  const fallback = cause.status === 403 ? 'No tienes autorización para esta acción de planificación o ejecución.' :
    cause.status === 400 ? 'El servidor rechazó los datos de la operación.' :
    cause.status === 409 ? 'El estado o la versión del expediente impiden confirmar.' :
    cause.status && cause.status >= 500 ? 'El servicio no pudo guardar la confirmación.' : 'No se pudo confirmar el movimiento.'
  return (workflowErrorLabels[code] || fallback) + (cause.status ? ' (HTTP ' + cause.status + (code ? ' · ' + code : '') + ')' : code ? ' (' + code + ')' : '')
}
function transitArrivalLabel(transport?: string) {
  return transport === 'AIR' ? 'Confirmar aterrizaje' : transport === 'MARITIME' ? 'Confirmar arribo' : 'Confirmar llegada'
}
const workflowActionTitle = computed(() => {
  const action = workflowAction.value
  if (action?.kind === 'DEPARTURE') return 'Confirmar salida real'
  if (action?.kind === 'ARRIVAL') return transitArrivalLabel(itineraryCurrent.value?.transit.find(leg => leg.id === action.legId)?.transportCode)
  return action?.kind === 'DESTINATION' ? (authorizedDestinations.value.some(section => section.legId === action.legId && isPanamaEntry(section)) ? 'Validar gestión local de Panamá' : 'Completar operación de destino') : 'Completar documentación'
})
function openActual(leg: OperationsItineraryLeg) {
  const current = itineraryCurrent.value
  if (!current?.workflowEnabled || !workflowActualScope.value || !leg.canConfirmActuals || (leg.actualDepartureAtUtc && leg.checklistHandoffRequired && !stageCanAdvance(leg.transitStageId))) return
  workflowAction.value = { kind: leg.actualDepartureAtUtc ? 'ARRIVAL' : 'DEPARTURE', caseVersion: current.caseVersion,
    legId: leg.id, legVersion: leg.version, actualAt: originInstantWithLocal('', localTransitDate(new Date().toISOString())), evidence: '' }
  workflowError.value = ''
}
function openDestination(section: OperationsDestinationSection) {
  const current = itineraryCurrent.value
  if (!current?.workflowEnabled || !section.canComplete || !section.profileId || !section.profileVersion || !section.legVersion || !destinationCanAdvance(section)) return
  workflowAction.value = { kind: 'DESTINATION', caseVersion: current.caseVersion, legId: section.legId, legVersion: section.legVersion,
    profileId: section.profileId, profileVersion: section.profileVersion, fields: destinationProfileValues(section),
    fieldCodes: [...section.fields], evidence: '' }
  workflowError.value = ''
}
function openDocumentation() {
  const current = itineraryCurrent.value
  if (!current?.canCompleteDocumentation || !current.documentationStageVersion || !departmentCanAdvance('DOCUMENTACION')) return
  workflowAction.value = { kind: 'DOCUMENTATION', caseVersion: current.caseVersion, stageVersion: current.documentationStageVersion, evidence: '' }
  workflowError.value = ''
}
const workflowCanSubmit = computed(() => {
  const action = workflowAction.value, current = itineraryCurrent.value
  if (!action || !current?.workflowEnabled || action.caseVersion !== current.caseVersion || action.evidence.trim().length < 10 || action.evidence.length > 2000) return false
  if (action.kind === 'DOCUMENTATION') return !!current.canCompleteDocumentation && departmentCanAdvance('DOCUMENTACION') && current.documentationStageVersion === action.stageVersion
  if (action.kind === 'DESTINATION') return canResolveDestinationProfiles.value && current.destinations.some(x => x.legId === action.legId && x.canComplete && x.legVersion === action.legVersion && x.profileId === action.profileId && x.profileVersion === action.profileVersion && destinationCanAdvance(x))
    && action.fieldCodes.length > 0 && action.fieldCodes.every(code => !!action.fields[code]?.trim() && action.fields[code]!.trim().length <= 2000)
  return workflowActualScope.value && current.transit.some(x => x.id === action.legId && x.canConfirmActuals && (action.kind !== 'ARRIVAL' || !x.checklistHandoffRequired || stageCanAdvance(x.transitStageId)) && x.version === action.legVersion) &&
    /(?:Z|[+-]\d{2}:\d{2})$/.test(action.actualAt) && Number.isFinite(Date.parse(action.actualAt)) && Date.parse(action.actualAt) <= Date.now()
})
async function submitWorkflowAction() {
  const action = workflowAction.value, id = record.value?.id, actor = auth.userId
  if (!action || !id || !workflowCanSubmit.value || workflowBusy.value) return
  workflowBusy.value = true; workflowError.value = ''
  try {
    const base = { expectedCaseVersion: action.caseVersion, evidence: action.evidence.trim() }
    if (action.kind === 'DOCUMENTATION') await operationsApi.completeDocumentation(id, { ...base, expectedStageVersion: action.stageVersion })
    else if (action.kind === 'DESTINATION') await operationsApi.completeDestination(id, action.legId, { ...base, expectedLegVersion: action.legVersion,
      profileId: action.profileId, profileVersion: action.profileVersion, fields: action.fields })
    else await operationsApi.confirmLegActual(id, action.legId, { ...base, expectedLegVersion: action.legVersion, kind: action.kind, actualAt: action.actualAt })
    if (caseId.value !== id || auth.userId !== actor) return
    workflowAction.value = null
    await load(true)
    if (caseId.value === id && auth.userId === actor) {
      message.value = 'Etapa actualizada y auditada.'
      toast.success(action.kind === 'ARRIVAL' ? 'Recepción confirmada.' : message.value)
      if (action.kind === 'ARRIVAL' && selectedTab.value === 'TRANSITO' && itineraryCurrent.value?.panamaHandoff && hasAuthorizedDestination.value)
        selectCaseTab('DESTINO')
    }
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) { workflowError.value = workflowFailure(cause); toast.error(workflowError.value) }
  } finally { if (caseId.value === id && auth.userId === actor) workflowBusy.value = false }
}
async function prepareWorkflow() {
  const current = itineraryCurrent.value, id = record.value?.id, actor = auth.userId
  if (!id || !current?.canPrepare || workflowBusy.value) return
  workflowBusy.value = true; workflowError.value = ''
  try {
    await operationsApi.prepareWorkflow(id, { expectedCaseVersion: current.caseVersion, transfers: [] })
    if (caseId.value !== id || auth.userId !== actor) return
    await load(true)
    if (caseId.value === id && auth.userId === actor) {
      message.value = 'Etapas de documentación y destino final preparadas.'
      toast.success(message.value)
    }
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) {
      workflowError.value = workflowFailure(cause)
      toast.backendError(cause, 'No se pudieron preparar las etapas de Documentación y Destino')
    }
  }
  finally { if (caseId.value === id && auth.userId === actor) workflowBusy.value = false }
}
const directItineraryInput = computed(() => {
  const current = itineraryCurrent.value, detail = record.value
  if (!canResolveRouteLocations.value || !current?.canPrepare || !detail || current.transit.length || current.destinations.length || !detail.destinationCountryCode) return null
  const from = String(openingData.value.polCatalogId ?? '')
  const to = String(openingData.value.podCatalogId ?? '')
  const entry = String(openingData.value.poeCatalogId ?? '')
  const transport = originRouteBase.value.transportType
  const department = detail.destinationCountryCode === 'CR' ? 'COSTA_RICA' : detail.destinationCountryCode === 'PA' ? 'PANAMA' : 'DESTINO_' + detail.destinationCountryCode
  const transit = detail.stages.find(x => x.departmentCode === 'TRANSITO' && ['PENDING','READY','IN_PROGRESS'].includes(x.status))
  const destination = detail.stages.find(x => x.departmentCode === department && x.status === 'WAITING_ARRIVAL')
  if (!from || !to || from === to || (entry && entry !== to) || !['AIR','ROAD','MARITIME'].includes(transport) || !transit || !destination) return null
  return { expectedCaseVersion: current.caseVersion, legs: [{ fromLocationId: from, toLocationId: to,
    transportCode: transport, transitStageId: transit.id, destinationKind: 'FINAL' as const, destinationStageId: destination.id, destinationServiceLineId: null }] }
})
type ConnectionLocation = { id: string; label: string; countryCode: string; terminalType: string; canonicalId?: string | null }
const connectionDraft = ref<{ caseId: string; caseVersion: number; requestId: string; from: ConnectionLocation; entry: ConnectionLocation; to: ConnectionLocation; firstMode: string; secondMode: string; entryService: string } | null>(null)
const standardHubRoute = computed(()=>{
  const current=itineraryCurrent.value, detail=record.value
  const countries=current?.expectedHubRoute
  if(!canResolveRouteLocations.value||!current?.canPrepare||!detail||!countries?.length||((current.transit.length||current.routeOverview?.length)&&!current.canRevisePlan))return null
  const transit=detail.stages.find(s=>s.departmentCode==='TRANSITO'&&['PENDING','READY','IN_PROGRESS'].includes(s.status))
  const from=String(openingData.value.polCatalogId||''),entry=String(openingData.value.poeCatalogId||''),to=String(openingData.value.podCatalogId||entry)
  const shipment=String(openingData.value.shipmentType||detail.modalityCode).toUpperCase()
  return transit&&from&&to&&['FCL','LCL','LTL'].includes(shipment)?{caseId:detail.id,version:current.caseVersion,countries,shipment,transitId:transit.id,from,entry,to,reviseExisting:!!current.canRevisePlan}:null
})
const standardHubDraft=ref<{caseId:string;version:number;requestId:string;countries:string[];shipment:string;transitId:string;stops:Array<ConnectionLocation|null>;services:string[];reviseExisting:boolean;fixedEntryId:string }|null>(null)
const standardHubCatalog=ref<CatalogItemSelectDto[]>([])
const hubServiceOptions=computed(()=>(itineraryCurrent.value?.planningServices ?? []).map(s=>({value:s.id,label:s.serviceName+' · '+s.serviceCode})))
const standardHubCanSave=computed(()=>{
  const d=standardHubDraft.value,current=standardHubRoute.value
  return !!d&&!!current&&d.caseId===current.caseId&&d.version===current.version&&d.stops.every(Boolean)&&
    d.services.every(id=>hubServiceOptions.value.some(o=>o.value===id))&&new Set(d.services).size===d.services.length
})
function hubLocationOptions(country:string) {
  return standardHubCatalog.value.filter(x=>{
    if(!x.isActive||!x.value?.trim())return false
    try{return String(JSON.parse(x.metadataJson||'{}').countryCode||'').toUpperCase()===country}catch{return false}
  }).map(x=>({value:x.id,label:x.value}))
}
async function openStandardHubPlan(){
  const route=standardHubRoute.value,actor=auth.userId
  if(!route||workflowBusy.value)return
  workflowBusy.value=true;workflowError.value='';standardHubCatalog.value=[]
  try{
    const anchors=[{id:route.from,role:'pol',label:openingField('pol',openingData.value),countryCode:record.value?.originCountryCode},
      ...(route.entry?[{id:route.entry,role:'poe',label:openingField('poe',openingData.value),countryCode:undefined}]:[]),
      {id:route.to,role:'pod',label:openingField('pod',openingData.value)||openingField('poe',openingData.value),countryCode:record.value?.destinationCountryCode}]
      .filter((x,i,all)=>all.findIndex(y=>y.id===x.id)===i)
    const locations=await operationsApi.resolveItineraryLocations(anchors.map(x=>x.id),anchors)
    if(caseId.value!==route.caseId||auth.userId!==actor||standardHubRoute.value?.version!==route.version)return
    const from=locations.find(x=>x.id===route.from),to=locations.find(x=>x.id===route.to),entry=locations.find(x=>x.id===route.entry)
    if(!from||!to||from.countryCode!==route.countries[0]||to.countryCode!==route.countries.at(-1))throw new Error('Ruta no verificada')
    const stops=route.countries.map((country,i)=>i===0?from:i===route.countries.length-1?to:entry?.countryCode===country?entry:null)
    const existing = route.reviseExisting ? itineraryCurrent.value?.routeOverview ?? [] : []
    if(route.reviseExisting && existing.length !== route.countries.length - 1) throw new Error('Topología existente no verificable')
    if(route.reviseExisting) {
      const ids = existing.slice(0,-1).map(leg => leg.toLocationId).filter((id):id is string=>!!id)
      const verified = ids.length ? await operationsApi.resolveItineraryLocations(ids) : []
      if(caseId.value!==route.caseId||auth.userId!==actor||standardHubRoute.value?.version!==route.version)return
      for(let i=1;i<stops.length-1;i++) {
        const row=verified.find(x=>x.id===existing[i-1]?.toLocationId&&x.countryCode===route.countries[i])
        if(!row)throw new Error('Terminal HUB existente no verificable')
        stops[i]=entry && (entry.id===row.id || entry.canonicalId===row.id) ? entry : row
      }
    }
    if(stops.some(x=>!x)||route.reviseExisting){
      const rows=await Promise.all(['poe','pod'].map(catalogGroupSlug=>CatalogItemsService.select({catalogGroupSlug})))
      if(caseId.value!==route.caseId||auth.userId!==actor||standardHubRoute.value?.version!==route.version)return
      standardHubCatalog.value=[...new Map(rows.flat().map(x=>[x.id,x])).values()]
    }
    standardHubDraft.value={caseId:route.caseId,version:route.version,requestId:crypto.randomUUID(),countries:route.countries,shipment:route.shipment,
      transitId:route.transitId,stops,services:route.countries.slice(1,-1).map((_,i)=>existing[i]?.destinationServiceLineId || ''),reviseExisting:route.reviseExisting,fixedEntryId:entry?.id || ''}
  }catch(cause){if(caseId.value===route.caseId&&auth.userId===actor)workflowError.value=workflowFailure(cause)}
  finally{if(caseId.value===route.caseId&&auth.userId===actor)workflowBusy.value=false}
}
async function chooseStandardHubStop(index:number,id:string){
  const d=standardHubDraft.value,actor=auth.userId
  if(!d||index<1||index>=d.countries.length-1||workflowBusy.value)return
  workflowBusy.value=true;workflowError.value=''
  try{
    const rows=await operationsApi.resolveItineraryLocations([id])
    const row=rows.find(x=>x.id===id&&x.countryCode===d.countries[index])
    if(!row)throw new Error('Ubicación no verificada')
    if(caseId.value===d.caseId&&auth.userId===actor&&standardHubDraft.value?.requestId===d.requestId)d.stops[index]=row
  }catch(cause){if(caseId.value===d.caseId&&auth.userId===actor)workflowError.value=workflowFailure(cause)}
  finally{if(caseId.value===d.caseId&&auth.userId===actor)workflowBusy.value=false}
}
async function saveStandardHubPlan(){
  const d=standardHubDraft.value,actor=auth.userId
  if(!d||!standardHubCanSave.value||workflowBusy.value)return
  workflowBusy.value=true;workflowError.value=''
  try{
    const transfers=d.services.map((serviceLineId,i)=>{
      const countryCode=d.countries[i+1]
      if(!countryCode||!serviceLineId)throw new Error('Servicio HUB no verificado')
      return {countryCode,serviceLineId}
    })
    const prepared=await operationsApi.prepareWorkflow(d.caseId,{expectedCaseVersion:d.version,transfers})
    if(caseId.value!==d.caseId||auth.userId!==actor)return
    if(prepared.caseVersion>d.version+1)throw new Error('Expediente actualizado')
    const legs=buildStandardHubLegs(d.countries,d.stops.filter((x):x is ConnectionLocation=>!!x),d.services,prepared.stages,d.transitId,d.shipment)
    if(!legs)throw new Error('Etapas, servicios o terminales no verificados')
    await operationsApi.createItineraryDraft(d.caseId,{requestId:d.requestId,expectedCaseVersion:prepared.caseVersion,reviseExisting:d.reviseExisting,legs})
    if(caseId.value===d.caseId&&auth.userId===actor){toast.success(toastText('actions.itinerarySaved'));standardHubDraft.value=null;await load(true);message.value=d.reviseExisting?'Itinerario HUB actualizado sin alterar fechas reales.':'Itinerario HUB generado sin alterar fechas reales.'}
  }catch(cause){if(caseId.value===d.caseId&&auth.userId===actor){await load(true);workflowError.value=workflowFailure(cause);toast.backendError(cause, workflowError.value, toastText('actions.itinerarySaveFailed'))}}
  finally{if(caseId.value===d.caseId&&auth.userId===actor)workflowBusy.value=false}
}
watch([caseId,()=>auth.userId],()=>{standardHubDraft.value=null;standardHubCatalog.value=[]})
const connectionRoute = computed(() => {
  const current = itineraryCurrent.value, detail = record.value
  if (!canResolveRouteLocations.value || !current?.canPrepare || !detail || current.transit.length || !detail.destinationCountryCode) return null
  const from = String(openingData.value.polCatalogId ?? ''), entry = String(openingData.value.poeCatalogId ?? ''), to = String(openingData.value.podCatalogId ?? '')
  const transit = detail.stages.find(x => x.departmentCode === 'TRANSITO' && ['PENDING','READY','IN_PROGRESS'].includes(x.status))
  if (!from || !entry || !to || new Set([from,entry,to]).size !== 3 || !transit) return null
  return { from, entry, to, transitId: transit.id, caseId: detail.id, caseVersion: current.caseVersion }
})
const connectionModes = (from: ConnectionLocation, to: ConnectionLocation) =>
  [{value:'MARITIME',label:'Marítimo'}, {value:'ROAD',label:'Terrestre'}, {value:'AIR',label:'Aéreo'}].filter(x =>
    x.value === 'ROAD' ? ['CY','SD','APT'].includes(from.terminalType) && ['CY','SD','APT'].includes(to.terminalType) :
    x.value === 'MARITIME' ? from.terminalType === 'CY' && to.terminalType === 'CY' : from.terminalType === 'APT' && to.terminalType === 'APT')
const connectionEntryOptions = computed(() => {
  const draft = connectionDraft.value
  const services = draft && draft.entry.countryCode !== draft.to.countryCode && draft.entry.countryCode !== draft.from.countryCode
    ? itineraryCurrent.value?.planningServices ?? [] : []
  return [{value:'NONE',label:'Solo conexión, sin operación local'}, ...services.map(s => ({value:s.id,label:s.serviceName + ' · ' + s.serviceCode}))]
})
const connectionCanSave = computed(() => {
  const d = connectionDraft.value, route = connectionRoute.value
  return !!d && !!route && d.caseId === route.caseId && d.caseVersion === route.caseVersion &&
    connectionModes(d.from,d.entry).some(x => x.value === d.firstMode) && connectionModes(d.entry,d.to).some(x => x.value === d.secondMode) &&
    connectionEntryOptions.value.some(x => x.value === d.entryService)
})
async function openConnectionPlan() {
  const route = connectionRoute.value, actor = auth.userId
  if (!route || workflowBusy.value) return
  workflowBusy.value = true; workflowError.value = ''
  try {
    const locations = await operationsApi.resolveItineraryLocations([route.from,route.entry,route.to], [
      {id:route.from,role:'pol',label:openingField('pol',openingData.value),countryCode:record.value?.originCountryCode},
      {id:route.entry,role:'poe',label:openingField('poe',openingData.value)},
      {id:route.to,role:'pod',label:openingField('pod',openingData.value),countryCode:record.value?.destinationCountryCode}
    ])
    if (caseId.value !== route.caseId || auth.userId !== actor || connectionRoute.value?.caseVersion !== route.caseVersion) return
    const from = locations.find(x => x.id === route.from), entry = locations.find(x => x.id === route.entry), to = locations.find(x => x.id === route.to)
    if (!from || !entry || !to) throw new Error('Ubicaciones no verificadas')
    const preferred = originRouteBase.value.transportType
    connectionDraft.value = {caseId:route.caseId,caseVersion:route.caseVersion,requestId:crypto.randomUUID(),from,entry,to,
      firstMode:connectionModes(from,entry).some(x => x.value === preferred) ? preferred : '',secondMode:'',entryService:''}
  } catch (cause) {
    if (caseId.value === route.caseId && auth.userId === actor) {
      const data = cause instanceof ApiError ? cause.data as { unresolvedIds?: string[] } | undefined : undefined
      const labels = [{id:route.from,role:'POL'},{id:route.entry,role:'POE'},{id:route.to,role:'POD'}].filter(x => data?.unresolvedIds?.includes(x.id)).map(x => x.role + ': ' + openingField(x.role.toLowerCase(),openingData.value))
      const status = cause instanceof ApiError && cause.status ? ' (HTTP ' + cause.status + (cause.code ? ' · ' + cause.code : '') + ')' : ''
      workflowError.value = labels.length ? 'Ubicación de catálogo sin coincidencia única: ' + labels.join('; ') + '. Revisa el catálogo de rutas.' + status
        : 'No se pudieron verificar las ubicaciones de la ruta. Verifica los permisos o el catálogo de POL, POE y POD.' + status
    }
  }
  finally { if (caseId.value === route.caseId && auth.userId === actor) workflowBusy.value = false }
}
async function saveConnectionPlan() {
  const route = connectionRoute.value, d = connectionDraft.value, actor = auth.userId
  if (!route || !d || !connectionCanSave.value || workflowBusy.value) return
  workflowBusy.value = true; workflowError.value = ''
  const current = () => caseId.value === route.caseId && auth.userId === actor
  try {
    const local = d.entryService !== 'NONE'
    const prepared = await operationsApi.prepareWorkflow(route.caseId, {expectedCaseVersion:d.caseVersion,
      transfers: local ? [{countryCode:d.entry.countryCode,serviceLineId:d.entryService}] : []})
    if (!current()) return
    const department = (country: string) => country === 'CR' ? 'COSTA_RICA' : country === 'PA' ? 'PANAMA' : 'DESTINO_' + country
    const final = prepared.stages.find(s => s.departmentCode === department(d.to.countryCode) && s.status === 'WAITING_ARRIVAL')
    const entry = local ? prepared.stages.find(s => s.departmentCode === department(d.entry.countryCode) && s.status === 'WAITING_ARRIVAL') : null
    if (!final || (local && !entry)) throw new Error('Etapas de destino no verificadas')
    await operationsApi.createItineraryDraft(route.caseId,{requestId:d.requestId,expectedCaseVersion:prepared.caseVersion,legs:[
      {fromLocationId:d.from.id,toLocationId:d.entry.id,transportCode:d.firstMode,transitStageId:route.transitId,destinationKind:local?'ENTRY_TRANSFER':'NONE',destinationStageId:entry?.id ?? null,destinationServiceLineId:local?d.entryService:null},
      {fromLocationId:d.entry.id,toLocationId:d.to.id,transportCode:d.secondMode,transitStageId:route.transitId,destinationKind:'FINAL',destinationStageId:final.id,destinationServiceLineId:null}
    ]})
    if (!current()) return
    connectionDraft.value = null
    await load(true)
    if (current()) {
      message.value = 'Itinerario por tramos registrado. Confirma los movimientos reales de cada tramo.'
      toast.success(toastText('actions.itinerarySaved'))
    }
  } catch (cause) {
    if (current()) { toast.backendError(cause, undefined, toastText('actions.itinerarySaveFailed')); connectionDraft.value = null; await load(true); if (current()) workflowError.value = 'No se pudo registrar el itinerario. Verifica los permisos, servicios y terminales; las etapas preparadas se conservan para reintentar.' }
  } finally { if (current()) workflowBusy.value = false }
}
async function prepareDirectItinerary() {
  const input = directItineraryInput.value, id = record.value?.id, actor = auth.userId
  if (!input || !id || workflowBusy.value) return
  workflowBusy.value = true; workflowError.value = ''
  try {
    await operationsApi.createItineraryDraft(id, { ...input, requestId: crypto.randomUUID() })
    if (caseId.value !== id || auth.userId !== actor) return
    await load(true)
    if (caseId.value === id && auth.userId === actor) {
      message.value = 'Itinerario directo registrado como borrador.'
      toast.success(toastText('actions.itinerarySaved'))
    }
  } catch (cause) { if (caseId.value === id && auth.userId === actor) { toast.backendError(cause, undefined, toastText('actions.itinerarySaveFailed')); workflowError.value = 'No se pudo registrar el itinerario. Verifica los identificadores de ruta y los tipos de terminal.' } }
  finally { if (caseId.value === id && auth.userId === actor) workflowBusy.value = false }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => { connectionDraft.value = null; workflowAction.value = null; workflowBusy.value = false; workflowError.value = '' })
watch(canResolveDestinationProfiles, allowed => {
  // The itinerary itself remains readable under Operations case/department policies.
  // Reconcile the server projection rather than hiding transit or documentation.
  itinerary.value = null
  if (!allowed) {
    destinationDraft.value = null
    if (workflowAction.value?.kind === 'DESTINATION') workflowAction.value = null
  }
  if (record.value) void load(true)
}, { flush: 'sync' })
const destinationNavigation = ref<OperationsCaseTabsV2 | null>(null)
const destinationNavigationError = ref(false)
const destinationStageSections = computed(() => (destinationNavigation.value?.caseId === caseId.value
  ? destinationNavigation.value.destinationStages ?? [] : []).filter(stage =>
  (!selectedRoutingId.value || stage.stageId === selectedRoutingId.value) &&
  !authorizedDestinations.value.some(section => section.stageId === stage.stageId)))
const destinationCountryName = (code: string) => new Intl.DisplayNames(['es'], { type: 'region', fallback: 'none' }).of(code) || code
const legDraft = ref<LegEstimateDraft | null>(null)
const legSaving = ref(false)
const legStale = ref(false)
const legPatch = computed(() => legDraft.value && !legStale.value ? buildLegEstimatePatch(itineraryCurrent.value, legDraft.value) : null)
const legDirty = computed(() => !!legDraft.value && (legDraft.value.etd !== legDraft.value.initialEtd || legDraft.value.eta !== legDraft.value.initialEta))
function editLeg(leg: OperationsItineraryLeg) {
  if (!itineraryCurrent.value || legDraft.value || legSaving.value || !leg.canEditEstimates) return
  legDraft.value = estimateDraft(leg, itineraryCurrent.value.caseVersion)
  legStale.value = false
  itineraryError.value = ''
}
function cancelLegEstimates() {
  legDraft.value = null
  legStale.value = false
  void load()
}
async function saveLegEstimates() {
  const patch = legPatch.value
  const draft = legDraft.value
  const id = record.value?.id
  const actor = auth.userId
  if (!patch || !draft || !id || legSaving.value) return
  legSaving.value = true
  itineraryError.value = ''
  try {
    await operationsApi.updateLegEstimates(id, draft.legId, patch)
    if (caseId.value !== id || auth.userId !== actor) return
    legDraft.value = null
    await load(true)
    message.value = 'Estimaciones del tramo guardadas y auditadas.'
    toast.success(toastText('actions.itineraryEstimate'))
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) {
      toast.backendError(cause, undefined, toastText('actions.itineraryEstimateFailed'))
      legStale.value = true
      itineraryError.value = 'No se pudo guardar. Recarga el expediente y verifica la versión del tramo.'
    }
  } finally { if (caseId.value === id && auth.userId === actor) legSaving.value = false }
}
const protectedDocuments = ref<OperationsDocumentsV2 | null>(null)
const protectedDocumentsError = ref(false)

type RoadLineEdit = { id: string; packages: string; description: string; grossWeightKg: string }
type RoadDraftEdit = { issuer: string; externalOrManualCp: string; payment: string; currency: string; internationalFreight: string; insurance: string; lines: RoadLineEdit[]; reviewedFields: Record<string, string>; ocrSourceVersionIds: string[] }
const roadDocumentSnapshot = ref<RoadDocumentDraftSnapshot | null>(null)
const roadDocumentForm = ref<RoadDraftEdit | null>(null)
const roadDocumentBase = ref('')
const roadDocumentBusy = ref(false)
const roadDocumentLoading = ref(false)
const roadDocumentStale = ref(false)
const roadDocumentError = ref('')
const roadDocumentMessage = ref('')
let roadDocumentSequence = 0
function supportsRoadDocuments(modality: string, openingDataJson?: string) {
  try {
    const data = JSON.parse(openingDataJson || '{}') as Record<string, unknown>
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false
    const read = (key: string) => typeof data[key] === 'string' ? String(data[key]).trim().toUpperCase() : ''
    const shipment = read('shipmentType') || modality.trim().toUpperCase()
    const transport = read('transportType')
    return ['FCL', 'FTL', 'LTL'].includes(shipment) && (
      ['ROAD', 'LAND', 'TERRESTRE'].includes(transport) ||
      (!transport && ['FTL', 'LTL'].includes(modality) && ['FTL', 'LTL'].includes(shipment)))
  } catch { return false }
}
const roadDocumentApplicable = computed(() => !!record.value && record.value.id === caseId.value && supportsRoadDocuments(record.value.modalityCode, record.value.openingDataJson))
const roadDocumentVisible = computed(() => selectedTab.value === 'DOCUMENTACION' && roadDocumentApplicable.value)
const sharedRoadReference = ref<Awaited<ReturnType<typeof operationsApi.roadDocumentReference>> | null>(null)
let sharedRoadReferenceGeneration = 0
const sharedRoadReferenceIdentity = computed(() => [caseId.value, auth.userId, record.value?.id, record.value?.version, selectedTab.value, roadDocumentApplicable.value].join('|'))
async function loadSharedRoadReference() {
  const generation = ++sharedRoadReferenceGeneration, identity = sharedRoadReferenceIdentity.value
  sharedRoadReference.value = null
  if (!roadDocumentApplicable.value || !['COORDINACION_ORIGEN','TRANSITO','DESTINO'].includes(selectedTab.value)) return
  try {
    const result = await operationsApi.roadDocumentReference(caseId.value)
    if (generation === sharedRoadReferenceGeneration && identity === sharedRoadReferenceIdentity.value &&
        result.caseId === caseId.value && result.caseVersion === record.value?.version) sharedRoadReference.value = result
  } catch { /* Never replace the current CP with a stale or guessed reference. */ }
}
watch(sharedRoadReferenceIdentity, () => { void loadSharedRoadReference() }, { flush: 'post' })
onBeforeUnmount(() => { ++sharedRoadReferenceGeneration; sharedRoadReference.value = null })
function roadPreviewErrorMessage(error: unknown, grouped = false): string {
  const message = error instanceof Error ? error.message : ''
  if (message.includes('OPERATIONS_ROAD_TEMPLATE_REVIEW_REQUIRED')) return 'La plantilla original todavía no está revisada y habilitada en el servidor. Contacta a TI.'
  if (message.includes('OPERATIONS_ROAD_TEMPLATE_UNAVAILABLE')) return 'No se encuentra la plantilla original en el servidor. Contacta a TI.'
  if (message.includes('OPERATIONS_ROAD_TEMPLATE_INVALID')) return 'La plantilla original no pudo verificarse o leerse. Contacta a TI.'
  if (message.includes('OPERATIONS_ROAD_PDF_LAYOUT_UNAVAILABLE')) return 'El formato PDF aún no está habilitado. Puedes probar la descarga en Word.'
  if (message.includes('OPERATIONS_ROAD_PDF_BUSY')) return 'El generador PDF está ocupado. Intenta nuevamente.'
  if (message.includes('OPERATIONS_ROAD_PDF_CONVERSION_FAILED')) return 'No se pudo convertir a PDF. Intenta Word o contacta a TI.'
  if (message.includes('HTTP 409')) return grouped ? 'El consolidado cambió o no cabe en la plantilla. Actualiza y revisa.' : 'El borrador cambió o sus datos exceden el formato de la plantilla. Actualiza y revisa los datos.'
  if (message.includes('HTTP 403')) return 'No tienes autorización para descargar este borrador.'
  if (message.includes('HTTP 503')) return 'El generador documental no está disponible. Contacta a TI.'
  return (grouped ? 'No se pudo descargar el manifiesto. ' : 'No se pudo generar el documento. ') + message
}
const roadPreviewBusy = ref<string | null>(null)
let roadPreviewGeneration = 0
watch([caseId, () => auth.userId, roadDocumentVisible], () => { ++roadPreviewGeneration; roadPreviewBusy.value = null })
onBeforeUnmount(() => { ++roadPreviewGeneration })
async function downloadRoadPreview(kind: 'carta-porte' | 'manifest-cargo', format: 'docx' | 'pdf' = 'docx') {
  const snapshot = roadDocumentSnapshot.value
  if (!snapshot || snapshot.draftVersion < 1 || roadDocumentDirty.value || roadDocumentStale.value ||
      roadDocumentBusy.value || roadDocumentLoading.value || roadPreviewBusy.value || !roadDocumentVisible.value) return
  const id = caseId.value, actor = auth.userId, seq = ++roadPreviewGeneration
  const current = () => seq === roadPreviewGeneration && id === caseId.value && actor === auth.userId &&
    roadDocumentVisible.value && snapshot.caseVersion === roadDocumentSnapshot.value?.caseVersion &&
    snapshot.draftVersion === roadDocumentSnapshot.value?.draftVersion && !roadDocumentDirty.value
  roadPreviewBusy.value = kind + ':' + format
  roadDocumentError.value = ''; roadDocumentMessage.value = ''
  try {
    const blob = await operationsApi.downloadRoadPreview(id, kind, snapshot.caseVersion, snapshot.draftVersion, format)
    if (!current()) return
    if (blob.size === 0 || !blob.type.startsWith(format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      throw new Error('El servidor no devolvió un documento válido.')
    const url = URL.createObjectURL(blob)
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = 'BORRADOR-' + kind + '-' + id + '-v' + snapshot.draftVersion + '.' + format
      document.body.appendChild(link)
      try { link.click() } finally { link.remove() }
      toast.success(toastText('actions.documentDownload'))
      roadDocumentMessage.value = 'Borrador ' + (format === 'pdf' ? 'PDF' : 'Word') + ' generado.'
    } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000) }
  } catch (error) {
    if (caseId.value === id && auth.userId === actor) toast.backendError(error, undefined, toastText('actions.documentDownloadFailed'))
    if (current()) {
      roadDocumentError.value = roadPreviewErrorMessage(error)
    }
  } finally { if (seq === roadPreviewGeneration) roadPreviewBusy.value = null }
}
const roadDocumentDirty = computed(() => !!roadDocumentForm.value && JSON.stringify(roadDocumentForm.value) !== roadDocumentBase.value)
const roadDocumentDisabled = computed(() => !roadDocumentSnapshot.value?.canEdit || roadDocumentBusy.value || roadDocumentStale.value)
const roadOperationalLines = computed(() => roadDocumentSnapshot.value?.operationalCargoLines ?? null)
const roadDocumentRows = computed(() => roadOperationalLines.value?.map(row => ({
  id: row.id, packages: String(row.packages), description: row.description ?? '',
  grossWeightKg: row.grossWeightKg == null ? '' : String(row.grossWeightKg),
})) ?? roadDocumentForm.value?.lines ?? [])
const roadDocumentColumns = computed<DhTableColumn<RoadLineEdit>[]>(() => [
  { key: 'packages', label: 'Bultos', width: '120px' },
  { key: 'description', label: 'Descripción' },
  { key: 'grossWeightKg', label: 'Peso bruto (kg)', width: '155px' },
  ...(roadOperationalLines.value ? [] : [{ key: 'actions', label: 'Acciones', width: '100px' }]),
])
const roadDocumentNumber = computed(() => roadDocumentForm.value?.externalOrManualCp.trim() ||
  (roadDocumentForm.value?.issuer === 'Own' ? roadDocumentSnapshot.value?.gcf || '' : ''))
const roadNumber = (value: string) => value.trim() === '' ? null : Number(value)
const roadDocumentTotals = computed(() => {
  const rows = roadDocumentRows.value
  return { packages: rows.reduce((sum, l) => sum + (Number(l.packages) || 0), 0),
    weight: roadOperationalLines.value && (!rows.length || rows.some(l => !l.grossWeightKg)) ? null
      : rows.reduce((sum, l) => sum + (Number(l.grossWeightKg) || 0), 0),
    freight: Number(roadDocumentForm.value?.internationalFreight || 0) + Number(roadDocumentForm.value?.insurance || 0) }
})
const roadEvidence = computed(() => [
  { type: 'COMMERCIAL_INVOICE', label: 'Factura comercial', ok: roadDocumentSnapshot.value?.documents.commercialInvoiceVerified },
  { type: 'PACKING_LIST', label: 'Packing List', ok: roadDocumentSnapshot.value?.documents.packingListVerified },
  { type: 'LOADING_ORDER', label: 'Orden de carga', ok: roadDocumentSnapshot.value?.documents.loadingOrderVerified },
].map(evidence => ({
  ...evidence,
  status: roadEvidenceStatus(evidence.type, !!evidence.ok,
    protectedDocuments.value?.caseId === caseId.value && protectedDocuments.value.items.some(doc => doc.status !== 'REMOVED' &&
      doc.documentTypeCode === evidence.type && doc.status !== 'REJECTED' &&
      [...doc.versions].sort((a,b) => b.versionNumber-a.versionNumber)[0]?.reviewStatus !== 'REJECTED' && doc.versions.length > 0),
    linkedCaseDocuments.value),
})))
const roadDocumentBlockerLabels: Record<string, string> = {
  GCF_REQUIRED: 'GCF no asignado al expediente', DESTINATION_COUNTRY_REQUIRED: 'País de destino pendiente',
  CP_NUMBER_REQUIRED: 'Número de Carta de Porte pendiente', FREIGHT_PAYMENT_REQUIRED: 'Seleccione Collect o Prepaid',
  CURRENCY_REQUIRED: 'Moneda pendiente', INVALID_FREIGHT_OR_INSURANCE: 'Revise flete internacional y seguro',
  SUPPORTING_DOCUMENTS_REQUIRED: 'Documentos de respaldo pendientes de aprobación', INVALID_CARGO_LINES: 'Mercancías pendientes o inválidas',
}
function resetRoadDocument() {
  ++roadDocumentSequence
  roadDocumentSnapshot.value = null; roadDocumentForm.value = null; roadDocumentBase.value = ''
  roadDocumentLoading.value = false; roadDocumentBusy.value = false; roadDocumentStale.value = false
  roadDocumentError.value = ''; roadDocumentMessage.value = ''
}
function installRoadDocument(snapshot: RoadDocumentDraftSnapshot) {
  const d = snapshot.draft
  const form: RoadDraftEdit = { issuer: d.issuer, externalOrManualCp: d.externalOrManualCp ?? '',
    payment: d.payment ?? '', currency: d.currency, internationalFreight: String(d.internationalFreight ?? ''),
    insurance: String(d.insurance ?? ''), reviewedFields: { ...(d.reviewedFields ?? {}) }, ocrSourceVersionIds: [...(d.ocrSourceVersionIds ?? [])], lines: d.lines.map(l => ({ id: crypto.randomUUID(), packages: String(l.packages),
      description: l.description, grossWeightKg: String(l.grossWeightKg) })) }
  roadDocumentSnapshot.value = snapshot; roadDocumentForm.value = form
  roadDocumentBase.value = JSON.stringify(form); roadDocumentStale.value = false
}
async function loadRoadDocument(force = false) {
  if (!roadDocumentVisible.value || roadDocumentBusy.value) return
  const id = caseId.value, actor = auth.userId, seq = ++roadDocumentSequence
  const current = () => seq === roadDocumentSequence && id === caseId.value && actor === auth.userId
  roadDocumentLoading.value = true; roadDocumentError.value = ''
  try {
    const snapshot = await operationsApi.roadDocumentDraft(id)
    if (!current() || snapshot.caseId !== id) return
    if (!force && roadDocumentDirty.value && roadDocumentSnapshot.value && snapshot.canEdit) {
      if (snapshot.caseVersion !== roadDocumentSnapshot.value.caseVersion || snapshot.draftVersion !== roadDocumentSnapshot.value.draftVersion)
        roadDocumentStale.value = true
      else roadDocumentSnapshot.value = snapshot
      return
    }
    installRoadDocument(snapshot)
  } catch (cause) {
    if (current()) {
      // No stale protected freight/cargo data after an authorization or network failure.
      roadDocumentSnapshot.value = null; roadDocumentForm.value = null; roadDocumentBase.value = ''
      roadDocumentStale.value = false
      const status = cause instanceof ApiError ? cause.status : undefined
      roadDocumentError.value = status === 403 ? 'No tienes acceso a la preparación documental de este trámite. Se requiere una etapa autorizada o acceso de Documentación.' :
        status === 404 ? 'El borrador no está disponible para este transporte y embarque o la API aún no está actualizada.' :
        status && status >= 500 ? 'Operations no pudo consultar el borrador (HTTP ' + status + '). Reintenta o reporta el error.' :
        'No se pudo conectar con Operations para consultar el borrador terrestre.'
    }
  } finally { if (current()) roadDocumentLoading.value = false }
}
function addRoadDocumentLine() {
  if (!roadDocumentForm.value || roadDocumentDisabled.value || roadDocumentForm.value.lines.length >= 200) return
  roadDocumentForm.value.lines.push({ id: crypto.randomUUID(), packages: '', description: '', grossWeightKg: '' })
}
function removeRoadDocumentLine(id: string) {
  if (!roadDocumentForm.value || roadDocumentDisabled.value) return
  roadDocumentForm.value.lines = roadDocumentForm.value.lines.filter(l => l.id !== id)
}
async function saveRoadDocument() {
  const form = roadDocumentForm.value, snapshot = roadDocumentSnapshot.value
  if (!form || !snapshot || roadDocumentDisabled.value || roadDocumentLoading.value || !roadDocumentDirty.value) return
  const id = caseId.value, actor = auth.userId, seq = ++roadDocumentSequence
  const current = () => seq === roadDocumentSequence && id === caseId.value && actor === auth.userId
  const freight = roadNumber(form.internationalFreight), insurance = roadNumber(form.insurance)
  const lines = (roadOperationalLines.value ? [] : form.lines).map(l => ({ packages: Number(l.packages), description: l.description.trim(), grossWeightKg: Number(l.grossWeightKg) }))
  const amountValid = (v: number | null) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1e9 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-5)
  if (!/^[A-Z]{3}$/.test(form.currency) || form.externalOrManualCp.length > 120 || !amountValid(freight) || !amountValid(insurance) ||
      lines.some(l => !Number.isInteger(l.packages) || l.packages < 1 || l.packages > 1e7 || !l.description || l.description.length > 1000 ||
        !Number.isFinite(l.grossWeightKg) || l.grossWeightKg <= 0 || l.grossWeightKg > 1e9 || Math.abs(l.grossWeightKg * 1000 - Math.round(l.grossWeightKg * 1000)) > 1e-3)) {
    roadDocumentError.value = 'Complete las líneas: bultos enteros positivos, descripción y peso bruto positivo con hasta tres decimales. Revise importes y moneda.'
    return
  }
  const draft: RoadDocumentDraftPayload = { issuer: form.issuer === 'Panama' ? 'Panama' : 'Own',
    externalOrManualCp: form.externalOrManualCp.trim() || null,
    payment: form.payment === 'Collect' || form.payment === 'Prepaid' ? form.payment : null,
    currency: form.currency, internationalFreight: freight, insurance, lines,
    reviewedFields: Object.fromEntries(Object.entries(form.reviewedFields).filter(([key]) => !Object.hasOwn(roadInheritedFields.value, key))), ocrSourceVersionIds: [...form.ocrSourceVersionIds] }
  roadDocumentBusy.value = true; roadDocumentError.value = ''; roadDocumentMessage.value = ''
  try {
    const saved = await operationsApi.saveRoadDocumentDraft(id, { expectedCaseVersion: snapshot.caseVersion, expectedDraftVersion: snapshot.draftVersion, draft })
    if (!current() || saved.caseId !== id) return
    installRoadDocument(saved); roadDocumentMessage.value = 'Borrador guardado.'
    toast.success(toastText('actions.transportDocumentSaved'))
  } catch (cause) {
    if (current()) {
      toast.backendError(cause, undefined, toastText('actions.transportDocumentFailed'))
      const code = cause instanceof ApiError ? cause.code : ''
      if (code === 'OPERATIONS_OCR_SOURCE_CHANGED') {
        roadDocumentError.value = 'El documento de respaldo cambió. Revise nuevamente la extracción o quite sus referencias OCR antes de guardar manualmente.'
      } else if (code === 'OPERATIONS_ROAD_DRAFT_VERSION_CONFLICT') {
        roadDocumentStale.value = true
        roadDocumentError.value = 'El expediente cambió. Revise sus cambios antes de descartar y recargar.'
      } else roadDocumentError.value = 'No se pudo guardar el borrador terrestre. Verifique los permisos y los datos.'
    }
  } finally {
    if (current()) {
      roadDocumentBusy.value = false
      if (!roadDocumentDirty.value) void load(true)
    }
  }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], resetRoadDocument)
watch([roadDocumentVisible, () => record.value?.version, protectedDocuments], () => { if (roadDocumentVisible.value) void loadRoadDocument() })
onBeforeUnmount(resetRoadDocument)

const roadOcrLabels: Record<string, string> = {
  invoiceNumber: 'Número de factura', shipper: 'Embarcador / exportador', consignee: 'Consignatario', notifyParty: 'Notificar a',
  shipperAddress: 'Dirección del exportador', consigneeAddress: 'Dirección del consignatario', notifyAddress: 'Dirección de Notify',
  shipperTaxId: 'Identificación del exportador', consigneeTaxId: 'RUC del consignatario', notifyTaxId: 'RUC de Notify',
  loadingPlace: 'Lugar de carga', unloadingPlace: 'Lugar de descarga', finalDeliveryPlace: 'Destino final de la mercadería', exitCustoms: 'Aduana de salida', entryCustoms: 'Aduana de ingreso',
  driver: 'Conductor', passport: 'Pasaporte', driverLicense: 'Licencia', driverNationality: 'Nacionalidad',
  trailerPlate: 'Placa furgón', tractorPlate: 'Placa cabezal', sealNumber: 'Marchamo', carrier: 'Transportista', carrierCode: 'Código transportista',
  loadingDate: 'Fecha de carga', cargoOrigin: 'País de origen', destination: 'País de destino',
  packages: 'Bultos declarados (referencia)', grossWeight: 'Peso bruto declarado (referencia)', netWeight: 'Peso neto (referencia)',
  totalAmount: 'Valor de factura (referencia, no flete)', containerNumber: 'Contenedor (referencia)',
}
const roadOcrReferenceOnly = ['packages', 'grossWeight', 'netWeight', 'totalAmount', 'containerNumber']
const roadOcrFieldKeys = Object.keys(roadOcrLabels).filter(key => !roadOcrReferenceOnly.includes(key))
// The API resolves the authorized parties used by Word and PDF. Do not
// maintain a competing browser-only version of fiscal identities.
const roadInheritedFields = computed(() => ({ ...(roadDocumentSnapshot.value?.inheritedFields || {}) }))
const roadOcrEditableKeys = computed(() => roadOcrFieldKeys.filter(key => !Object.hasOwn(roadInheritedFields.value, key)))
const roadManualPlaces = ['loadingPlace', 'unloadingPlace', 'finalDeliveryPlace']
const roadOtherEditableKeys = computed(() => roadOcrEditableKeys.value.filter(key => !roadManualPlaces.includes(key)))
const roadCommercialSuggestion = computed(() => roadDocumentSnapshot.value?.commercialSuggestion || null)
const canUseRoadCommercial = computed(() => !!roadCommercialSuggestion.value && !!roadDocumentForm.value && !roadDocumentDisabled.value && !roadDocumentForm.value.internationalFreight.trim() && !roadDocumentForm.value.insurance.trim())
function useRoadCommercial() {
  const suggestion = roadCommercialSuggestion.value, form = roadDocumentForm.value
  if (!canUseRoadCommercial.value || !suggestion || !form) return
  form.currency = suggestion.currency
  form.internationalFreight = String(suggestion.internationalFreight)
  form.insurance = suggestion.insurance == null ? '' : String(suggestion.insurance)
}
const roadOriginFields = ['driver','passport','driverLicense','driverNationality','tractorPlate','trailerPlate','exitCustoms','entryCustoms','carrierCode']
const roadTrailerReferences = computed(() => {
  const units = openingData.value.equipmentUnits
  if (!Array.isArray(units) || !units.length) return readable(openingData.value.trailerPlate)
  return units.map((unit, index) => {
    const registration = readable(unit?.trailerRegistration)
    const number = readable(unit?.containerNumber)
    const legacy = units.length === 1 && unit?.trailerRegistration == null ? readable(openingData.value.trailerPlate) : ''
    const reference = [number, registration || legacy].filter((value, i, values) => value && values.indexOf(value) === i).join(' / ')
    return units.length === 1 ? reference : `Equipo ${index + 1}: ${reference || 'pendiente'}`
  }).join(' · ')
})
const roadHistoricalValues = computed(() => roadInheritedRows.value.filter(row => !row.value && roadDocumentForm.value?.reviewedFields[row.key]?.trim()))
const roadBlockerOwner: Record<string, string> = {
  GCF_REQUIRED: 'Origen · GCF', DESTINATION_COUNTRY_REQUIRED: 'Aperturas / Origen',
  CP_NUMBER_REQUIRED: 'Documentación', FREIGHT_PAYMENT_REQUIRED: 'Documentación / Pricing', CURRENCY_REQUIRED: 'Pricing',
  INVALID_FREIGHT_OR_INSURANCE: 'Pricing / Documentación', SUPPORTING_DOCUMENTS_REQUIRED: 'Revisión documental', INVALID_CARGO_LINES: 'Documentación',
}
const roadCargoDiscrepancies = computed(() => {
  const source = roadCargoSource.value, totals = roadDocumentTotals.value
  if (roadOperationalLines.value || !roadDocumentForm.value?.lines.length || totals.weight == null) return []
  const issues: string[] = []
  if (source.packages.trim() && Number.isFinite(Number(source.packages)) && Number(source.packages) !== totals.packages)
    issues.push('Bultos del Packing List (' + totals.packages + ') no coinciden con el trámite (' + source.packages + ').')
  if (source.realWeightKg.trim() && Number.isFinite(Number(source.realWeightKg)) && Math.abs(Number(source.realWeightKg) - totals.weight) > 0.0005)
    issues.push('Peso bruto documental (' + totals.weight.toFixed(3) + ' kg) no coincide con el peso real del trámite (' + source.realWeightKg + ' kg).')
  if (!source.realWeightKg && source.estimatedWeightKg && Math.abs(Number(source.estimatedWeightKg) - totals.weight) > 0.0005)
    issues.push('Peso bruto documental (' + totals.weight.toFixed(3) + ' kg) difiere del peso estimado del trámite (' + source.estimatedWeightKg + ' kg). Verificar el peso real.')
  return issues
})
const roadInheritedRows = computed(() => roadOcrFieldKeys.filter(key => Object.hasOwn(roadInheritedFields.value, key)).map(key => ({ key, ...roadInheritedFields.value[key]! })))
const roadInheritedGroups = computed(() => [
  { title: 'Participantes · CRM', keys: ['shipper','shipperTaxId','shipperAddress','consignee','consigneeTaxId','consigneeAddress','notifyParty','notifyTaxId','notifyAddress'] },
  { title: 'Ruta y aduanas', keys: ['cargoOrigin','destination','exitCustoms','entryCustoms','loadingDate'] },
  { title: 'Transportista, conductor y equipo', keys: ['carrier','carrierCode','driver','passport','driverLicense','driverNationality','trailerPlate','tractorPlate','sealNumber'] },
  { title: 'Referencias documentales', keys: ['invoiceNumber'] },
].map(group => ({ ...group, rows: group.keys.flatMap(key => roadInheritedRows.value.filter(row => row.key === key)) })).filter(group => group.rows.length))
const roadInheritedPending = computed(() => roadInheritedRows.value.filter(row => !row.value || row.value.includes('pendiente de resolver') || row.value.includes('pendiente')).length)
const roadCargoSource = computed(() => {
  const data = openingData.value
  return { packages: readable(data.packageCount), description: readable(data.cargoDescription),
    realWeightKg: readable(data.actualWeightKg) || (confirmedWeightKg.value != null ? String(confirmedWeightKg.value) : ''),
    estimatedWeightKg: estimatedWeightKg.value != null ? String(estimatedWeightKg.value) : '' }
})
watch([roadDocumentVisible, () => record.value?.id, () => record.value?.version], () => {
  if (roadDocumentVisible.value && record.value && originRoadProfile.value) void loadOriginCatalogs()
}, { flush: 'post' })
const roadOcrSource = ref('')
const roadOcrBusy = ref(false)
const roadOcrError = ref('')
const roadOcrResult = ref<RoadOcrResult | null>(null)
let roadOcrGeneration = 0
const roadOcrDocuments = computed(() => (protectedDocuments.value?.caseId === caseId.value ? protectedDocuments.value.items.filter(doc => doc.status !== 'REMOVED') : [])
  .filter(doc => ['COMMERCIAL_INVOICE','PACKING_LIST','LOADING_ORDER'].includes(doc.documentTypeCode) && doc.status !== 'REJECTED')
  .flatMap(doc => {
    const version = [...doc.versions].sort((a,b) => b.versionNumber-a.versionNumber)[0]
    return version && version.reviewStatus !== 'REJECTED' ? [{ documentId: doc.id, versionId: version.id,
      value: version.id, label: doc.documentTypeCode === 'COMMERCIAL_INVOICE' ? 'Factura comercial · ' + version.fileName :
        doc.documentTypeCode === 'PACKING_LIST' ? 'Packing List · ' + version.fileName : 'Orden de carga · ' + version.fileName }] : []
  }))
const roadOcrIdentity = computed(() => [caseId.value, auth.userId, roadDocumentVisible.value, roadDocumentSnapshot.value?.caseVersion,
  roadDocumentSnapshot.value?.canEdit, ...roadOcrDocuments.value.map(x => x.versionId).sort()].join('|'))
const roadOcrFieldColumns: DhTableColumn<RoadOcrField>[] = [
  { key: 'key', label: 'Campo' }, { key: 'value', label: 'Valor propuesto' },
  { key: 'evidence', label: 'Evidencia' }, { key: 'actions', label: 'Acción' },
]
const roadOcrRowColumns: DhTableColumn<RoadOcrRow>[] = [
  { key: 'packages', label: 'Bultos' }, { key: 'description', label: 'Descripción' },
  { key: 'grossWeightKg', label: 'Peso bruto (kg)' }, { key: 'evidence', label: 'Evidencia' },
]
function clearRoadOcr() {
  ++roadOcrGeneration; roadOcrBusy.value = false; roadOcrResult.value = null; roadOcrError.value = ''
}
watch(roadOcrIdentity, () => { clearRoadOcr(); roadOcrSource.value = '' })
watch(roadOcrSource, clearRoadOcr)
onBeforeUnmount(clearRoadOcr)
async function analyzeRoadOcr() {
  const source = roadOcrDocuments.value.find(x => x.versionId === roadOcrSource.value), snapshot = roadDocumentSnapshot.value
  if (!source || !snapshot || roadDocumentDisabled.value || roadOcrBusy.value || !roadDocumentVisible.value) return
  clearRoadOcr()
  const generation = roadOcrGeneration, identity = roadOcrIdentity.value
  const current = () => generation === roadOcrGeneration && identity === roadOcrIdentity.value && roadDocumentVisible.value
  roadOcrBusy.value = true
  const progress = toast.loading(toastText('actions.roadOcrAnalyzing'))
  try {
    const result = await operationsApi.analyzeRoadDocument(caseId.value, { documentId: source.documentId,
      versionId: source.versionId, expectedCaseVersion: snapshot.caseVersion })
    if (current() && result.caseId === caseId.value && result.caseVersion === snapshot.caseVersion &&
        result.versionId === source.versionId && result.documentId === source.documentId) {
      roadOcrResult.value = result
      toast.update(progress, { type: 'success', title: toastText('actions.roadOcrAnalyzed') })
    } else toast.dismiss(progress)
  } catch (cause) {
    if (current()) {
      const title = toastText('actions.roadOcrFailed')
      const details = normalizeToastError(cause, toastText('actions.roadOcrRecovery'))
      roadOcrError.value = details.message
      toast.update(progress, { type: 'error', title, ...details })
    } else toast.dismiss(progress)
  } finally { if (current()) roadOcrBusy.value = false }
}
type RoadOriginProposal = { caseId: string; caseVersion: number; actor: string | null | undefined; versionId: string; fileName: string; field: RoadOcrField; target: string }
const roadOriginProposal = ref<RoadOriginProposal | null>(null)
function originOcrTarget(field: RoadOcrField) {
  return field.key === 'invoiceNumber' ? 'invoiceReference' : roadOriginFields.includes(field.key) && !(originFtlProfile.value && field.key === 'trailerPlate') ? field.key : ''
}
function canHandoffRoadOcr(field: RoadOcrField) {
  const result = roadOcrResult.value, target = originOcrTarget(field)
  return !!result && !!target && !roadDocumentDirty.value && !roadDocumentBusy.value &&
    level('COORDINACION_ORIGEN') === 'EDITABLE' && originRoadProfile.value &&
    !roadInheritedFields.value[field.key]?.value && field.value.length <= 250 &&
    !result.fields.some(other => other.key === field.key && other.value !== field.value)
}
function handoffRoadOcr(field: RoadOcrField) {
  const result = roadOcrResult.value
  if (!result || !canHandoffRoadOcr(field)) return
  roadOriginProposal.value = { caseId: result.caseId, caseVersion: result.caseVersion,
    actor: auth.userId, versionId: result.versionId, fileName: result.fileName, field: { ...field }, target: originOcrTarget(field) }
  selectCaseTab('COORDINACION_ORIGEN')
}
const canApplyOriginProposal = computed(() => {
  const p = roadOriginProposal.value
  return !!p && p.caseId === caseId.value && p.caseVersion === record.value?.version && p.actor === auth.userId &&
    selectedTab.value === 'COORDINACION_ORIGEN' && level('COORDINACION_ORIGEN') === 'EDITABLE' &&
    !loading.value && !originPlanningSaving.value && !originPlanningDirty.value && !weightDirty.value &&
    roadOcrDocuments.value.some(source => source.versionId === p.versionId) &&
    originGroups.value.some(group => group.fields.some(field => field.key === p.target)) &&
    !String(hydrateSharedOriginDetails(openingData.value).values[p.target] || '').trim()
})
async function applyOriginProposal() {
  const p = roadOriginProposal.value
  if (!p || !canApplyOriginProposal.value) return
  if (!originEditing.value) await startOriginEditing()
  if (roadOriginProposal.value !== p || !canApplyOriginProposal.value || !originEditing.value) return
  if (originDetailsDraft.value.values[p.target]?.trim()) return
  // Explicit approval enters the existing versioned Origin save/autosave path.
  // No second editable value or cross-department permission is introduced.
  originDetailsDraft.value.values[p.target] = p.field.value
  roadOriginProposal.value = null
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => { roadOriginProposal.value = null })
watch(() => record.value?.version, version => {
  if (roadOriginProposal.value && roadOriginProposal.value.caseVersion !== version) roadOriginProposal.value = null
})
onBeforeUnmount(() => { roadOriginProposal.value = null })

function recordRoadOcrSource() {
  const form = roadDocumentForm.value, result = roadOcrResult.value
  if (!form || !result) return
  if (!form.ocrSourceVersionIds.includes(result.versionId)) form.ocrSourceVersionIds.push(result.versionId)
}
function canApplyRoadOcrField(field: RoadOcrField) {
  const form = roadDocumentForm.value, result = roadOcrResult.value
  return !!form && !!result && !roadDocumentDisabled.value && roadOcrEditableKeys.value.includes(field.key) &&
    !form.reviewedFields[field.key]?.trim() &&
    !result.fields.some(other => other.key === field.key && other.value !== field.value) &&
    (form.ocrSourceVersionIds.includes(result.versionId) || form.ocrSourceVersionIds.length < 30)
}
function applyRoadOcrField(field: RoadOcrField) {
  if (!canApplyRoadOcrField(field) || !roadDocumentForm.value) return
  roadDocumentForm.value.reviewedFields[field.key] = field.value
  recordRoadOcrSource()
}
const canApplyRoadOcrRows = computed(() => !roadOperationalLines.value && !!roadDocumentForm.value && !roadDocumentDisabled.value &&
  roadDocumentForm.value.lines.length === 0 && !!roadOcrResult.value?.rows.length &&
  roadOcrResult.value.documentType === 'PACKING_LIST' &&
  (roadDocumentForm.value.ocrSourceVersionIds.includes(roadOcrResult.value.versionId) || roadDocumentForm.value.ocrSourceVersionIds.length < 30))
function applyRoadOcrRows() {
  if (!canApplyRoadOcrRows.value || !roadDocumentForm.value || !roadOcrResult.value) return
  roadDocumentForm.value.lines = roadOcrResult.value.rows.map(row => ({ id: crypto.randomUUID(),
    packages: String(row.packages), description: row.description, grossWeightKg: String(row.grossWeightKg) }))
  recordRoadOcrSource()
}

watch(roadDocumentApplicable, applicable => { if (!applicable) resetRoadDocument() })

// The itinerary remains the data source; all document preparation is inside the IDTRA.
const roadManifestScheduleId = computed(() => roadDocumentVisible.value && record.value?.modalityCode === 'LTL'
  ? String(openingData.value.sharedItineraryId || openingData.value.consolidationId || '') : '')
const manifestPreparation = ref<RoadManifestPreparation | null>(null)
const manifestLoading = ref(false)
const manifestError = ref('')
let manifestGeneration = 0
const manifestPreviewBusy = ref<string | null>(null)
const manifestColumns: DhTableColumn<RoadManifestPreparationRow>[] = [
  { key: 'number', label: 'GCF' }, { key: 'level', label: 'Tipo' },
  { key: 'country', label: 'País' }, { key: 'cargoCount', label: 'Cargas' },
  { key: 'packages', label: 'Bultos' }, { key: 'grossWeightKg', label: 'Peso bruto (kg)' },
]
const caseManifestRows = computed(() => (manifestPreparation.value?.previewManifests ?? manifestPreparation.value?.manifests ?? []).filter(row =>
  row.level === 'Master' || (row.level === 'Country' && row.country === record.value?.destinationCountryCode) ||
  (row.level === 'Cargo' && row.number === roadDocumentSnapshot.value?.gcf)))
const manifestBlockerLabels: Record<string, string> = {
  ...roadDocumentBlockerLabels,
  NO_LINKED_CARGOS: 'No hay cargas vinculadas', MASTER_GCF_REQUIRED: 'GCF Master pendiente',
  COUNTRY_GCF_REQUIRED: 'GCF Master por país pendiente', CHILD_GCF_MISMATCH: 'GCF hijo no corresponde al país',
  CARGO_DRAFT_REQUIRED: 'Borrador documental pendiente', DUPLICATE_CP_NUMBER: 'Numeración CP duplicada',
  INCOMPATIBLE_CARGO: 'Transporte o embarque incompatible', MANIFEST_HIERARCHY_INVALID: 'Jerarquía documental inválida',
}
function clearManifestPreparation() {
  ++manifestGeneration
  manifestPreparation.value = null; manifestLoading.value = false; manifestError.value = ''; manifestPreviewBusy.value = null
}
async function loadManifestPreparation() {
  clearManifestPreparation()
  const id = roadManifestScheduleId.value
  if (!id) return
  const actor = auth.userId, currentCase = caseId.value, generation = manifestGeneration
  const current = () => generation === manifestGeneration && roadManifestScheduleId.value === id && caseId.value === currentCase && auth.userId === actor
  manifestLoading.value = true
  try {
    const result = await consolidationItineraryApi.roadManifestPreparation(id)
    if (current() && result.scheduleId === id && result.cargos.some(c => c.caseId === currentCase)) manifestPreparation.value = result
    else if (current()) manifestError.value = 'El trámite no está vinculado al consolidado consultado.'
  } catch {
    if (current()) manifestError.value = 'No se pudo consultar la preparación completa. Se requiere acceso documental a todas las cargas del consolidado.'
  } finally { if (current()) manifestLoading.value = false }
}
async function downloadGroupedManifest(row: RoadManifestPreparationRow, format: 'docx' | 'pdf' = 'docx') {
  const snapshot = manifestPreparation.value
  if (!snapshot?.snapshotToken || snapshot.previewBlockers?.length || manifestLoading.value || manifestPreviewBusy.value ||
      !caseManifestRows.value.some(r => r.number === row.number)) return
  const id = roadManifestScheduleId.value, actor = auth.userId, requestedCase = caseId.value, generation = manifestGeneration
  const current = () => generation === manifestGeneration && roadManifestScheduleId.value === id &&
    caseId.value === requestedCase && auth.userId === actor && manifestPreparation.value === snapshot
  manifestPreviewBusy.value = row.number + ':' + format
  manifestError.value = ''
  try {
    const blob = await consolidationItineraryApi.downloadRoadManifestPreview(id, row.number, snapshot.snapshotToken, format)
    if (!current()) return
    if (!blob.size || !blob.type.startsWith(format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      throw new Error('El servidor no devolvió un documento válido.')
    const url = URL.createObjectURL(blob)
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = 'BORRADOR-manifiesto-' + row.number.replace(/[^a-zA-Z0-9-]/g, '_') + '.' + format
      document.body.appendChild(link)
      try { link.click() } finally { link.remove() }
      toast.success(toastText('actions.documentDownload'))
    } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000) }
  } catch (error) {
    if (caseId.value === id && auth.userId === actor) toast.backendError(error, undefined, toastText('actions.documentDownloadFailed'))
    if (current()) {
      manifestError.value = roadPreviewErrorMessage(error, true)
    }
  } finally { if (current()) manifestPreviewBusy.value = null }
}
watch([roadManifestScheduleId, caseId, () => auth.userId, () => record.value?.version, protectedDocuments], () => { void loadManifestPreparation() })
useOperationsDashboardRealtime(() => { if (roadManifestScheduleId.value) void loadManifestPreparation() })
onBeforeUnmount(clearManifestPreparation)

const protectedDownloadError = ref('')
const protectedDownloadBusy = ref<string | null>(null)
const documentUploadOwner = ref('')
const documentUploadType = ref('')
const documentUploadComment = ref('')
const documentFileComments = ref(new Map<File, string>())
const documentFileComment = (file: File) => documentFileComments.value.get(file)?.trim() || documentUploadComment.value.trim()
const documentCommentError = computed(() => documentUploadComment.value.trim().length > 2000 || [...documentFileComments.value.values()].some(comment => comment.trim().length > 2000) ? 'Máximo 2000 caracteres por comentario.' : '')
const documentUploadFiles = ref<File[]>([])
const documentFileTypes = ref(new Map<File, string>())
const documentFileType = (file: File) => documentFileTypes.value.get(file) ?? documentUploadType.value
const documentFileNumbers = ref(new Map<File, string>())
const documentFileMasters = ref(new Map<File, string>())
const documentFileOperations = ref(new Map<File, 'NEW_DOCUMENT' | 'NEW_VERSION'>())
const documentFileFamilies = ref(new Map<File, string>())
const documentFileOperation = (file: File) => documentUploadTarget.value ? 'NEW_VERSION' : documentFileOperations.value.get(file) ?? 'NEW_DOCUMENT'
const documentOperations = [
  { value: 'NEW_DOCUMENT', label: 'Documento nuevo' },
  { value: 'NEW_VERSION', label: 'Nueva versión de un documento existente' },
]
function documentFamilies(type: string, department: string, owner: string | undefined) {
  if (protectedDocuments.value?.caseId !== caseId.value || !owner) return []
  return protectedDocuments.value.items.flatMap(doc => {
    if (!doc.canReplace || doc.status === 'ANNULLED' || doc.documentTypeCode !== type || doc.departmentCode !== department ||
        (routingTabStages.value.some(stage => stage.id === owner) && doc.ownerStageId !== owner)) return []
    const version = doc.versions.find(v => v.id === doc.currentVersionId)
    if (!version) return []
    const next = doc.nextVersionNumber ?? Math.max(...doc.versions.map(v => v.versionNumber)) + 1
    return [{ doc, version, next, value: doc.id, label: [
      version.fileName, 'V' + version.versionNumber, version.uploadedByName || 'Usuario no registrado',
      formatCaseLastUpdate(version.uploadedAtUtc), doc.id,
    ].join(' · ') }]
  })
}
function documentFileFamily(file: File) {
  if (documentFileOperation(file) !== 'NEW_VERSION') return undefined
  const id = documentUploadTarget.value?.documentId ?? documentFileFamilies.value.get(file)
  return documentFamilies(documentFileType(file), documentUploadOwner.value, documentUploadOwnerStage.value).find(item => item.value === id)
}
const documentNumberFields: Record<string, string> = {
  MBL: 'mblNumber', SEA_WAYBILL: 'mblNumber', HBL: 'hblNumber', TELEX_RELEASE: 'hblNumber',
  EXTERNAL_ORIGINAL_HBL: 'hblNumber', MAWB: 'mawb', EXTERNAL_ORIGINAL_MAWB: 'mawb',
  HAWB: 'hawb', EXTERNAL_ORIGINAL_HAWB: 'hawb', COMMERCIAL_INVOICE: 'invoiceReference',
}
function requiredNumberField(file: File) { return documentNumberFields[documentFileType(file)] }
const invoiceReferences = computed(() => {
  const fromDocuments = protectedDocuments.value?.caseId === caseId.value ? protectedDocuments.value.invoiceReferences : undefined
  const stored = Array.isArray(openingData.value.invoiceReferences) ? openingData.value.invoiceReferences : []
  return [...new Set((fromDocuments ?? [...stored, openingData.value.invoiceReference])
    .filter((value): value is string => typeof value === 'string' && !!value.trim()))]
})
const invoiceReferenceLabel = computed(() => invoiceReferences.value.join(' · ') || 'Sin referencia')
function documentFileNumber(file: File) {
  const family = documentFileFamily(file)
  if (family?.doc.documentNumber) return family.doc.documentNumber
  if (documentFileType(file) === 'COMMERCIAL_INVOICE')
    return documentFileNumbers.value.get(file) ?? documentUploadTarget.value?.documentNumber ?? (documentUploadTarget.value ? '' : invoiceReferences.value.length === 1 ? (invoiceReferences.value[0] ?? '') : '')
  return documentFileNumbers.value.get(file) ?? documentUploadTarget.value?.documentNumber ?? openingField(requiredNumberField(file) || '', openingData.value) ?? ''
}
function documentFileMaster(file: File) { return documentFileMasters.value.get(file) ?? documentUploadTarget.value?.masterDocumentId ?? '' }
const documentRemovalMode = ref<'document' | 'version'>('document')
const documentHistoryTarget = ref<OperationalDocumentRow | null>(null)
const masterLinkTarget = ref<OperationalDocumentRow | null>(null)
const masterLinkCaseId = ref('')
const masterLinkRemove = ref(false)
const masterLinkCaseOptions = computed(() => (workspace.value?.relatedCases || []).filter(item => masterLinkRemove.value === (masterLinkTarget.value?.linkedCaseIds.includes(item.id) || false)).map(item => ({value:item.id,label:item.idtra})))
const documentHistory = computed(() => protectedDocuments.value?.items.find(item => item.id === documentHistoryTarget.value?.documentId)?.history || [])
function openMasterLink(row: OperationalDocumentRow) {
  if (!canLinkMaster(row)) return
  masterLinkTarget.value = row; masterLinkCaseId.value = ''; masterLinkRemove.value = false; protectedDownloadError.value = ''
}
function canLinkMaster(row: OperationalDocumentRow) {
  return documentDefinition(row.documentTypeCode)?.classification === 'MASTER' && row.sourceCaseId === caseId.value && isLatestDocumentVersion(row) &&
    row.canReplace && (workspace.value?.relatedCases || []).length > 0
}
async function changeMasterLink() {
  const row = masterLinkTarget.value, linkedCaseId = masterLinkCaseId.value
  if (!row || !canLinkMaster(row) || !masterLinkCaseOptions.value.some(item => item.value === linkedCaseId) || (masterLinkRemove.value && !row.canRemove) || documentRemovalBusy.value) return
  const id = caseId.value, actor = auth.userId
  documentRemovalBusy.value = true
  try {
    await operationsApi.changeDocumentMasterLink(id, row.documentId, { expectedVersion: row.documentVersion, linkedCaseId }, masterLinkRemove.value)
    if (id !== caseId.value || actor !== auth.userId) return
    toast.success(toastText('actions.masterLinkChanged'))
    masterLinkTarget.value = null
    await refreshDocumentProjection()
  } catch (cause) {
    if (id === caseId.value && actor === auth.userId) {
      protectedDownloadError.value = 'No se pudo actualizar el vínculo Master.'
      toast.backendError(cause, undefined, toastText('actions.masterLinkFailed'))
    }
  } finally { documentRemovalBusy.value = false }
}
const documentUploadTarget = ref<OperationalDocumentRow | null>(null)
const documentRemovalTarget = ref<OperationalDocumentRow | null>(null)
const openingRemovalTarget = ref<{ id: string; fileName: string; label: string } | null>(null)
const documentRemovalReason = ref('')
const documentRemovalBusy = ref(false)
type PendingDocumentRegistration = { ownerStageId: string; storageFileId: string; documentTypeCode: string; documentDepartmentCode: string; comment: string | null; documentId?: string; expectedLatestVersionId?: string; documentNumber?: string | null; masterDocumentId?: string | null; operation?: 'NEW_DOCUMENT' | 'NEW_VERSION'; fileName?: string; needsFamily?: boolean }
const documentUploadPending = ref<PendingDocumentRegistration | null>(recoverDocumentRegistration(caseId.value, auth.userId))
const pendingDocumentFamilies = computed(() => {
  const pending = documentUploadPending.value
  return pending ? documentFamilies(pending.documentTypeCode, pending.documentDepartmentCode, pending.ownerStageId) : []
})
const pendingDocumentFamily = computed(() => pendingDocumentFamilies.value.find(item =>
  item.value === (documentUploadPending.value?.documentId ??
    (documentUploadPending.value?.operation === 'NEW_VERSION' ? documentUploadPending.value.masterDocumentId : undefined))))
function selectPendingDocumentFamily(id: string) {
  const pending = documentUploadPending.value
  const family = pendingDocumentFamilies.value.find(item => item.value === id)
  if (!pending || !family) return
  const next: PendingDocumentRegistration = { ...pending, operation: 'NEW_VERSION', documentId: undefined,
    masterDocumentId: family.value, expectedLatestVersionId: family.version.id, needsFamily: false }
  documentUploadPending.value = next
  persistDocumentRegistration(caseId.value, auth.userId, next)
}
function discardPendingDocument() {
  if (documentUploadBusy.value || !documentUploadPending.value) return
  persistDocumentRegistration(caseId.value, auth.userId, null)
  documentUploadPending.value = null
  if (documentUploadFiles.value[0]) removeQueuedDocument(documentUploadFiles.value[0])
  documentUploadError.value = ''
}
const documentUploadFormInvalid = computed(() => !!documentCommentError.value || !!documentUploadPending.value?.needsFamily ||
  (!documentUploadPending.value && (!documentUploadOwnerStage.value || !documentUploadFiles.value.length ||
    documentUploadFiles.value.some(file => !documentFileType(file) || (requiredNumberField(file) && !documentFileNumber(file).trim()) ||
      (documentFileOperation(file) === 'NEW_VERSION' && !documentFileFamily(file))))))
function pendingDocumentKey(id: string, actor: string | null | undefined) { return actor ? "dh.operations.document.pending:" + actor + ":" + id : null }
function persistDocumentRegistration(id: string, actor: string | null | undefined, pending: PendingDocumentRegistration | null) {
  const key = pendingDocumentKey(id, actor)
  if (!key) return
  try { if (pending) sessionStorage.setItem(key, JSON.stringify(pending)); else sessionStorage.removeItem(key) } catch { /* association remains retryable in memory */ }
}
function recoverDocumentRegistration(id: string, actor: string | null | undefined): PendingDocumentRegistration | null {
  const key = pendingDocumentKey(id, actor)
  if (!key) return null
  try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) as PendingDocumentRegistration : null } catch { return null }
}
const documentUploadBusy = ref(false)
const documentUploadCompleted = ref(0)
const documentFileProgress = ref(new Map<File, 'Pendiente' | 'Cargando' | 'Registrando' | 'Error'>())
const documentUploadedNames = ref<string[]>([])
const documentUploadTotal = ref(0)
const documentUploadError = ref('')
const documentUploadMessage = ref('')
const documentAction = ref<'upload' | 'generate' | null>(null)
const documentSearch = ref('')
const documentTypeFilter = ref('ALL')
const documentGenerateType = ref('')
const transitNoticeGeneration = ref(false)
const documentGenerateBusy = ref(false)
const documentGenerateError = ref('')
const documentGeneratedFile = ref<File | null>(null)
const documentGeneratedUrl = ref('')
const documentGeneratedVersion = ref<number | null>(null)
const previewFile = ref<(StorageFileDescriptor & { operationsOwnerStageId?: string }) | null>(null)
let previewSequence = 0
const documentAccept = '.doc,.docx,.xls,.xlsx,.pdf,.jpg,.jpeg,.png,.webp,.gif,.tiff,.tif,.bmp,.heic,.heif,.docm,.dot,.dotx,.dotm,.xlsm,.xlsb,.xlt,.xltx,.xltm,.xlw,.pptx,.ppt,.pptm,.pps,.ppsx,.ppsm,.txt,.rtf,.csv,.tsv,.log,.odt,.ods,.odp,.eml,.msg,.mht,.mhtml,.vcf,.ics,.ico,.svg,.zip,.rar,.7z,.tar,.gz,.xml,.json,.edi,.dat,.djvu,.xps,.oxps,.wps,.wks,.wpd,.123,.dbf,.sxw,.sxc,.sxi,.dwg,.dxf,.ai,.eps,.psd,.mp3,.wav,.m4a,.ogg,.mp4,.mov,.avi,.wmv,.mkv'
const uploadableFileName = (name: string) => documentAccept.split(',').includes(name.slice(name.lastIndexOf('.')).toLowerCase()) && name.lastIndexOf('.') > 0
const previewableFileName = (name: string) => /\.(pdf|png|jpe?g|gif|webp)$/i.test(name)
function closeDocumentPreview() { ++previewSequence; previewFile.value = null }
function previewProtectedDocument(row: OperationalDocumentRow) {
  if (!protectedDocumentRows.value.some(r => r.id === row.id && r.storageFileId === row.storageFileId && r.ownerStageId === row.ownerStageId)) return
  closeDocumentPreview()
  previewFile.value = { id: row.storageFileId, fileName: row.fileName, contentType: row.mimeType, operationsOwnerStageId: row.storageOwnerStageId }
}
async function previewLinkedDocument(item: { storageId: string | null; fileName: string }) {
  if (!item.storageId || !linkedCaseDocuments.value.some(entry => entry.item.storageId === item.storageId)) return
  closeDocumentPreview()
  const seq = previewSequence, id = caseId.value, actor = auth.userId
  try {
    const file = await StorageService.getFile(item.storageId)
    if (seq !== previewSequence || id !== caseId.value || actor !== auth.userId) return
    previewFile.value = { id: file.id, fileName: file.originalFileName, contentType: file.contentType, extension: file.extension }
  } catch { if (seq === previewSequence && id === caseId.value) protectedDownloadError.value = 'No se pudo abrir la vista previa autorizada.' }
}
function resetGeneratedFile() {
  if (documentGeneratedUrl.value) URL.revokeObjectURL(documentGeneratedUrl.value)
  documentGeneratedUrl.value = ''; documentGeneratedFile.value = null; documentGeneratedVersion.value = null
}
const documentCatalog = computed(() => protectedDocuments.value?.caseId === caseId.value ? protectedDocuments.value.documentCatalog || [] : [])
const documentDefinition = (code: string) => documentCatalog.value.find(item => item.code === code)
function documentLabel(code: string) {
  return documentDefinition(code)?.label || code
}
// All system-generated catalog types are visible. Generic HTML does not
// constitute an approved document template. Dedicated maritime/road drafts
// remain available in their existing forms; enable other generators only once
// their approved template and renderer are supplied.
const systemGenerationCatalog = computed(() => documentCatalog.value.filter(item => !item.legacy && item.generatedBySystem))
const approvedGenericDraftTypes: readonly string[] = []
const generationOptions = computed(() => systemGenerationCatalog.value
  .filter(item => approvedGenericDraftTypes.includes(item.code) && draftDocumentTypes.some(type => type === item.code) &&
    !(roadDocumentApplicable.value && item.code === 'CARGO_MANIFEST') &&
    protectedDocuments.value?.documentTypes?.includes('GENERATED_' + item.code))
  .map(item => ({ value: item.code, label: item.label })))
const cargoDocumentOpen = ref(false)
const cargoDocumentKind = ref('PACKING_LIST')
const cargoDocumentData = ref<CargoDocumentPreparation | null>(null)
const cargoDocumentHistorical = ref<CargoDocumentEnvelope | null>(null)
const cargoDocumentBusy = ref(false)
const cargoDocumentSaving = ref(false)
const cargoDocumentError = ref('')
let cargoDocumentSequence = 0
let cargoDocumentHistorySequence = 0
let cargoDocumentRequest: { identity: string; id: string } | null = null
const cargoDocumentProjection = computed(() => cargoDocumentHistorical.value?.cargo ?? cargoDocumentData.value?.cargo ?? null)
const cargoDocumentRows = computed(() => cargoDocumentTableRows(cargoDocumentProjection.value))
const cargoDocumentColumns: DhTableColumn<(typeof cargoDocumentRows.value)[number]>[] = [
  { key: 'idtra', group: 'Expediente', label: 'IDTRA' }, { key: 'country', group: 'Expediente', label: 'País' }, { key: 'equipment', group: 'Expediente', label: 'Equipo · marchamo' },
  { key: 'cabys', group: 'Carga', label: 'CABYS' }, { key: 'description', group: 'Carga', label: 'Mercancía' }, { key: 'package', group: 'Carga', label: 'Bulto' },
  { key: 'quantity', group: 'Carga', label: 'Cantidad' }, { key: 'gross', group: 'Medidas', label: 'Bruto KG' }, { key: 'net', group: 'Medidas', label: 'Neto KG' },
  { key: 'volume', group: 'Medidas', label: 'CBM' }, { key: 'dimensions', group: 'Medidas', label: 'Dimensiones' },
]
const cargoDocumentHistoryColumns: DhTableColumn<CargoDocumentHistory>[] = [
  { key: 'versionNumber', group: 'Historial', label: 'Versión' }, { key: 'scopeKey', group: 'Historial', label: 'Alcance' }, { key: 'createdAtUtc', group: 'Registro', label: 'Fecha' }, { key: 'createdBy', group: 'Registro', label: 'Usuario' },
  { key: 'templateVersion', label: 'Plantilla' }, { key: 'potentiallyOutdated', label: 'Datos' }, { key: 'actions', label: '' },
]
async function loadCargoDocument() {
  if (!cargoDocumentOpen.value || cargoDocumentSaving.value) return
  const id = caseId.value, kind = cargoDocumentKind.value, actor = auth.userId, seq = ++cargoDocumentSequence
  const current = () => cargoDocumentOpen.value && seq === cargoDocumentSequence && caseId.value === id && auth.userId === actor && cargoDocumentKind.value === kind
  cargoDocumentBusy.value = true
  cargoDocumentError.value = ''
  try {
    const response = await operationsApi.cargoDocumentPreparation(id, kind)
    if (current()) cargoDocumentData.value = response
  } catch {
    if (current()) { cargoDocumentData.value = null; cargoDocumentHistorical.value = null; cargoDocumentError.value = 'No se pudo preparar la carga documental. Verifique los permisos y el consolidado.' }
  } finally { if (current()) cargoDocumentBusy.value = false }
}
async function viewCargoDocumentSnapshot(snapshotId: string) {
  const id = caseId.value, kind = cargoDocumentKind.value, actor = auth.userId, seq = ++cargoDocumentHistorySequence
  const current = () => cargoDocumentOpen.value && seq === cargoDocumentHistorySequence && id === caseId.value && kind === cargoDocumentKind.value && actor === auth.userId
  try {
    const response = await operationsApi.cargoDocumentSnapshot(id, snapshotId)
    if (current()) cargoDocumentHistorical.value = response
  } catch { if (current()) { cargoDocumentHistorical.value = null; cargoDocumentError.value = 'No se pudo consultar la versión.' } }
}
function closeCargoDocument() {
  cargoDocumentOpen.value = false
  cargoDocumentSequence++; cargoDocumentHistorySequence++
  cargoDocumentData.value = null; cargoDocumentHistorical.value = null; cargoDocumentBusy.value = false
}
async function captureCargoDocument() {
  const data = cargoDocumentData.value
  if (!data?.cargo || !data.fingerprint || cargoDocumentHistorical.value || !canUploadCaseDocuments.value || cargoDocumentBusy.value || cargoDocumentSaving.value) return
  const id = caseId.value, kind = cargoDocumentKind.value, actor = auth.userId
  const identity = [id, kind, data.fingerprint, data.latestVersion].join(':')
  if (cargoDocumentRequest?.identity !== identity) cargoDocumentRequest = { identity, id: crypto.randomUUID() }
  cargoDocumentSaving.value = true
  cargoDocumentError.value = ''
  try {
    await operationsApi.captureCargoDocument(id, { kind, expectedFingerprint: data.fingerprint, expectedVersion: data.latestVersion, requestId: cargoDocumentRequest.id })
    if (id === caseId.value && actor === auth.userId) toast.success('Versión del documento de carga guardada')
  } catch (cause) {
    if (id === caseId.value && actor === auth.userId) {
      cargoDocumentError.value = 'No se pudo guardar; consulte los datos actuales antes de reintentar.'
      toast.backendError(cause, 'No se pudo guardar la versión del documento de carga')
    }
  } finally {
    cargoDocumentSaving.value = false
    if (id === caseId.value && actor === auth.userId && cargoDocumentOpen.value) {
      const error = cargoDocumentError.value
      await loadCargoDocument()
      if (error) cargoDocumentError.value = error
    }
  }
}
watch([caseId, () => auth.userId], closeCargoDocument)
watch([cargoDocumentOpen, cargoDocumentKind], () => {
  cargoDocumentData.value = null; cargoDocumentHistorical.value = null; cargoDocumentHistorySequence++
  if (cargoDocumentOpen.value) void loadCargoDocument()
})
watch(cargoRefreshKey, () => { if (cargoDocumentOpen.value) void loadCargoDocument() })
const canInspectGeneration = computed(() => canUploadCaseDocuments.value && systemGenerationCatalog.value.length > 0)
const canGenerateCaseDocuments = computed(() => canUploadCaseDocuments.value && (auth.hasScope('reports.templates.view') || auth.hasScope('dhole.reports.templates.render-preview')) && generationOptions.value.length > 0)
function generationStatus(code: string) {
  if (generationOptions.value.some(item => item.value === code)) return 'Borrador disponible'
  if (record.value && code === 'RECEIVED_DRAFT_HBL' && houseBillSupportsPreparation(record.value.modalityCode, record.value.openingDataJson, record.value.destinationCountryCode)) return 'Borrador en Documentación'
  if (roadDocumentApplicable.value && ['CARTA_PORTE', 'CARGO_MANIFEST'].includes(code)) return 'Formulario en Documentación'
  return 'Sin plantilla'
}
function openDocumentAction(action: 'upload' | 'generate') {
  if (documentUploadBusy.value || documentGenerateBusy.value || (action === 'generate' && (!canInspectGeneration.value || documentUploadPending.value || documentUploadFiles.value.length))) return
  documentUploadError.value = ''; documentUploadMessage.value = ''; documentGenerateError.value = ''
  if (!documentUploadFiles.value.length && !documentUploadPending.value) { documentUploadedNames.value = []; documentFileProgress.value = new Map() }
  documentAction.value = action
  transitNoticeGeneration.value = false
  if (documentUploadPending.value) { documentUploadOwner.value = documentUploadPending.value.documentDepartmentCode; documentUploadType.value = documentUploadPending.value.documentTypeCode }
  if (!documentUploadPending.value && !documentUploadFiles.value.length) {
    const active = selectedTab.value === 'RESUMEN' ? 'APERTURAS' : selectedTab.value
    const owner = documentSecurityOwners.value.find(x => x.departmentCode === active)
    const stageOwners = active === 'DESTINO' ? documentSecurityOwners.value.filter(owner => destinationCommonRows.value.some(section => section.canEdit && owner.stageId === section.scope.stageId)) : []
    documentUploadOwner.value = active === 'DESTINO' ? (stageOwners.length === 1 ? stageOwners[0]?.departmentCode || '' : '') : owner?.departmentCode || documentSecurityOwners.value[0]?.departmentCode || ''
  }
  if (action === 'generate') { resetGeneratedFile(); documentGenerateType.value = '' }
}
const canOpenTransitNotice = computed(() => canUploadCaseDocuments.value &&
  documentSecurityOwners.value.some(owner => owner.departmentCode === 'TRANSITO') &&
  documentOwnerOptions.value.some(owner => owner.value === 'TRANSITO') &&
  !documentUploadBusy.value && !documentGenerateBusy.value && !documentUploadPending.value && !documentUploadFiles.value.length)
function openTransitNotice(action: 'upload' | 'generate') {
  if (!canOpenTransitNotice.value || (action === 'generate' && (!canGenerateCaseDocuments.value || !generationOptions.value.some(x => x.value === 'ARRIVAL_NOTICE'))) ||
      (action === 'upload' && !documentTypeOptions.value.some(x => x.value === 'ARRIVAL_NOTICE'))) return
  openDocumentAction(action)
  documentUploadOwner.value = 'TRANSITO'
  if (action === 'generate') { transitNoticeGeneration.value = true; documentGenerateType.value = 'ARRIVAL_NOTICE' }
  else documentUploadType.value = 'ARRIVAL_NOTICE'
}
function closeDocumentAction() {
  if (documentUploadBusy.value || documentGenerateBusy.value) return
  if (documentUploadTarget.value && !documentUploadPending.value) {
    documentUploadedNames.value = []; documentFileProgress.value = new Map(); documentUploadTarget.value = null; documentUploadFiles.value = []; documentFileTypes.value = new Map(); documentFileComments.value = new Map(); documentFileNumbers.value = new Map(); documentFileMasters.value = new Map(); documentFileOperations.value = new Map(); documentFileFamilies.value = new Map(); documentUploadComment.value = ''; documentUploadOwner.value = ''; documentUploadType.value = ''
  }
  documentAction.value = null; resetGeneratedFile()
}
async function generateCaseDocument() {
  if (!canGenerateCaseDocuments.value || documentGenerateBusy.value || !generationOptions.value.some(x => x.value === documentGenerateType.value)) return
  const id = caseId.value, actor = auth.userId, type = documentGenerateType.value
  const stillCurrent = () => caseId.value === id && auth.userId === actor
  resetGeneratedFile()
  documentGenerateBusy.value = true; documentGenerateError.value = ''
  try {
    const fresh = await operationsApi.caseDetail(id)
    if (type === 'CARGO_MANIFEST' && supportsRoadDocuments(fresh.modalityCode, fresh.openingDataJson)) throw new Error('El manifiesto terrestre debe utilizar exclusivamente la plantilla DOCX original.')
    const work = await operationsApi.caseWorkspace(id)
    if (!stillCurrent() || fresh.id !== id || work.caseId !== id) return
    const raw = JSON.parse(fresh.openingDataJson || '{}') as Record<string, unknown>
    const data = mergeCommercialOpening(raw, work.commercialData, await sameRevisionCommercialData(work))
    const latest = await operationsApi.caseDetail(id)
    if (!stillCurrent() || latest.id !== id) return
    if (latest.version !== fresh.version) throw new Error('El trámite cambió durante la consulta. Genere nuevamente.')
    const quote = work.quotes.find(x => x.isPrimary)?.quoteNumber || ''
    // Resolve the same persisted CRM IDs for the fresh case; no manual re-entry or stale labels.
    for (const party of originPartyRoles) {
      const ids = hydrateSharedOriginDetails(data).parties[party.key]
      if (!ids.length) continue
      const params = new URLSearchParams({ mode: 'operations', originPartyRole: party.role, selectedPartyIds: ids.join(','), pageSize: '25' })
      const result = await crmRequest<OriginPartyResponse>(crmPath('pricing-client-options') + '?' + params)
      if (result.originPartyRole !== party.role || ids.some(id => !result.items.some(row => row.id === id && row.kind === 'account')))
        throw new Error('No se pudieron verificar los participantes CRM del expediente.')
      data[party.key === 'shippers' ? 'shipperName' : party.key + 'Name'] = ids.map(id => result.items.find(row => row.id === id)?.displayName || '').join(' · ')
    }
    if (!stillCurrent() || (await operationsApi.caseDetail(id)).version !== fresh.version) throw new Error('El trámite cambió durante la consulta. Genere nuevamente.')
    const fields = documentCaseFields(data, fresh, readable(data.clientName) || accountName.value, quote)
    if (openingField('incoterm',data)) { const field = fields.find(x => x.label === 'Incoterm'); if (field) field.value = openingField('incoterm',data) }
    const payload = buildOperationsDocument(documentLabel(type), fields, readable(data.observations))
    const blob = await ReportsService.renderPreview(payload)
    if (!stillCurrent()) return
    if (blob.size < 5 || await blob.slice(0,5).text() !== '%PDF-') throw new Error('Reports no devolvió un PDF válido.')
    if (!stillCurrent()) return
    const name = (fresh.idtra + '-' + type + '.pdf').replace(/[^a-zA-Z0-9_.-]/g, '_')
    documentGeneratedFile.value = new File([blob], name, { type: 'application/pdf' })
    documentGeneratedVersion.value = fresh.version
    documentGeneratedUrl.value = URL.createObjectURL(documentGeneratedFile.value)
  } catch (cause) {
    if (stillCurrent()) documentGenerateError.value = cause instanceof Error ? cause.message : 'No se pudo generar el documento.'
  } finally { if (stillCurrent()) documentGenerateBusy.value = false }
}
async function registerGeneratedDocument() {
  if (!documentGeneratedFile.value || documentUploadBusy.value || documentGenerateBusy.value || !canGenerateCaseDocuments.value || documentUploadFiles.value.length || documentUploadPending.value) return
  const id = caseId.value, actor = auth.userId
  try {
    const fresh = await operationsApi.caseDetail(id)
    if (caseId.value !== id || auth.userId !== actor) return
    if (fresh.version !== documentGeneratedVersion.value) { resetGeneratedFile(); documentGenerateError.value = 'El trámite cambió. Genere el documento nuevamente.'; return }
    const department = generatedDocumentDepartment(documentGenerateType.value, fresh.destinationCountryCode, transitNoticeGeneration.value ? 'TRANSITO' : undefined)
    if (transitNoticeGeneration.value && documentGenerateType.value === 'ARRIVAL_NOTICE' && !documentSecurityOwners.value.some(owner => owner.departmentCode === 'TRANSITO')) throw new Error('Tránsito no tiene una etapa documental autorizada.')
    if (!documentOwnerOptions.value.some(option => option.value === department)) throw new Error('El área documental del destino todavía no está disponible. Actualice el expediente.')
    documentUploadOwner.value = department
    documentUploadType.value = 'GENERATED_' + documentGenerateType.value
    documentUploadComment.value = ''
    documentUploadFiles.value = [documentGeneratedFile.value]
    documentFileTypes.value = new Map(); documentFileComments.value = new Map()
    resetGeneratedFile()
    documentAction.value = 'upload'
    await uploadCaseDocuments()
  } catch { if (caseId.value === id && auth.userId === actor) documentGenerateError.value = 'No se pudo comprobar la versión del trámite.' }
}
watch(documentGenerateType, resetGeneratedFile)
onBeforeUnmount(() => { resetGeneratedFile(); closeDocumentPreview() })

const documentSecurityOwners = computed(() => (protectedDocuments.value?.uploadOwners || [])
  .filter(owner => !selectedRoutingId.value || owner.stageId === selectedRoutingId.value))
const documentUploadOwnerStage = computed(() =>
  documentSecurityOwners.value.find(owner => owner.stageId === documentUploadTarget.value?.ownerStageId)?.stageId ??
  documentSecurityOwners.value.find(owner => owner.departmentCode === documentUploadOwner.value)?.stageId)
const documentOwnerOptions = computed(() => [...new Set(documentSecurityOwners.value.map(owner => owner.departmentCode))].map(code => ({ value: code, label: operationalDepartmentLabel(code) })))
const documentTypeOptions = computed(() => (protectedDocuments.value?.documentTypes || []).filter(type => documentDefinition(type) && !documentDefinition(type)?.legacy).map(type => ({
  value: type, label: documentLabel(type),
})))
const canUploadCaseDocuments = computed(() => record.value?.status !== 'CANCELLED' && protectedDocuments.value?.caseId === caseId.value &&
  protectedDocuments.value?.enabled === true && documentSecurityOwners.value.length > 0 && documentOwnerOptions.value.length > 0 && documentTypeOptions.value.length > 0)
const ownHblVisible = computed(() => {
  if (selectedTab.value !== 'DOCUMENTACION' || !record.value || !canUploadCaseDocuments.value) return false
  return houseBillSupportsPreparation(record.value.modalityCode, record.value.openingDataJson, record.value.destinationCountryCode)
})
const ownHbl = ref<HouseBillSnapshot | null>(null)
const ownHblForm = ref<HouseBillDocumentInputs | null>(null)
const ownHblBase = ref('')
const ownHblLoading = ref(false)
const ownHblSaving = ref(false)
const ownHblPreviewBusy = ref<'docx' | 'pdf' | null>(null)
const ownHblStale = ref(false)
const ownHblError = ref('')
const ownHblMessage = ref('')
const ownHblDirty = computed(() => !!ownHblForm.value && JSON.stringify(ownHblForm.value) !== ownHblBase.value)
const ownHblDisabled = computed(() => !ownHbl.value?.canEdit || ownHblLoading.value || ownHblSaving.value || !!ownHblPreviewBusy.value || ownHblStale.value)
const documentCurrencyOptions = ['USD','CRC','EUR','PAB','GTQ','HNL','NIO','SVC'].map(value => ({ value, label: value }))
const ownHblThcCurrencyOptions = computed(() => {
  const value = ownHblForm.value?.thcCurrency || ownHbl.value?.draft.currency
  return value && !documentCurrencyOptions.some(option => option.value === value)
    ? [...documentCurrencyOptions, { value, label: value }] : documentCurrencyOptions
})
function setOwnHblThc(checked: boolean) {
  if (!ownHblForm.value) return
  ownHblForm.value.includeThc = checked
  if (checked && !ownHblForm.value.thcCurrency) ownHblForm.value.thcCurrency = ownHbl.value?.draft.currency ?? null
}
const ownHblInputFields = [
  { key: 'forwardingAgent', label: 'Forwarding agent' },
  { key: 'deliveryAgent', label: 'Delivery agent' },
  { key: 'initialCarriage', label: 'Initial carriage' },
  { key: 'freightPayableAt', label: 'Freight payable at' },
  { key: 'movementType', label: 'Movement type' },
] as const
let ownHblSequence = 0
function resetOwnHbl() {
  ++ownHblSequence
  ownHbl.value = null; ownHblForm.value = null; ownHblBase.value = ''
  ownHblLoading.value = false; ownHblSaving.value = false; ownHblStale.value = false; ownHblPreviewBusy.value = null
  ownHblError.value = ''; ownHblMessage.value = ''
}
async function loadOwnHbl(force = false) {
  if (!ownHblVisible.value || !record.value || ownHblSaving.value || ownHblPreviewBusy.value) return
  if (ownHblDirty.value && !force) {
    if (ownHbl.value?.caseVersion !== record.value.version) ownHblStale.value = true
    return
  }
  const seq = ++ownHblSequence
  const id = caseId.value, actor = auth.userId, version = record.value.version
  const current = () => ownHblSequence === seq && ownHblVisible.value && caseId.value === id && auth.userId === actor && record.value?.version === version
  ownHblLoading.value = true; ownHblError.value = ''
  try {
    const next = await operationsApi.ownHblPreparation(id)
    if (!current()) return
    if (next.caseId !== id || next.caseVersion !== version || !next.draft || !next.totals || !next.inputs) throw new Error('La versión del expediente cambió o el servicio de borradores no está disponible.')
    ownHbl.value = next
    ownHblForm.value = { ...next.inputs }
    ownHblBase.value = JSON.stringify(ownHblForm.value)
    ownHblStale.value = false
  } catch (cause) {
    if (current()) {
      ownHblStale.value = true
      ownHblError.value = cause instanceof Error ? cause.message : 'No se pudieron consultar los datos del BL.'
    }
  } finally { if (ownHblSequence === seq) ownHblLoading.value = false }
}
async function saveOwnHbl() {
  const form = ownHblForm.value, snapshot = ownHbl.value
  if (!form || !snapshot || ownHblDisabled.value || ownHblPreviewBusy.value || (!ownHblDirty.value && snapshot.draftVersion > 0)) return
  const id = caseId.value, actor = auth.userId, seq = ++ownHblSequence
  const current = () => seq === ownHblSequence && id === caseId.value && actor === auth.userId
  const inputs = { ...form }
  if (ownHblInputFields.some(({key}) => (inputs[key]?.length ?? 0) > 1000)) {
    ownHblError.value = 'Los campos documentales admiten hasta 1000 caracteres.'
    return
  }
  if (inputs.includeThc && inputs.thcAmount != null &&
    (!Number.isFinite(inputs.thcAmount) || inputs.thcAmount < 0 || inputs.thcAmount > 1000000000 ||
     Math.abs(Math.round(inputs.thcAmount * 100) - inputs.thcAmount * 100) > 0.000001 ||
     !/^[A-Z]{3}$/.test(inputs.thcCurrency || ''))) {
    ownHblError.value = 'THC/D: indique una moneda y un importe válido con hasta dos decimales.'
    return
  }
  ownHblSaving.value = true; ownHblError.value = ''; ownHblMessage.value = ''
  try {
    const saved = await operationsApi.saveOwnHblDraft(id, {
      expectedCaseVersion: snapshot.caseVersion, expectedDraftVersion: snapshot.draftVersion, inputs
    })
    if (!current()) return
    if (saved.caseId !== id) throw new Error('Respuesta de otro expediente.')
    ownHblBase.value = JSON.stringify(form)
    ownHblStale.value = true
    ownHblMessage.value = 'Borrador guardado.'
    toast.success(toastText('actions.transportDocumentSaved'))
    await load(true)
  } catch (cause) {
    if (current()) {
      toast.backendError(cause, undefined, toastText('actions.transportDocumentFailed'))
      ownHblError.value = cause instanceof Error ? cause.message : 'No se pudo guardar el borrador.'
      ownHblStale.value = true
    }
  } finally {
    if (current()) {
      ownHblSaving.value = false
      if (!ownHblDirty.value) void loadOwnHbl()
    }
  }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], resetOwnHbl)
watch([ownHblVisible, caseId, () => record.value?.version, () => auth.userId], () => { void loadOwnHbl() }, { immediate: true })
onBeforeUnmount(resetOwnHbl)
const ownHblCanDownload = computed(() => ownHblVisible.value && !ownHblLoading.value && !ownHblSaving.value &&
  !ownHblPreviewBusy.value && ownHbl.value?.caseVersion === record.value?.version &&
  houseBillCanPreview(ownHbl.value, ownHblDirty.value, ownHblStale.value))
async function downloadOwnHbl(format: 'docx' | 'pdf') {
  const snapshot = ownHbl.value
  if (!snapshot || !ownHblCanDownload.value) return
  const id = caseId.value, actor = auth.userId, seq = ownHblSequence
  const idtra = record.value?.idtra || id
  const current = () => seq === ownHblSequence && id === caseId.value && actor === auth.userId &&
    ownHblVisible.value && ownHbl.value?.draftVersion === snapshot.draftVersion &&
    record.value?.version === snapshot.caseVersion && !ownHblDirty.value
  ownHblPreviewBusy.value = format; ownHblError.value = ''; ownHblMessage.value = ''
  try {
    const blob = await operationsApi.downloadOwnHblDraft(id, snapshot.caseVersion, snapshot.draftVersion, format)
    if (!current()) return
    if (!blob.size || !blob.type.startsWith(format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      throw new Error('El servidor no devolvió un documento válido.')
    const url = URL.createObjectURL(blob)
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = 'BORRADOR-HBL-' + idtra.replace(/[^a-zA-Z0-9_.-]/g, '_') + '-v' + snapshot.draftVersion + '.' + format
      document.body.appendChild(link)
      try { link.click() } finally { link.remove() }
      toast.success(toastText('actions.documentDownload'))
      ownHblMessage.value = 'Borrador generado. No es un BL emitido.'
    } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000) }
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) toast.backendError(cause, undefined, toastText('actions.documentDownloadFailed'))
    if (current()) {
      const code = cause instanceof ApiError ? cause.code : ''
      ownHblError.value = code === 'OPERATIONS_HBL_PREVIEW_LAYOUT_OR_DATA' ? 'Revise los datos: uno o más campos no caben en la plantilla original.' :
        code === 'OPERATIONS_HBL_DRAFT_VERSION_CONFLICT' ? 'El expediente cambió. Actualice el borrador.' :
        code === 'OPERATIONS_HBL_PDF_UNAVAILABLE' ? 'El conversor PDF no está disponible. Puede descargar Word.' :
        cause instanceof Error ? cause.message : 'No se pudo generar el borrador.'
    }
  } finally {
    if (seq === ownHblSequence) {
      ownHblPreviewBusy.value = null
      if (record.value?.version !== snapshot.caseVersion) void loadOwnHbl()
    }
  }
}
const ownHblPartyRows = computed(() => {
  const draft = ownHbl.value?.draft
  return draft ? [
    { label: 'Shipper / Exporter', party: draft.shipper },
    { label: 'Consignee', party: draft.consignee },
    { label: 'Notify Party', party: draft.notifyParty },
  ] : []
})
const ownHblHeaderRows = computed(() => {
  const d = ownHbl.value?.draft
  return d ? [
    { label: 'Booking no. (IDTRA)', value: d.bookingNumber }, { label: 'Bill of lading no. (GCF)', value: d.billNumber }, { label: 'Export references (PO / factura)', value: d.exportReferences },
    { label: 'Point and country of origin (POL)', value: d.originCountry }, { label: 'Buque', value: d.vessel },
    { label: 'Viaje', value: d.voyage }, { label: 'Port of loading', value: d.portOfLoading },
    { label: 'Port of discharge (POE)', value: d.portOfDischarge }, { label: 'Place of delivery by carrier (POD)', value: d.placeOfDelivery },
    { label: 'Mode of initial carriage', value: d.initialCarriage }, { label: 'Place of initial receipt', value: d.placeOfReceipt },
    { label: 'Type of movement', value: d.movementType }, { label: 'Freight payable at', value: d.freightPayableAt },
    { label: 'Freight payment', value: d.freightPayment?.toUpperCase() },
    { label: 'Forwarding agent / FMC no.', value: d.forwardingAgent }, { label: 'For delivery of goods please present documents to', value: d.deliveryAgent },
  ] : []
})
const ownHblColumns: DhTableColumn<HouseBillCargoLine>[] = [
  { key: 'containerNumber', label: 'Contenedor' }, { key: 'sealNumber', label: 'Marchamo' },
  { key: 'packages', label: 'Bultos' }, { key: 'description', label: 'Descripción' },
  { key: 'grossWeightKg', label: 'Peso bruto (kg)' }, { key: 'measurementCbm', label: 'Volumen (CBM)' },
]
const originDepartureDate = ref('')
const originDepartureEventId = ref('')
const originDepartureBusy = ref(false)
const originDepartureError = ref('')
const originDepartureLabel = computed(() => originMaritimeBento.value ? 'zarpe' : originAirBento.value ? 'salida del vuelo' : originLtlBento.value ? 'salida del consolidado' : 'salida del furgón')
const canRecordOriginDeparture = computed(() => originBento.value && !!origin.value && ['READY','IN_PROGRESS'].includes(origin.value.stage.status) && origin.value.canConfirmDeparture === true && !origin.value.progress?.actualDepartureAtUtc)
const originDepartureCanSubmit = computed(() => canRecordOriginDeparture.value && !originPlanningDirty.value && !weightDirty.value && !originPlanningSaving.value && !originDepartureBusy.value && /^\d{4}-\d{2}-\d{2}$/.test(originDepartureDate.value) && Number.isFinite(Date.parse(originDepartureDate.value + 'T00:00:00-06:00')) && Date.parse(originDepartureDate.value + 'T00:00:00-06:00') <= Date.now())
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => { originDepartureDate.value = ''; originDepartureEventId.value = ''; originDepartureError.value = ''; originDepartureBusy.value = false })
watch(originDepartureDate, () => { originDepartureEventId.value = ''; originDepartureError.value = '' })
async function confirmOriginDeparture() {
  if (!originDepartureCanSubmit.value || !origin.value || !record.value) return
  const id = record.value.id, actor = auth.userId
  originDepartureBusy.value = true; originDepartureError.value = ''
  originDepartureEventId.value ||= crypto.randomUUID()
  const stage = selectedOriginStageId.value
  const request = { expectedVersion: origin.value.progress?.version ?? 0, eventId: originDepartureEventId.value,
    actualDepartureDate: originDepartureDate.value, actualDepartureAtUtc: originDepartureDate.value + 'T00:00:00-06:00' }
  try {
    try {
      await operationsApi.confirmOriginDeparture(id, request, stage)
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 409) throw cause
      const current = await operationsApi.caseOriginProgress(id, stage)
      if (caseId.value !== id || auth.userId !== actor || selectedOriginStageId.value !== stage) return
      origin.value = current
      if (cause.code !== 'ORIGIN_VERSION_CONFLICT' || !current.canConfirmDeparture ||
          current.progress?.actualDepartureAtUtc || !['READY', 'IN_PROGRESS'].includes(current.stage.status) ||
          !current.progress || current.progress.version === request.expectedVersion) throw cause
      await operationsApi.confirmOriginDeparture(id, { ...request, expectedVersion: current.progress.version }, stage)
    }
    if (caseId.value !== id || auth.userId !== actor) return
    originDepartureDate.value = ''; originDepartureEventId.value = ''
    await load(true)
    if (caseId.value === id && auth.userId === actor) message.value = 'Salida confirmada. El trámite continúa según su ruta operativa.'
    if (caseId.value === id && auth.userId === actor) toast.success('Zarpe confirmado.')
  } catch (cause) {
    if (caseId.value !== id || auth.userId !== actor) return
    const code = cause instanceof ApiError ? cause.code : ''
    originDepartureError.value = code === 'DEPARTURE_ALREADY_CONFIRMED' ? 'Otro operador ya confirmó la salida. La fecha que ingresaste se conservó.' :
      code === 'ORIGIN_VERSION_CONFLICT' ? 'El trámite volvió a cambiar. La fecha que ingresaste se conservó.' :
      code === 'DEPARTURE_DATE_INVALID' ? 'Selecciona una fecha de salida válida, no futura.' : code === 'OPERATIONS_STAGE_CHECKLIST_INCOMPLETE' ? 'Hay requisitos operativos pendientes. Revísalos antes de confirmar la salida.' : code === 'OPERATIONS_BOOKING_REQUIRED' ? 'Completa primero el booking.' : cause instanceof Error ? cause.message : 'No se pudo confirmar la salida.'
    toast.error('No se pudo confirmar el zarpe.', originDepartureError.value)
  } finally { if (caseId.value === id && auth.userId === actor) originDepartureBusy.value = false }
}
const linkedCaseDocuments = computed(() => {
  const seen = new Set([...protectedDocumentRows.value.map(row => row.storageFileId), ...(protectedDocuments.value?.registeredStorageIds || [])].map(id => id.toLowerCase()))
  return [...quoteDocuments.value.map(item => ({ item, source: 'QUO' as const })),
    ...openingDocuments.value.map(item => ({ item, source: 'Apertura' as const }))].filter(({ item }) => {
    const key = (item.storageId || item.id).toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
})
function queueCaseDocuments(files: File[]) {
  if (documentUploadBusy.value || documentUploadPending.value) return
  documentUploadError.value = ''
  documentUploadMessage.value = ''
  const next = [...documentUploadFiles.value, ...files]
  if (documentUploadTarget.value && next.length !== 1) { documentUploadError.value = 'Seleccione un único archivo para la nueva versión.'; return }
  if (next.some(file => !uploadableFileName(file.name))) {
    documentUploadError.value = 'Seleccione un formato documental admitido. Los archivos sin visor se podrán descargar.'
    return
  }
  for (const file of files) {
    if (documentUploadType.value) documentFileTypes.value.set(file, documentUploadType.value)
  }
  documentUploadFiles.value = next
}
function removeQueuedDocument(file: File) {
  documentUploadFiles.value = documentUploadFiles.value.filter(item => item !== file)
  documentFileTypes.value.delete(file)
  documentFileOperations.value.delete(file)
  documentFileFamilies.value.delete(file)
  documentFileComments.value.delete(file)
  documentFileNumbers.value.delete(file)
  documentFileMasters.value.delete(file)
  documentFileProgress.value.delete(file)
}
async function uploadCaseDocuments() {
  if (documentUploadBusy.value || documentUploadFormInvalid.value) return
  const id = caseId.value, actor = auth.userId
  const current = () => caseId.value === id && auth.userId === actor
  const documentDepartmentCode = documentUploadPending.value?.documentDepartmentCode || documentUploadOwner.value
  const ownerStageId = documentUploadPending.value?.ownerStageId || documentUploadOwnerStage.value
  if (!ownerStageId || !protectedDocuments.value?.uploadOwners?.some(x => x.stageId === ownerStageId) || (!documentUploadPending.value && documentUploadFiles.value.some(file => !documentTypeOptions.value.some(x => x.value === documentFileType(file))))) {
    documentUploadError.value = 'Seleccione un área autorizada y el tipo de documento.'
    return
  }
  if (!documentUploadPending.value && documentUploadFiles.value.some(file => requiredNumberField(file) && !documentFileNumber(file).trim())) { documentUploadError.value = 'Ingrese el número del documento o factura.'; return }
  if (!documentUploadPending.value && documentUploadFiles.value.some(file => documentFileType(file) === 'IMAGES' && !/\.(jpe?g|png|webp|gif|tiff?|bmp|heic|heif)$/i.test(file.name))) {
    documentUploadError.value = 'El tipo Imágenes solo admite archivos de imagen.'
    return
  }
  documentUploadBusy.value = true
  documentUploadCompleted.value = documentUploadedNames.value.length
  documentUploadTotal.value = documentUploadCompleted.value + Math.max(documentUploadFiles.value.length, documentUploadPending.value ? 1 : 0)
  for (const file of documentUploadFiles.value) documentFileProgress.value.set(file, 'Pendiente')
  documentUploadError.value = ''
  documentUploadMessage.value = ''
  const notice = toast.loading(toastText('actions.documentsUploading'))
  let registered = 0, versionsRegistered = 0
  try {
    while (current() && (documentUploadFiles.value.length || documentUploadPending.value)) {
      if (!documentUploadPending.value) {
        const file = documentUploadFiles.value[0]
        if (!file) break
        documentFileProgress.value.set(file, 'Cargando')
        const documentTypeCode = documentFileType(file)
        const operation = documentFileOperation(file)
        const family = documentFileFamily(file)
        if (operation === 'NEW_VERSION' && !family) throw new Error('Seleccione el documento maestro vigente.')
        const fields = { ownerStageId, documentTypeCode, documentDepartmentCode, operation, fileName: file.name,
          comment: documentFileComment(file) || null, documentNumber: documentFileNumber(file).trim() || null,
          masterDocumentId: family?.value || documentFileMaster(file) || null, expectedLatestVersionId: family?.version.id }
        const uploaded = await StorageService.uploadProtectedOperationsDocument(ownerStageId, file)
        const pending = { ...fields, storageFileId: uploaded.id }
        persistDocumentRegistration(id, actor, pending)
        if (!current()) return
        documentUploadPending.value = pending
      }
      const registeringFile = documentUploadFiles.value[0]
      if (registeringFile) documentFileProgress.value.set(registeringFile, 'Registrando')
      const pending = documentUploadPending.value
      const expectedVersion = protectedDocuments.value?.caseVersion ?? record.value?.version
      if (!pending || !expectedVersion) return
      await operationsApi.registerCaseDocument(id, { ...pending, expectedVersion })
      persistDocumentRegistration(id, actor, null)
      if (!current()) return
      documentUploadPending.value = null
      const completedFile = documentUploadFiles.value[0]
      documentUploadedNames.value.push(completedFile?.name || pending.fileName || 'Archivo recuperado')
      if (completedFile) removeQueuedDocument(completedFile)
      registered++
      if (pending.operation === 'NEW_VERSION' || pending.documentId) versionsRegistered++
      documentUploadCompleted.value = documentUploadedNames.value.length
      await refreshDocumentProjection()
    }
    if (current() && registered) {
      const title = registered === 1 ? (versionsRegistered ? 'Nueva versión registrada correctamente.' : 'Documento registrado correctamente.') :
        toastText('actions.documentsCount', { count: registered })
      toast.update(notice, { type: 'success', title })
      documentAction.value = null; documentUploadComment.value = ''; documentUploadTarget.value = null
    }
  } catch (cause) {
    if (!current()) return
    if (documentUploadFiles.value[0]) documentFileProgress.value.set(documentUploadFiles.value[0], 'Error')
    const pending = documentUploadPending.value
    documentUploadError.value = pending ? 'El archivo ya se cargó. Reintente registrar su asociación sin volver a subirlo.' :
      'Revise los datos del documento antes de reintentar la carga.'
    const feedback = documentMutationFeedback(cause, toastText('actions.documentUploadFailed'))
    toast.update(notice, { type: 'error', title: feedback.title, message: feedback.message, traceId: feedback.traceId })
    if (feedback.conflict || feedback.chooseFamily) await refreshDocumentProjection()
    if (current() && pending && (feedback.chooseFamily || feedback.code === 'OPERATIONS_DOCUMENT_VERSION_CONFLICT' && (pending.operation === 'NEW_VERSION' || pending.documentId))) {
      const next = { ...pending, needsFamily: true }
      documentUploadPending.value = next
      persistDocumentRegistration(id, actor, next)
    }
  } finally {
    if (!current() || toast.items.some(item => item.id === notice && item.type === 'loading')) toast.dismiss(notice)
    if (current()) {
      documentUploadBusy.value = false
      if (registered) await refreshDocumentProjection(true)
    }
  }
}
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => {
  documentUploadedNames.value = []; documentFileProgress.value = new Map(); documentUploadOwner.value = ''; documentUploadType.value = ''; documentUploadFiles.value = []; documentFileTypes.value = new Map(); documentFileComments.value = new Map(); documentFileNumbers.value = new Map(); documentFileMasters.value = new Map(); documentFileOperations.value = new Map(); documentFileFamilies.value = new Map(); documentUploadComment.value = ''
  documentUploadPending.value = recoverDocumentRegistration(caseId.value, auth.userId); documentUploadTarget.value = null; documentUploadBusy.value = false; documentRemovalTarget.value = null; openingRemovalTarget.value = null; documentHistoryTarget.value = null; masterLinkTarget.value = null; documentRemovalReason.value = ''
  documentUploadError.value = ''; documentUploadMessage.value = ''
  documentAction.value = null; documentSearch.value = ''; documentTypeFilter.value = 'ALL'; documentGenerateType.value = ''
  documentGenerateError.value = ''; documentGenerateBusy.value = false
  resetGeneratedFile(); closeDocumentPreview()
})
const protectedDocumentRows = computed(() => operationalDocumentRows(protectedDocuments.value, caseId.value))
const masterDocumentOptions = computed(() => protectedDocumentRows.value.filter(row => documentDefinition(row.documentTypeCode)?.classification === 'MASTER' && isLatestDocumentVersion(row)).map(row => ({value: row.documentId, label: [row.documentNumber, documentLabel(row.documentTypeCode), row.fileName].filter(Boolean).join(' · ')})))
const isLatestDocumentVersion = (row: OperationalDocumentRow) => isLatestOperationalDocumentVersion(protectedDocuments.value, caseId.value, row)
const previewImageRows = computed(() => protectedDocumentRows.value.filter(row => row.documentTypeCode === 'IMAGES' && isLatestDocumentVersion(row)))
const previewImageIndex = computed(() => previewImageRows.value.findIndex(row => row.storageFileId === previewFile.value?.id && row.storageOwnerStageId === previewFile.value?.operationsOwnerStageId))
function navigatePreviewImage(delta: number) {
  if (previewImageIndex.value < 0) return
  const target = previewImageRows.value[previewImageIndex.value + delta]
  if (target) previewProtectedDocument(target)
}
const canReplaceDocument = (row: OperationalDocumentRow) => row.canReplace && documentDefinition(row.documentTypeCode)?.versioned === true && row.documentStatus !== 'REMOVED' && canUploadCaseDocuments.value && isLatestDocumentVersion(row) &&
  !documentUploadBusy.value && !documentGenerateBusy.value && !documentUploadPending.value && !documentUploadFiles.value.length
function openDocumentReplacement(row: OperationalDocumentRow) {
  if (!canReplaceDocument(row)) return
  openDocumentAction('upload')
  documentUploadTarget.value = row
  documentUploadOwner.value = protectedDocuments.value?.items.find(doc => doc.id === row.documentId)?.departmentCode || row.departmentCode
  documentUploadType.value = row.documentTypeCode
  documentUploadComment.value = ''
}
const canRemoveDocument = (row: OperationalDocumentRow) => row.canRemove === true && row.documentStatus !== 'REMOVED' && isLatestDocumentVersion(row) && !documentRemovalBusy.value
const canRemoveDocumentVersion = (row: OperationalDocumentRow) => row.canRemoveVersion && !documentRemovalBusy.value && protectedDocumentRows.value.some(item => item.id === row.id && item.documentId === row.documentId && item.canRemoveVersion)
function openDocumentRemoval(row: OperationalDocumentRow, mode: 'document' | 'version' = 'document') {
  if (!(mode === 'version' ? canRemoveDocumentVersion(row) : canRemoveDocument(row))) return
  documentRemovalMode.value = mode
  documentRemovalTarget.value = row; documentRemovalReason.value = ''; protectedDownloadError.value = ''
}
function canRemoveOpeningDocument(entry: { source: string; item: { storageId: string | null } } | null) {
  return entry?.source === 'Apertura' && !!entry.item.storageId &&
    protectedDocuments.value?.caseId === caseId.value &&
    protectedDocuments.value.removableOpeningStorageIds?.includes(entry.item.storageId) === true && !documentRemovalBusy.value
}
function documentMutationFeedback(cause: unknown, fallback: string) {
  const code = cause instanceof ApiError ? cause.code : undefined
  const base = normalizeToastError(cause, fallback)
  const conflict = code === 'OPERATIONS_DOCUMENT_VERSION_CONFLICT' || code === 'OPERATIONS_CASE_VERSION_CONFLICT'
  const ambiguous = code === 'OPERATIONS_DOCUMENT_AMBIGUOUS'
  const chooseFamily = ambiguous || code === 'OPERATIONS_DOCUMENT_REMOVED' || code === 'OPERATIONS_DOCUMENT_NOT_FOUND'
  const title = ambiguous ? 'Seleccione el documento que desea actualizar' : conflict ? 'El documento fue actualizado' : fallback
  const message = ambiguous ? 'Existen varios documentos de este tipo. Seleccione a cuál desea agregar la nueva versión.' :
    conflict ? 'Se recuperarán los datos vigentes para que pueda continuar con la operación.' :
    code === 'OPERATIONS_DOCUMENT_REMOVED' ? 'El documento seleccionado ya fue eliminado.' :
    code === 'OPERATIONS_DOCUMENT_NOT_FOUND' ? 'El documento seleccionado ya no está disponible.' :
    code === 'OPERATIONS_DOCUMENT_ALREADY_REGISTERED' ? 'El archivo ya está asociado a un registro documental.' :
    cause instanceof ApiError && cause.status === 409 ? 'Revise los datos documentales antes de reintentar.' : base.message
  return { ...base, code, title, message, conflict, chooseFamily }
}
async function removeCaseDocument() {
  if (openingRemovalTarget.value) {
    const target = openingRemovalTarget.value, id = caseId.value, actor = auth.userId
    const version = protectedDocuments.value?.caseVersion
    if (!version || documentRemovalBusy.value || !protectedDocuments.value?.removableOpeningStorageIds?.includes(target.id)) return
    documentRemovalBusy.value = true
    try {
      await operationsApi.reviewCaseDocument(id, target.id, { expectedVersion: version, decision: 'REMOVED', reason: documentRemovalReason.value.trim() || 'Eliminación confirmada por el usuario' })
      if (id !== caseId.value || actor !== auth.userId) return
      openingRemovalTarget.value = null
      toast.success('Documento eliminado correctamente.')
      await refreshDocumentProjection(true)
    } catch (cause) {
      if (id === caseId.value && actor === auth.userId) {
        const feedback = documentMutationFeedback(cause, toastText('actions.openingReferenceRemoveFailed'))
        protectedDownloadError.value = feedback.message
        toast.error(feedback.title, feedback.message)
        if (feedback.conflict) await refreshDocumentProjection()
      }
    } finally { documentRemovalBusy.value = false }
    return
  }
  const row = documentRemovalTarget.value
  const reason = documentRemovalReason.value.trim() || 'Eliminación confirmada por el usuario'
  if (!row || documentRemovalBusy.value || reason.length > 500) return
  const removingVersion = documentRemovalMode.value === 'version'
  const available = protectedDocumentRows.value.find(item => item.documentId === row.documentId &&
    (removingVersion ? item.id === row.id && item.canRemoveVersion : canRemoveDocument(item)))
  if (!available) {
    protectedDownloadError.value = 'El documento ya no está disponible para eliminar.'
    return
  }
  const id = caseId.value, actor = auth.userId
  documentRemovalBusy.value = true
  try {
    if (removingVersion)
      await operationsApi.removeCaseDocumentVersion(id, row.documentId, row.id, { expectedVersion: row.documentVersion, reason })
    else await operationsApi.reviewCaseDocument(id, row.documentId, { expectedVersion: row.documentVersion, decision: 'REMOVED', reason })
    if (caseId.value !== id || auth.userId !== actor) return
    toast.success(removingVersion ? 'Versión eliminada correctamente.' : 'Documento eliminado correctamente.')
    documentRemovalTarget.value = null
    await refreshDocumentProjection(true)
    if (documentHistoryTarget.value && !documentHistoryVersions.value.length) documentHistoryTarget.value = null
  } catch (cause) {
    if (caseId.value === id && auth.userId === actor) {
      const feedback = documentMutationFeedback(cause, toastText('actions.documentRemoveFailed'))
      protectedDownloadError.value = feedback.message
      toast.error(feedback.title, feedback.message)
      if (feedback.conflict) {
        await refreshDocumentProjection()
        if (caseId.value === id && auth.userId === actor && documentRemovalTarget.value?.id === row.id)
          documentRemovalTarget.value = protectedDocumentRows.value.find(item => item.documentId === row.documentId &&
            (removingVersion ? item.id === row.id : isLatestDocumentVersion(item))) ?? null
      }
    }
  } finally { documentRemovalBusy.value = false }
}
let documentProjectionSequence = 0
async function refreshDocumentProjection(refreshCase = false) {
  const id = caseId.value, actor = auth.userId, seq = ++documentProjectionSequence
  const current = () => seq === documentProjectionSequence && id === caseId.value && actor === auth.userId
  await Promise.all([
    operationsApi.caseDocumentsV2(id).then(documents => {
      if (!current() || documents.caseId !== id) return
      protectedDocuments.value = documents
      protectedDocumentsError.value = false
    }).catch(() => {
      if (current()) { protectedDocuments.value = null; protectedDocumentsError.value = true }
    }),
    operationsApi.collaboration(id).then(snapshot => {
      if (current() && snapshot.caseId === id) collaboration.value = snapshot
    }).catch(() => {}),
  ])
  if (!refreshCase || !current()) return
  if (routingViewAllowed.value) void routing.refresh()
  if (documentationEditing.value) {
    await refreshDocumentationDraft().catch(() => {})
  } else if (originEditing.value) {
    await refreshOriginSnapshot()
  } else if (!editing.value && !commonDraft.value && !destinationDraft.value && !transitFormOpen.value && !legDirty.value && !standardHubDraft.value) {
    const detail = await operationsApi.caseDetail(id).catch(() => null)
    if (current() && detail?.id === id && detail.version >= (record.value?.version ?? 0) &&
        !editing.value && !originEditing.value && !documentationEditing.value && !commonDraft.value &&
        !destinationDraft.value && !transitFormOpen.value && !legDirty.value && !standardHubDraft.value)
      record.value = detail
  }
}
watch(protectedDocumentRows, rows => {
  if (previewFile.value?.operationsOwnerStageId && !rows.some(row => row.storageFileId === previewFile.value?.id &&
    row.storageOwnerStageId === previewFile.value?.operationsOwnerStageId)) closeDocumentPreview()
})
const currentRegistryDocuments = computed(() => currentDocumentRegistryRows(protectedDocuments.value, caseId.value, protectedDocumentRows.value))
const unifiedRegistryRows = computed(() => selectedRoutingId.value
  ? unifiedDocumentRows(currentRegistryDocuments.value.filter(row => row.ownerStageId === selectedRoutingId.value), [], documentLabel)
  : unifiedDocumentRows(currentRegistryDocuments.value, linkedCaseDocuments.value, documentLabel))
const documentFilterOptions = computed(() => {
  const types = new Set(unifiedRegistryRows.value.map(row => row.type))
  return [{ value: 'ALL', label: 'Todos los tipos' }, ...[...types].sort((a,b) => a.localeCompare(b,'es')).map(label => ({ value: label, label }))]
})
const filteredRegistryRows = computed(() => filterDocumentRegistry(unifiedRegistryRows.value, documentTypeFilter.value, documentSearch.value, protectedDocumentRows.value))
const registryHasRows = computed(() => unifiedRegistryRows.value.length > 0)
const documentPage = ref(1)
const documentPageSize = ref(10)
const pagedRegistryRows = computed(() => filteredRegistryRows.value.slice((documentPage.value - 1) * documentPageSize.value, documentPage.value * documentPageSize.value))
watch([documentSearch, documentTypeFilter, documentPageSize, caseId], () => { documentPage.value = 1 })
watch(filteredRegistryRows, rows => { documentPage.value = Math.min(documentPage.value, Math.max(1, Math.ceil(rows.length / documentPageSize.value))) })
const documentHistoryVersions = computed(() => protectedDocumentRows.value.filter(row => row.documentId === documentHistoryTarget.value?.documentId && row.ownerStageId === documentHistoryTarget.value?.ownerStageId).sort((a,b) => b.versionNumber - a.versionNumber))
function documentIsVersioned(row: OperationalDocumentRow) { return documentDefinition(row.documentTypeCode)?.versioned === true }
const inheritedDocumentationFields = computed(() => {
  const data = openingData.value
  const field = (key: string) => openingField(key, data)
  const measurement = (valueKey: string, unitKey: string) => field(valueKey) ? [field(valueKey),field(unitKey)].filter(Boolean).join(' ') : ''
  return [
    { label: 'IDTRA', value: record.value?.idtra || '' },
    { label: 'Cuenta', value: accountName.value || readable(data.clientName) },
    { label: 'Modalidad', value: field('shipmentType') || record.value?.modalityCode || '' },
    { label: 'Booking', value: field('bookingNumber') },
    ...originPartyRoles.map(party => ({ label: party.label, value: originPartyLabel(party.key) })),
    { label: 'Descripción de carga', value: field('cargoDescription') },
    { label: 'Peso', value: measurement('actualWeightValue','actualWeightUnit') || measurement('estimatedWeightValue','estimatedWeightUnit') },
    { label: 'Volumen', value: measurement('volumeValue','volumeUnit') },
    { label: 'Bultos', value: field('packageCount') },
  ]
})
// Shared read projection; edit commands remain owned by their source stage.
const sharedStageRouteFields = computed(() => {
  const fields = [...originRouteFields.value, ...inheritedDocumentationFields.value,
    { label: 'País de destino', value: record.value?.destinationCountryCode ? destinationCountryName(record.value.destinationCountryCode) : '' }]
  return fields.filter((field, index) => fields.findIndex(item => item.label === field.label) === index)
})
const protectedDocumentColumns: DhTableColumn<DocumentRegistryRow>[] = [
  { key: 'fileName', group: 'Documento', label: 'Documento', width: '35%' }, { key: 'area', group: 'Documento', label: 'Área', width: '15%' },
  { key: 'version', group: 'Documento', label: 'Versión', align: 'center' }, { key: 'uploadedBy', group: 'Carga documental', label: 'Subido por' },
  { key: 'uploadedAtUtc', group: 'Carga documental', label: 'Fecha de carga' }, { key: 'actions', label: 'Acciones', width: '1%' },
]
async function downloadProtectedDocument(row: OperationalDocumentRow) {
  if (protectedDownloadBusy.value || !protectedDocumentRows.value.some(r => r.id === row.id && r.storageFileId === row.storageFileId && r.ownerStageId === row.ownerStageId)) return
  const requestedCase = caseId.value
  protectedDownloadBusy.value = row.id
  protectedDownloadError.value = ''
  try { await StorageService.downloadOperationsDocument(row.storageOwnerStageId, row.storageFileId, row.fileName); if (caseId.value === requestedCase) toast.success(toastText('actions.documentDownload')) }
  catch (cause) { if (caseId.value === requestedCase) { protectedDownloadError.value = 'No se pudo descargar el archivo autorizado.'; toast.backendError(cause, undefined, toastText('actions.documentDownloadFailed')) } }
  finally { if (caseId.value === requestedCase) protectedDownloadBusy.value = null }
}
const editing = ref(false)
const serverChangedWhileEditing = ref(false)
const edit = ref<OperationsOpeningEdit>({
  expectedVersion: 0, modalityCode: 'FCL', priority: 1,
  complexityPoints: 1, originCountryCode: null, destinationCountryCode: null,
})
const tabs: Array<{ code: WorkspaceTabCode; label: string }> = [
  { code: 'RESUMEN', label: 'Resumen' },
  { code: 'QUO', label: 'QUO' },
  { code: 'APERTURAS', label: 'Aperturas' },
  { code: 'DOCUMENTACION', label: 'Documentación' },
  { code: 'COORDINACION_ORIGEN', label: 'Origen' },
  { code: 'TRANSITO', label: 'Tránsito' },
  { code: 'DESTINO', label: 'Destino' },
  { code: 'FINANZAS', label: 'Finanzas' },
]
const modalityOptions = [
  { label: 'FCL', value: 'FCL' }, { label: 'LCL', value: 'LCL' },
  { label: 'FTL', value: 'FTL' }, { label: 'LTL', value: 'LTL' },
  { label: 'Aéreo', value: 'AIR' }, { label: 'Multimodal', value: 'MULTIMODAL' },
]
// Destination is governed by its own case-scoped server ACL, never the summary ACL.
const canPreviewDestination = computed(() => (selectedTab.value === 'DESTINO' && !!selectedRoutingId.value) || destinationNavigation.value?.caseId === caseId.value &&
  destinationNavigation.value.tabs.some(tab => tab.code === 'DESTINO' &&
    (tab.accessLevel === 'READ_ONLY' || tab.accessLevel === 'EDITABLE')))
const hasAuthorizedDestination = computed(() => canPreviewDestination.value &&
  (selectedTab.value === 'DESTINO' && !!selectedRoutingId.value ||
    authorizedDestinations.value.length > 0 || destinationStageSections.value.length > 0))
const canReadDestinationWorkspace = computed(() => hasAuthorizedDestination.value &&
  (!selectedRoutingId.value || selectedRoutingStage.value?.canReadWorkspace !== false))
const authorizedDestinationStageIds = computed(() => selectedRoutingId.value ? new Set([selectedRoutingId.value]) : new Set([
  ...authorizedDestinations.value.map(section => section.stageId),
  ...destinationStageSections.value.map(stage => stage.stageId),
]))
// One stage header per authorized destination stage, not per shipment leg.
const destinationStageHeaders = computed(() => {
  const headers = new Map<string, { stageId: string; countryCode: string; stageStatus: string; canEdit: boolean }>()
  for (const stage of destinationStageSections.value)
    headers.set(stage.stageId, { ...stage, canEdit: false })
  for (const section of authorizedDestinations.value) {
    const previous = headers.get(section.stageId)
    headers.set(section.stageId, { stageId: section.stageId, countryCode: section.countryCode, stageStatus: section.stageStatus,
      canEdit: !!previous?.canEdit || (canResolveDestinationProfiles.value && !!section.canComplete && !section.destinationCompleted) })
  }
  for (const section of destinationCommonRows.value) {
    if (!authorizedDestinationStageIds.value.has(section.scope.stageId)) continue
    const previous = headers.get(section.scope.stageId)
    headers.set(section.scope.stageId, { stageId: section.scope.stageId, countryCode: section.scope.country, stageStatus: section.stageStatus,
      canEdit: !!previous?.canEdit || section.canEdit })
  }
  return [...headers.values()].map(header => {
    const stage = workspace.value?.caseId === caseId.value ? workspace.value.stages.find(item => item.id === header.stageId) : undefined
    return { ...header, teamName: stage?.teamName, startedAtUtc: stage?.startedAtUtc }
  })
})
const destinationMilestones = computed(() => workspace.value?.milestones.filter(milestone => milestone.caseStageId !== null && authorizedDestinationStageIds.value.has(milestone.caseStageId)) ?? [])
const level = (code: WorkspaceTabCode): OperationsTabLevel =>
  selectedRoutingStage.value && code === selectedTab.value ? (selectedRoutingStage.value.canEdit === true ? 'EDITABLE' : 'READ_ONLY') :
  (code === 'DESTINO' ? (destinationNavigation.value?.caseId === caseId.value ? destinationNavigation.value.tabs.find(tab => tab.code === code)?.accessLevel : undefined)
    : access.value.find(tab => tab.code === code)?.accessLevel) ?? 'LOCKED'
watch(canPreviewDestination, allowed => {
  if (!allowed && selectedTab.value === 'DESTINO') selectedTab.value = 'RESUMEN'
  if (documentOnlyAccess.value) selectedTab.value = 'DOCUMENTACION'
})
const documentOnlyAccess = computed(() => access.value.length === 1 && access.value[0]?.code === 'DOCUMENTACION')
const openingCompleted = computed(() => {
  const stages = record.value?.stages ?? []
  const opening = stages.find(stage => stage.departmentCode === 'APERTURAS' && stage.status !== 'SKIPPED')
  if (opening) return opening.status === 'COMPLETED'
  return stages.some(stage =>
    ['COORDINACION_ORIGEN', 'TRANSITO', 'DESTINO', 'PANAMA', 'COSTA_RICA', 'REGIONAL', 'FINANZAS'].includes(stage.departmentCode) &&
    ['READY', 'IN_PROGRESS', 'COMPLETED'].includes(stage.status))
})
watch(openingCompleted, complete => {
  if (complete && selectedTab.value === 'APERTURAS') selectCaseTab('RESUMEN')
})
const caseTabItems = computed(() => {
  const items = [
  ...tabs.filter(tab => !documentOnlyAccess.value || tab.code === 'DOCUMENTACION')
    .filter(tab => (tab.code !== 'APERTURAS' || !openingCompleted.value) && ['READ_ONLY', 'EDITABLE'].includes(level(tab.code)))
    .filter(tab => !routingOperationalTabs.includes(tab.code) ||
      !activeRouting.value && !routingTabStages.value.length && !routing.state.loading && !routing.state.readFailed)
    .map(tab => ({ key: tab.code as string, label: tab.label,
      disabled: level(tab.code) === 'LOCKED' || level(tab.code) === 'NOT_APPLICABLE',
      title: level(tab.code) === 'EDITABLE' ? 'Editable según permisos' : 'Solo lectura' })),
  ]
  if (routingTabStages.value.length && !documentOnlyAccess.value) {
    const documentTab = items.findIndex(item => item.key === 'DOCUMENTACION' || item.key === 'FINANZAS')
    items.splice(documentTab < 0 ? items.length : documentTab, 0, ...routingTabItems.value)
  }
  return items
})
watch([caseId, () => auth.userId, () => auth.sessionId], (_next, previous) => {
  if (previous?.length && (previous[1] !== auth.userId || previous[2] !== auth.sessionId)) {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i)
        if (key?.startsWith(noteDraftPrefix)) sessionStorage.removeItem(key)
      }
    } catch { /* storage unavailable */ }
  }
  restoreNoteDraft()
})
watch(selectedNoteStage, () => restoreNoteDraft(), { flush:'sync' })
function selectCaseTab(key: string) {
  const stage = routingTabStages.value.find(row => row.id === key ||
    key === 'COORDINACION_ORIGEN' && row.kind === 'ORIGIN')
  const instanceChanged = (stage?.id || undefined) !== selectedRoutingId.value
  if (instanceChanged && (commonDraft.value || destinationDraft.value || transitFormOpen.value ||
    (originEditing.value && originSaveDirty.value) || originPlanningSaving.value || legDirty.value || legSaving.value || standardHubDraft.value ||
    cargoBusy.value || routing.state.busy)) {
    error.value = 'Guarde o cancele los cambios de la etapa antes de cambiar de sección.'
    return
  }
  if (stage) key = routingWorkspaceTab(stage)
  if (cargoBusy.value && key !== selectedTab.value) { error.value = 'Finalice o descarte la edición de mercancías antes de cambiar de sección.'; return }
  if(commonDraft.value && key!=='DESTINO') { commonSaveError.value='Guarda o cancela los cambios de Destino antes de cambiar de sección.'; return }
  // Legacy tab callers resolve to the same Origin workspace and permissions.
  if (key === 'USA') key = 'COORDINACION_ORIGEN'
  if (key === 'APERTURAS' && openingCompleted.value) return
  const tab = tabs.find(item => item.code === key)
  if ((legDirty.value || legSaving.value || standardHubDraft.value) && tab && tab.code !== selectedTab.value) { error.value = 'Guarda o cancela los cambios del itinerario antes de cambiar de sección.'; return }
  if (documentOnlyAccess.value && key !== 'DOCUMENTACION') return
  if (!tab || (!stage && (level(tab.code) === 'LOCKED' || level(tab.code) === 'NOT_APPLICABLE'))) return
  if (transitFormOpen.value && tab.code !== selectedTab.value) {
    error.value = 'Finalice o descarte los cambios de Tránsito antes de cambiar de sección.'; return
  }
  if (documentationEditing.value && tab.code !== selectedTab.value) {
    error.value = 'Guarde o cancele los cambios de Documentación antes de cambiar de sección.'; return
  }
  if (originEditing.value && tab.code !== selectedTab.value) {
    if (originPlanningSaving.value || originPlanningDirty.value || weightDirty.value || cargoEdit.value || originGcfDirty.value || cargoBusy.value) { error.value = 'Finalice o descarte los cambios de Origen antes de cambiar de sección.'; return }
    originEditing.value = false
  }
  const needsFullSnapshot = originPartialSnapshot && tab.code !== selectedTab.value
  selectedRoutingStage.value = stage ?? null
  if (stage) routing.state.stageId = stage.id
  selectedTab.value = tab.code
  costWorkspaceStageId.value = undefined
  if (error.value === 'Guarde o cancele los cambios de la etapa antes de cambiar de sección.') error.value = ''
  if (instanceChanged && stage && stage.canReadWorkspace !== false) {
    if (tab.code === 'DESTINO') void loadDestinationCommon()
    else void load(true)
  }
  editing.value = false
  if (needsFullSnapshot) { originPartialSnapshot = false; void load(true) }
}
function openStageCosts() {
  const stageId = selectedRoutingId.value || (selectedTab.value === 'DESTINO' || selectedTab.value === 'FINANZAS'
    ? undefined : access.value.find(tab => tab.code === selectedTab.value)?.stageId)
  selectCaseTab('QUO')
  if (selectedTab.value !== 'QUO') return
  costWorkspaceStageId.value = stageId || undefined
  selectedMatchIds.value = selectedMatchIds.value.filter(id => costWorkspaceRows.value.some(row => row.id === id))
  quoSection.value = 'costs'
}
const canEditSummary = computed(() => record.value?.status !== 'CANCELLED' && level('RESUMEN') === 'EDITABLE')
const currentStage = computed(() =>
  workspace.value?.stages.find(s => s.id === (selectedRoutingId.value ?? selectedLegacyStageId.value)))
const workspaceStageHeaders = computed(() => {
  const instance = selectedRoutingStage.value
  if (instance) return [{
    stageId: instance.id, stageStatus: instance.state, title: routingStageTabLabel(instance),
    teamName: instance.plan.teamName, startedAtUtc: instance.startedAtUtc, active: true, canEdit: instance.canEdit === true,
  }]
  if (selectedTab.value === 'DESTINO' && hasAuthorizedDestination.value && destinationStageHeaders.value.length) {
    return destinationStageHeaders.value.map(stage => ({
      ...stage, active: true, title: 'Destino · ' + destinationCountryName(stage.countryCode)
    }))
  }
  const stage = selectedTab.value === 'DESTINO' ? undefined : currentStage.value
  return [{
    stageId: stage?.id || selectedTab.value,
    stageStatus: stage?.status,
    title: tabs.find(tab => tab.code === selectedTab.value)?.label || 'Departamento',
    teamName: stage?.teamName,
    startedAtUtc: stage?.startedAtUtc,
    active: Boolean(stage),
    canEdit: Boolean(stage) && level(selectedTab.value) === 'EDITABLE'
  }]
})

const currentMilestones = computed(() =>
  workspace.value?.milestones.filter(m => currentStage.value && m.caseStageId === currentStage.value.id) ?? [])
const isoValid = (code: string | null) => !code?.trim() || /^[A-Z]{2}$/i.test(code.trim())
const validEdit = computed(() => (
  edit.value.modalityCode &&
  edit.value.priority >= 1 && edit.value.priority <= 5 &&
  Number.isInteger(edit.value.priority) &&
  edit.value.complexityPoints >= 0.5 && edit.value.complexityPoints <= 1000 &&
  isoValid(edit.value.originCountryCode) && isoValid(edit.value.destinationCountryCode)
))
function statusLabel(value: string | null | undefined) {
  return operationsLabel(value)
}
function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-CR')
}
function captureEdit(detail: OperationsCaseDetail) {
  edit.value = {
    expectedVersion: detail.version, modalityCode: detail.modalityCode,
    priority: detail.priority, complexityPoints: detail.complexityPoints,
    originCountryCode: detail.originCountryCode,
    destinationCountryCode: detail.destinationCountryCode,
  }
}
let sequence = 0
let leaving = false
async function leaveApprovedCase() {
  if (leaving) return
  leaving = true
  ++sequence
  const key = workspaceTabKey(route.fullPath)
  record.value = null
  workspace.value = null
  access.value = []
  workspaceTabs.closeTab(key)
  await router.replace({ path: '/operations/cases' })
}
async function onApertureApproved(assigned: boolean) {
  selectedTab.value = 'RESUMEN'
  await load(true)
  if (!record.value) { await leaveApprovedCase(); return }
  message.value = assigned ? 'Apertura aprobada y asignada.' : 'Apertura aprobada. El equipo responsable tiene pendiente asignar un operativo.'
}
async function load(quiet = Boolean(record.value), managementWrite?: {baseVersion:number;baseStageVersion:number;saved:{caseId:string;stageId:string;caseVersion:number;stageVersion:number;pending:boolean;duplicate:boolean}}, refreshProjection = false) {
  if (!caseId.value || leaving) return
  const current = ++sequence
  originPartialSnapshot = false
  if (!quiet || !record.value) loading.value = true
  error.value = ''
  message.value = ''
  editing.value = false
  serverChangedWhileEditing.value = false
  reviewDraftChanged.value = false
  try {
    const [{ detail, workspace: work }, tabResponse] = await Promise.all([
      readOperationsCaseSnapshot(caseId.value),
      operationsApi.caseTabs(caseId.value),
    ])
    if (current !== sequence) return
    if ((originEditing.value && !originPlanningSaving.value || documentationEditing.value && !documentationSaving.value) && record.value?.id === detail.id && record.value.version !== detail.version) {
      if (detail.version < record.value.version) return
      // An acknowledged, isolated status write is not a conflicting edit.
      // Rebase only the case revision and server projection, never hydrate local drafts.
      if (managementWrite && isOwnManagementRevision(record.value,detail,managementWrite)) {
        if (documentationVersion.value === record.value.version) documentationVersion.value = detail.version
        record.value = detail
        workspace.value = work
        access.value = tabResponse.tabs
        canEditGeneral.value = detail.status !== 'CANCELLED' && tabResponse.canEditGeneral === true
        return
      }
      if (originEditing.value) {
        await refreshOriginSnapshot()
        return
      }
      record.value = { ...record.value, managementValidationLabel:detail.managementValidationLabel, managementValidationStages:detail.managementValidationStages }
      if (documentationEditing.value) documentationVersion.value = null
      error.value = 'Conflicto de concurrencia: los cambios locales se conservaron. Cancela y revisa la versión vigente.'
      return
    }
    canEditGeneral.value = detail.status !== 'CANCELLED' && tabResponse.canEditGeneral === true
    // A delayed read must not replace a newer revision of the same IDTRA.
    if (record.value?.id === detail.id && record.value.version > detail.version) return
    // Retain the visible snapshot on same-revision, same-access reconciliation.
    // A changed revision or permission set still invalidates version-bound data.
    const retain = quiet && record.value?.id === detail.id && record.value.version === detail.version &&
      JSON.stringify(access.value) === JSON.stringify(tabResponse.tabs) && !refreshProjection
    if (!retain) supplemental.value = {}
    if (!retain || JSON.stringify(record.value) !== JSON.stringify(detail)) record.value = detail
    if (!retain || JSON.stringify(workspace.value) !== JSON.stringify(work)) workspace.value = work
    if (!retain) {
      access.value = tabResponse.tabs
      hydrateOriginWeight()
      hydrateOriginPlanning()
      captureEdit(detail)
    }
    if (documentOnlyAccess.value) selectedTab.value = 'DOCUMENTACION'
    else if (selectedTab.value !== 'DESTINO' && (level(selectedTab.value) === 'LOCKED' || level(selectedTab.value) === 'NOT_APPLICABLE'))
      selectedTab.value = tabs.find(tab => (tab.code !== 'APERTURAS' || !openingCompleted.value) && ['EDITABLE', 'READ_ONLY'].includes(level(tab.code)))?.code ?? 'RESUMEN'

    // Optional reads are scoped individually; an unauthorized panel must not
    // prevent opening the whole expediente.
    const optional: Promise<unknown>[] = retain ? [] : [refreshCustomerStatus(detail.id)]
    if (routingViewAllowed.value) optional.push(routing.refresh())
    if (!retain) { associatedTeamsSnapshot.value = null; caseEditContext.value = null }
    optional.push(operationsApi.caseEditContext(detail.id).then(x => {
      if (current === sequence && x.caseId === detail.id && x.version === detail.version) caseEditContext.value = x
    }).catch(() => { if (current === sequence) caseEditContext.value = null }))
    associatedTeamsError.value = ''
    optional.push(operationsApi.associatedTeams(detail.id).then(x => {
      if (current === sequence && x.caseId === detail.id && x.version === detail.version) {
        associatedTeamsSnapshot.value = x
        void loadResponsibleNames(x.teams.map(team => team.userId), current)
      }
    }).catch(() => { if (current === sequence) { associatedTeamsSnapshot.value = null; associatedTeamsError.value = 'No se pudieron consultar los equipos asociados.' } }))
    if(selectedTab.value==='DESTINO') optional.push(loadDestinationCommon())
    if (!retain) collaboration.value = null
    collaborationError.value = ''
    optional.push(operationsApi.collaboration(detail.id)
      .then(x => { if (current === sequence && x.caseId === detail.id && (!retain || JSON.stringify(collaboration.value) !== JSON.stringify(x))) collaboration.value = x })
      .catch(() => { if (current === sequence) { collaboration.value = null; collaborationError.value = 'No se pudo consultar la colaboración del trámite.' } }))
    if (!retain) { itinerary.value = null; destinationNavigation.value = null; transitTracking.value = null; panamaTracking.value = null }
    panamaTrackingError.value = ''
    transitTrackingError.value = ''
    const transitInstance = selectedTab.value === 'TRANSITO' ? selectedRoutingId.value : undefined
    if (transitInstance || (directOriginTracking.value && auth.hasScope('operations.origin.read')) ||
      (!directOriginTracking.value && (auth.hasScope('operations.transit.read') || auth.hasScope('operations.transit.manage')))) optional.push(
      operationsApi.caseTransitTracking(detail.id, undefined, transitInstance)
        .then(x => { if (current === sequence && x.caseId === detail.id && x.caseVersion === detail.version) transitTracking.value = x })
        .catch(() => { if (current === sequence) { transitTracking.value = null; transitTrackingError.value = 'No se pudo consultar el seguimiento de Tránsito.' } }))
    else transitTracking.value = null
    destinationNavigationError.value = false
    optional.push(operationsApi.caseTabsV2(detail.id)
      .then(x => { if (current === sequence && x.caseId === detail.id) destinationNavigation.value = x })
      .catch(() => { if (current === sequence) { destinationNavigation.value = null; destinationNavigationError.value = true } }))
    itineraryError.value = ''
    if (legDirty.value || legSaving.value) {
      legStale.value = legStale.value || !retain
    } else {
      legDraft.value = null
      legStale.value = false
    }
    if (auth.hasScope('operations.origin.read') || auth.hasScope('operations.transit.read') || auth.hasScope('operations.transit.manage') || auth.hasScope('operations.destination.read') || auth.hasScope('operations.document.manage') || auth.hasScope('operations.itinerary.configure')) optional.push(
      operationsApi.caseItinerary(detail.id)
        .then(async x => {
          if (current !== sequence || x.caseId !== detail.id || x.caseVersion !== detail.version) return
          itinerary.value = x
          if (x.transit.some(leg => leg.ownerDepartment === 'PANAMA') && auth.hasScope('operations.panama.manage')) {
            try {
              const tracking = await operationsApi.caseTransitTracking(detail.id, 'PANAMA')
              if (current === sequence && tracking.caseId === detail.id && tracking.caseVersion === detail.version) panamaTracking.value = tracking
            } catch {
              if (current === sequence) { panamaTracking.value = null; panamaTrackingError.value = 'No se pudo consultar el seguimiento terrestre de Panamá.' }
            }
          } else panamaTracking.value = null
        })
        .catch(cause => { if (current === sequence) { itinerary.value = null; itineraryError.value = workflowFailure(cause) } }))
    else { itinerary.value = null; panamaTracking.value = null }
    if (!retain) completeness.value = null
    completenessError.value = false
    optional.push(operationsApi.openingCompleteness(detail.id)
      .then(x => { if (current === sequence && (!retain || JSON.stringify(completeness.value) !== JSON.stringify(x))) completeness.value = x })
      .catch(() => { if (current === sequence) { completeness.value = null; completenessError.value = true } }))
    if (!retain || !auth.hasScope('operations.cost.read')) {
      costs.value = []; snapshotCosts.value = []; costChecks.value = null; commercialConditions.value = null
    }
    costChecksError.value = false; costError.value = false
    optional.push(sameRevisionCommercialData(work).then(x => { if (current === sequence && (!retain || JSON.stringify(supplemental.value) !== JSON.stringify(x))) supplemental.value = x }).catch(() => { if (current === sequence) supplemental.value = {} }))
    if (!retain) { commercialReviews.value = null; contacts.value = []; comparison.value = null }
    contactsError.value = false
    contactsLoading.value = !retain
    comparisonError.value = false
    optional.push(operationsApi.caseContacts(caseId.value)
      .then(x => { if (current === sequence) contacts.value = Array.isArray(x) ? x : [] })
      .catch(() => { if (current === sequence) { contacts.value = []; contactsError.value = true } })
      .finally(() => { if (current === sequence) contactsLoading.value = false }))
    if (detail.sourceQuoteId) optional.push(operationsApi.caseQuoteComparison(caseId.value)
      .then(x => { if (current === sequence) comparison.value = x })
      .catch(() => { if (current === sequence) { comparison.value = null; comparisonError.value = true } }))
    else comparison.value = null
    const canReadOrigin = auth.hasScope('operations.origin.read') && ['READ_ONLY','EDITABLE'].includes(level('COORDINACION_ORIGEN'))
    if (!retain || !canReadOrigin) { origin.value = null; carrierSyncStatus.value = null; originProfile.value = null }
    carrierSyncUnavailable.value = false; originProfileError.value = false
      if (!retain) protectedDocuments.value = null
    protectedDocumentsError.value = false
    protectedDownloadError.value = ''
    optional.push(operationsApi.caseDocumentsV2(detail.id)
      .then(x => { if (current === sequence && x.caseId === detail.id) protectedDocuments.value = x })
      .catch(() => { if (current === sequence) { protectedDocuments.value = null; protectedDocumentsError.value = true } }))
    if (!retain || !auth.hasScope('operations.audit.read')) { audit.value = []; actors.value = [] }
    if (!retain) { accountName.value = ''; accountDetails.value = {}; notificationHistory.value = []; customerHistory.value = null }
    notificationHistoryUnavailable.value = false
    notificationHistoryTruncated.value = false
    optional.push(operationsApi.customerNotifications(detail.id).then(x=>{if(current===sequence && x.caseId===detail.id) customerHistory.value=x}).catch(()=>{if(current===sequence) { customerHistory.value = null; customerError.value='No se pudo consultar el historial del cliente.' }}))
    optional.push(refreshCustomerDeliveries(detail.id,current))
    if (!retain) clientExecutiveName.value = ''
    responsibleNames.value = { ...(retain ? responsibleNames.value : {}), ...(work.people || {}) }
    optional.push(loadResponsibleNames([
      detail.createdBy, detail.executiveUserId,
      ...work.stages.map(s => s.assignedUserId),
      ...work.stages.flatMap(s => s.supervisorUserIds || []),
      ...(work.validators || []).map(v => v.userId),
      ...work.tasks.map(t => t.assignedUserId),
    ], current))
    optional.push(operationsApi.caseServicesAndReviews(caseId.value)
      .then(x => { if (current === sequence) commercialReviews.value = x })
      .catch(() => { if (current === sequence) commercialReviews.value = null }))
    if (auth.hasScope('operations.cost.read')) optional.push(
      operationsApi.caseCosts(caseId.value).then(x => { if (current === sequence) { costs.value = x.items; snapshotCosts.value = x.snapshotItems || []; commercialConditions.value = x.conditions || null } }).catch(() => { if (current === sequence) { costs.value = []; snapshotCosts.value = []; commercialConditions.value = null; costError.value = true } }))
    if (auth.hasScope('operations.cost.read')) optional.push(
      operationsApi.caseCostChecks(detail.id).then(x => { if (current === sequence && x.caseId === detail.id) costChecks.value = x })
        .catch(() => { if (current === sequence) { costChecks.value = null; costChecksError.value = true } }))
    if (canReadOrigin) optional.push(
      operationsApi.caseOriginProgress(caseId.value, selectedOriginStageId.value).then(x => { if (current === sequence) { origin.value = x; originStatus.value = x.progress?.statusCode || 'ORIGIN_COORDINATION' } }).catch(() => { if (current === sequence) origin.value = null }))
    if (canReadOrigin) optional.push(
      operationsApi.caseOriginProfile(detail.id, selectedOriginStageId.value)
        .then(x => { if (current === sequence && x.caseId === detail.id) originProfile.value = x })
        .catch(() => { if (current === sequence) { originProfile.value = null; originProfileError.value = true } }))
    if (canReadOrigin) optional.push(
      operationsApi.originCarrierSyncStatus(detail.id)
        .then(x => { if (current === sequence && x.caseId === detail.id) carrierSyncStatus.value = x })
        .catch(() => { if (current === sequence) { carrierSyncStatus.value = null; carrierSyncUnavailable.value = true } }))
    if (auth.hasScope('operations.audit.read')) optional.push(
      operationsApi.caseAudit(caseId.value).then(async x => {
        if (current !== sequence) return
        audit.value = x
        const people = await operationsApi.auditActors(x.map(e => e.actorUserId))
        if (current === sequence) actors.value = people.items
      }).catch(() => { if (current === sequence) { audit.value = []; actors.value = [] } }))
    optional.push(crmRequest<Record<string, unknown>>(crmPath('operations/accounts', detail.accountId))
      .then(x => { if (current === sequence) {
        accountDetails.value = x
        accountName.value = String(x.displayName || x.legalName || x.name || '').trim()
        clientExecutiveName.value = String(x.executiveName || '').trim()
      } }).catch(() => { if (current === sequence) { accountDetails.value = {}; accountName.value = ''; clientExecutiveName.value = '' } }))
    await Promise.all(optional)
    if (current === sequence && (!retain || selectedTab.value === 'COORDINACION_ORIGEN') && (!originEditing.value || originPlanningSaving.value || (!originPlanningDirty.value && !weightDirty.value && !cargoEdit.value && !cargoBusy.value && !originGcfDirty.value))) {
      hydrateOriginPlanning()
      hydrateOriginWeight()
    }
    if (current === sequence && selectedTab.value === 'DESTINO' && level('DESTINO') === 'LOCKED') selectedTab.value = 'RESUMEN'
  } catch (cause) {
    if (current === sequence) {
      record.value = null
      workspace.value = null
      access.value = []
      canEditGeneral.value = false; generalEditing.value = false
      commercialReviews.value = null
      error.value = cause instanceof Error ? cause.message : 'No se pudo abrir el expediente.'
    }
  } finally { if (current === sequence) loading.value = false }
}
async function saveEdit() {
  if (!record.value || !canEditSummary.value || !validEdit.value || saving.value) return
  if (serverChangedWhileEditing.value) { error.value = 'Primero recargue los cambios realizados por otro usuario.'; return }
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    await operationsApi.updateCase(record.value.id, {
      ...edit.value,
      originCountryCode: edit.value.originCountryCode?.trim().toUpperCase() || null,
      destinationCountryCode: edit.value.destinationCountryCode?.trim().toUpperCase() || null,
    })
    await load(true)
    message.value = 'Cambios de Aperturas guardados y auditados correctamente.'
    toast.success('Cambios guardados correctamente.')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo actualizar el expediente. Actualice antes de volver a intentarlo.'
    toast.error('No se pudieron guardar los cambios.', error.value)
  } finally { saving.value = false }
}
async function saveOriginStatus() {
  if (!canEditOriginProgress.value) return
  if (originPlanningDirty.value || weightDirty.value || cargoEdit.value || cargoBusy.value || originPlanningSaving.value) return
  if (!record.value || !origin.value || level('COORDINACION_ORIGEN') !== 'EDITABLE' || savingOrigin.value) return
  savingOrigin.value = true
  error.value = ''
  try {
    await operationsApi.updateOriginStatus(record.value.id, originStatus.value, origin.value.progress?.version ?? 0, selectedOriginStageId.value)
    await load(true)
    message.value = 'Estado de Coordinación Origen actualizado y auditado.'
    toast.success(message.value)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo guardar el estado de Origen.'
    toast.error(error.value)
  } finally { savingOrigin.value = false }
}
async function retryCommercialReviewDelivery() {
  const id = record.value?.id
  const review = comparison.value?.currentReview
  if (!id || !review || review.status !== 'PENDING_PRICING' || requestingReview.value || !comparison.value?.canRequest) return
  requestingReview.value = true
  error.value = ''
  try {
    const result = await operationsApi.retryQuoteReviewDelivery(id, review.id)
    if (caseId.value !== id) return
    toast.info(toastText('actions.reviewQueued'))
    message.value = result.duplicate ? 'La solicitud ya está en cola de envío.' : 'Se volvió a poner en cola la misma solicitud. No se creó otra.'
  } catch (cause) {
    if (caseId.value === id) toast.backendError(cause, undefined, toastText('actions.reviewQueueFailed'))
    if (caseId.value === id) error.value = cause instanceof Error ? cause.message : 'No se pudo reintentar el envío.'
  } finally { requestingReview.value = false }
}
async function refreshCommercialReview() {
  const id = record.value?.id
  if (!id || requestingReview.value) return
  const generation = ++reviewGeneration
  const actor = auth.userId
  requestingReview.value = true
  try {
    const selected = comparison.value
    const selectedReview = activeCommercialReview(selected)
    const active = () => generation === reviewGeneration && !leaving && caseId.value === id &&
      auth.userId === actor && record.value?.id === id
    const latest = await operationsApi.caseQuoteComparison(id)
    if (!active()) return
    comparison.value = latest
    reviewDraftChanged.value = false
    reviewFeedback.value = ''
    const open = activeCommercialReview(latest)
    if (!selectedReview || !selected?.canRequest || !latest.canRequest || !open || open.id !== selectedReview.id ||
        (open.matchesCurrentComparison && !open.correction) || open.amendmentVersion !== selectedReview.amendmentVersion) return
    const fingerprint = latest.fingerprint
    const previousFingerprint = selected.fingerprint
    if (!fingerprint || fingerprint !== previousFingerprint) {
      reviewFeedback.value = 'Las diferencias cambiaron. Revise la comparación y pulse nuevamente para actualizar Pricing.'
      return
    }
    const result = await operationsApi.requestQuoteReview(id, {
      reviewId: open.id, expectedVersion: latest.version, fingerprint,
      comment: reviewComment.value.trim(), costOnly: false,
      expectedAmendmentVersion: open.amendmentVersion, respondToCorrection: !!open.correction,
    }, record.value?.sourceQuoteOptionId ?? null)
    if (!active()) return
    if (result.reviewId !== open.id) throw new Error('Unexpected review identity')
    reviewComment.value = ''
    message.value = result.duplicate
      ? 'La solicitud ya contiene estas diferencias. No se creó otra.'
      : 'Se registró la actualización de la misma solicitud para envío a Pricing.'
    const refreshed = await operationsApi.caseQuoteComparison(id)
    if (active()) comparison.value = refreshed
  } catch (cause) {
    if (generation === reviewGeneration) {
      reviewFeedback.value = 'No se pudo confirmar la actualización de la solicitud. Revise las diferencias e intente nuevamente.'
      error.value = cause instanceof Error ? cause.message : reviewFeedback.value
    }
  } finally {
    if (generation === reviewGeneration) requestingReview.value = false
  }
}
async function saveReviewCargo() {
  const id = record.value?.id, stage = reviewCargoStage.value, draft = cargoEdit.value
  if (!id || !stage || !draft || documentationSaving.value || cargoBusy.value) return
  documentationSaving.value = true
  try {
    await operationsApi.saveCargoDetail(id, { ...draft, stage })
    if (caseId.value === id) {
      toast.success(toastText('actions.cargoSaved'))
      resetCargoDraft()
      await load(true)
    }
  } catch (cause) {
    if (caseId.value === id) {
      const title = toastText('actions.cargoSaveFailed')
      error.value = normalizeToastError(cause, title).message
      toast.backendError(cause, undefined, title)
    }
  } finally { documentationSaving.value = false }
}
async function requestCommercialReview() {
  const selected = comparison.value
  const id = record.value?.id
  const comment = reviewComment.value.trim()
  if (!id || !selected || requestingReview.value || reviewSubmissionBlocked.value) return
  const generation = ++reviewGeneration
  const actor = auth.userId
  const active = () => generation === reviewGeneration && !leaving && caseId.value === id &&
    record.value?.id === id && auth.userId === actor
  requestingReview.value = true
  error.value = ''
  reviewFeedback.value = ''
  try {
    const result = await submitCommercialReview(selected, {
      active,
      read: () => operationsApi.caseQuoteComparison(id),
      send: selected => operationsApi.requestQuoteReview(id, {
        expectedVersion: selected.version, fingerprint: selected.fingerprint, comment, costOnly: false,
        expectedAmendmentVersion: selected.openReview?.amendmentVersion,
      }, selected.draft?.acceptedOptionId ?? record.value?.sourceQuoteOptionId ?? null),
      isAlreadyOpen: cause => cause instanceof ApiError && cause.code === 'OPERATIONS_PRICING_REVIEW_ALREADY_OPEN',
      isConflict: cause => cause instanceof ApiError &&
        ['OPERATIONS_CASE_VERSION_CONFLICT', 'OPERATIONS_DISCREPANCY_CHANGED'].includes(cause.code ?? ''),
    })
    if (!active() || result.kind === 'aborted') return
    comparison.value = result.comparison
    reviewDraftChanged.value = result.kind === 'contended'
    if (result.kind === 'open') {
      reviewFeedback.value = activeCommercialReview(result.comparison)?.matchesCurrentComparison
        ? 'Ya existe una solicitud abierta para esta comparación.'
        : reviewSubmissionBlocked.value || 'Ya existe una solicitud abierta en Pricing. Se conservó el borrador.'
      return
    }
    if (result.kind === 'changed') {
      reviewFeedback.value = 'Las diferencias comerciales cambiaron. Revise la comparación actualizada y confirme nuevamente. Se conservó su justificación.'
      return
    }
    if (result.kind === 'blocked') {
      reviewFeedback.value = reviewSubmissionBlocked.value || 'Actualiza la comparación y verifica la referencia comercial.'
      return
    }
    if (result.kind === 'contended') {
      reviewFeedback.value = 'El trámite sigue actualizándose. Intente enviar nuevamente; se conservó su justificación.'
      return
    }
    const refreshed = await operationsApi.caseQuoteComparison(id)
    if (active()) {
      reviewComment.value = ''
      comparison.value = refreshed
      if (auth.hasScope('operations.cost.read')) await refreshCostProjection()
    }
    if (active()) message.value = result.kind === 'existing' || result.kind === 'sent' && result.response.duplicate
      ? 'La revisión ya está registrada. No se creó otra solicitud.'
      : 'Diferencias registradas; solicitud registrada para envío a Pricing.'
    if (active()) {
      if (result.kind === 'existing' || result.kind === 'sent' && result.response.duplicate) toast.info(message.value)
      else toast.success(message.value)
    }
  } catch (cause) {
    if (active()) {
      reviewDraftChanged.value = true
      reviewFeedback.value = cause instanceof Error ? cause.message : 'No se pudo enviar la revisión. Intente nuevamente.'
      error.value = reviewFeedback.value
      toast.error('No se pudo enviar la revisión a Pricing.', reviewFeedback.value)
    }
  } finally {
    if (generation === reviewGeneration) requestingReview.value = false
  }
}
watch(() => [caseId.value, auth.sessionId], () => {
  urgencyFeedback.value = ''
  urgencyError.value = ''
})
const routingViewAllowed = computed(() => !!record.value && record.value.id === caseId.value && !documentOnlyAccess.value && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.itineraryView))
const routingPlanAllowed = computed(() => routingViewAllowed.value && (hasGranularOperationsScope(OPERATIONS_SCOPES.granular.itinerarySaveDraft) || auth.hasScope('operations.itinerary.configure')))
const routing = useDynamicRouting({
  context: () => record.value?.id === caseId.value ? {id:record.value.id,companyId:record.value.companyId,version:record.value.version,actor:String(auth.userId || ''),session:String(auth.sessionId || '')} : null,
  canRead: () => routingViewAllowed.value,
  canPlan: () => routingPlanAllowed.value,
  canPrepare: () => hasGranularOperationsScope(OPERATIONS_SCOPES.granular.workflowPrepare),
  locations: async () => {
    const groups = await Promise.all(['pol','poe','pod'].map(catalogGroupSlug=>CatalogItemsService.select({catalogGroupSlug})))
    const items = groups.flat().filter(item=>item.isActive && item.value?.trim())
    const unique = [...new Map(items.map(item=>[item.id,item])).values()]
    return unique.map(item=>({value:item.id,label:item.value}))
  },
  refreshCase: async () => { await load(true) }
})
const routingServiceOptions = computed(() => [{value:'',label:'Sin servicio seleccionado'},...hubServiceOptions.value])
const routingKinds = [{value:'NONE',label:'Sin operación en destino del tramo'},{value:'ENTRY_TRANSFER',label:'HUB / transferencia'},{value:'FINAL',label:'Destino final'}]
const routingExistingLegOptions = computed(() => {
  const options = new Map<string,{value:string;label:string}>()
  for(const stage of routing.stages.value) {
    const id=stage.plan.legId
    if(id && !options.has(id)) options.set(id,{value:id,label:stage.sequence+'. '+stage.plan.locationLabel+' · '+id})
  }
  return [...options.values()]
})
function routingLegIdentityOptions(legId: string) {
  return [{value:'',label:'Nuevo tramo'},...routingExistingLegOptions.value.filter(option=>option.value===legId || !routing.state.legs.some(leg=>leg.id===option.value))]
}
function routingSetLegIdentity(index: number, value: string | number) {
  const leg=routing.state.legs[index], id=String(value || '')
  if(!leg || (id && !routingLegIdentityOptions(leg.id).some(option=>option.value===id))) return
  leg.id=id || crypto.randomUUID()
}
const routingModes = [{value:'MARITIME',label:'Marítimo'},{value:'AIR',label:'Aéreo'},{value:'ROAD',label:'Terrestre'}]
const routingShipments = [{value:'',label:'Según alcance confirmado por el servidor'},{value:'FCL',label:'FCL'},{value:'LCL',label:'LCL'},{value:'AIR',label:'Aéreo'},{value:'FTL',label:'FTL'},{value:'LTL',label:'LTL'}]
const routingStageLabels: Record<string,string> = {ORIGIN:'Origen',TRANSIT:'Tránsito',HUB:'HUB',FINAL:'Destino final',DESTINATION:'Destino',PENDING:'Pendiente',READY:'En ejecución',COMPLETED:'Completada',SUPERSEDED:'Reemplazada',PREPARED:'Preparada',ACTIVE:'Activa'}
const routingLabel = (code: string) => routingStageLabels[code] || code
const routingLocationLabel = (id: string) => routing.state.locations.find(item=>item.value===id)?.label || id
const activeRouting = computed(() => routing.state.execution && routing.state.execution.state !== 'PREPARED')
const routingOperationalTabs: WorkspaceTabCode[] = ['COORDINACION_ORIGEN','TRANSITO','DESTINO','PANAMA','COSTA_RICA']
function routingWorkspaceTab(stage: RoutingStage): WorkspaceTabCode {
  if (['TRANSIT', 'TRANSVERSAL', 'REGIONAL'].includes(stage.kind)) return 'TRANSITO'
  if (stage.kind === 'ORIGIN') return 'COORDINACION_ORIGEN'
  return 'DESTINO'
}
function routingStageTabLabel(stage: RoutingStage) {
  if (stage.kind === 'TRANSVERSAL') return 'Tránsito'
  const matchesPoint = (point: string) => {
    const label = String(openingData.value[point] || '').trim().toLowerCase()
    return (stage.plan.locationId && openingData.value[point + 'CatalogId'] === stage.plan.locationId) ||
      (label && label === stage.plan.locationLabel.trim().toLowerCase())
  }
  const role = stage.plan.locationRole || (stage.kind === 'ORIGIN' ? 'POL' :
    stage.kind === 'HUB' ? (matchesPoint('poe') ? 'POE' : 'HUB') :
      stage.kind === 'TRANSIT' && matchesPoint('poe') ? 'POE' :
      stage.kind === 'DESTINATION' || stage.kind === 'REGIONAL' ? (matchesPoint('pod') ? 'POD' : matchesPoint('poe') ? 'POE' : '') : '')
  const stageType = stage.kind === 'HUB' ? 'HUB' :
    stage.kind === 'ORIGIN' ? 'Origen' :
      stage.kind === 'DESTINATION' ? 'Destino' : 'Tránsito'
  return [stageType,
    [role === stageType ? '' : role, stage.plan.locationLabel].filter(Boolean).join(' ') + (stage.plan.country ? ' (' + stage.plan.country + ')' : '')].join(' · ')
}
const routingTabStages = computed(() => {
  const stages = routing.stages.value.filter(stage => !['SKIPPED', 'SUPERSEDED'].includes(stage.state))
  const transversal = stages.find(stage => stage.kind === 'TRANSVERSAL')
  if (transversal) {
    stages.splice(stages.indexOf(transversal), 1)
    stages.splice(stages.findIndex(stage => stage.kind === 'ORIGIN') + 1, 0, transversal)
  }
  return stages
})
const routingTabDetails = computed(() => new Map(routingTabStages.value.map(stage =>
  [stage.id, [stage.plan.teamName, operationsStageState(stage.state).label].filter(Boolean).join(' · ')])))
const routingTabItems = computed(() => routingTabStages.value.map(stage => ({
  key: stage.id,
  label: routingStageTabLabel(stage),
  disabled: false,
  title: [stage.plan.teamName, operationsStageState(stage.state).label, stage.canEdit ? 'Editable según permisos' : 'Solo lectura'].filter(Boolean).join(' · '),
})))
watch([caseId, () => auth.userId, () => auth.sessionId], () => { selectedRoutingStage.value = null })
watch(() => routing.state.execution, execution => {
  const id = selectedRoutingId.value
  if (!id) return
  const stage = execution?.stages.find(item => item.id === id)
  selectedRoutingStage.value = stage ?? null
  selectedTab.value = stage ? routingWorkspaceTab(stage) : 'RESUMEN'
})
watch([caseId, selectedTab, selectedRoutingId], () => {
  checklistTeamChoice.value = ''
  departmentChecklistFilter.value = 'ALL'
  departmentChecklistPages.value = {}
  departmentChecklistSizes.value = {}
  departmentChecklistExpanded.value = {}
  taskOpen.value = false
  cancellationTarget.value = null
  ftlChecklistEvidenceTarget.value = null
})
watch(departmentChecklistFilter, () => { departmentChecklistPages.value = {} })
const operationalTimelineSteps = computed(() => {
  const tab = selectedTab.value
  if (tab !== 'TRANSITO' && (tab !== 'COORDINACION_ORIGEN' || !originBento.value)) return []
  return operationalTimelinePhases(tab).map(({ key, title, order }, index) => ({
    key, title, order, id: String(index + 1).padStart(2, '0'),
  }))
})
const routingWorkspaceAvailable = computed(() =>
  (!!selectedRoutingId.value && selectedRoutingStage.value?.canReadWorkspace !== false) || (!activeRouting.value && !routing.state.readFailed && !routing.state.loading) ||
  !routingOperationalTabs.includes(selectedTab.value))


useOperationsCaseRealtime(caseId, (_id, reason, change) => {
  if (reason === 'revoked') {
    routing.reset()
    // A former assignment cannot retain a visible private workspace or edit
    // after a server revocation. Invalidate in-flight reads before clearing.
    ++sequence; ++costReadSequence
    changeCustomerOpen.value = false; changeCustomerDraft.value = null; ++customerLookupGeneration; changeCustomerOptions.value = []
    record.value = null; workspace.value = null; access.value = []
    try {
      const prefix = noteDraftPrefix + auth.userId + ':' + auth.sessionId + ':' + caseId.value
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i)
        if (key === prefix || key?.startsWith(prefix + ':')) sessionStorage.removeItem(key)
      }
    } catch { /* storage unavailable */ }
    collaborationRealtimePending = false; collaboration.value = null; resetCollaborationForms(); resetCustomerStatus(); resetTracking()
    ++costBatchGeneration; selectedMatchIds.value = []; costBatchError.value = ''; resetExtraDraft()
    costs.value = []; snapshotCosts.value = []; commercialConditions.value = null; costChecks.value = null; checkDraft.value = null; checkError.value = ''; checkMessage.value = ''
    contacts.value = []; audit.value = []; actors.value = []
    supplemental.value = {}; accountDetails.value = {}; accountName.value = ''
    ++reviewGeneration; requestingReview.value = false; reviewFeedback.value = ''
    commercialReviews.value = null; comparison.value = null; reviewComment.value = ''
    ++documentProjectionSequence; closeCargoDocument(); closeDocumentPreview(); documentHistoryTarget.value = null; masterLinkTarget.value = null; protectedDocuments.value = null; resetRoadDocument(); origin.value = null; originProfile.value = null
    itinerary.value = null; destinationNavigation.value = null; destinationNavigationError.value = false; legDraft.value = null
    notificationHistory.value = []; responsibleNames.value = {}; clientExecutiveName.value = ''
    selectedTab.value = 'RESUMEN'; editing.value = false; originEditing.value = false; generalEditing.value = false; canEditGeneral.value = false
    caseEditContext.value = null; associatedTeamsSnapshot.value = null; associatedTeamsDraft.value = []; associatedTeamsEditing.value = false; associatedTeamsBusy.value = false
    return load()
  }
  if (!change?.commercialOnly && !change?.costOnly) void refreshCustomerStatus(caseId.value)
  if (change?.commercialOnly) {
    if (costBatchBusy.value || requestingReview.value) {
      costRealtimeVersion = Math.max(costRealtimeVersion, change.version ?? 0)
      return
    }
    const id = caseId.value
    return Promise.all([refreshCommercialProjection(id), refreshCostProjection([], undefined, false)]).then(() => {})
  }
  if (change?.costOnly &&
      auth.hasScope('operations.cost.read')) {
    const version = change?.version ?? 0
    if (version && version <= (costChecks.value?.version ?? 0)) return
    if (costBatchBusy.value || requestingReview.value) { costRealtimeVersion = Math.max(costRealtimeVersion, version); return }
    const lineIds = change?.costLineId && costChecks.value && version === costChecks.value.version + 1
      ? [change.costLineId] : []
    return refreshCostProjection(lineIds, version)
  }
  if (selectedTab.value === 'APERTURAS' && hasAperturePanel.value) openingApprovalRevision.value++
  if (routingViewAllowed.value) void routing.refresh()
  cargoRefreshKey.value++
  void refreshDocumentProjection()
  if (managementBusy.value) { managementRefreshPending=true; return }
  if (commonSaveBusy.value) return
  if (costBatchBusy.value) { costBatchRealtimePending = true; return }
  void refreshTrackingSnapshot()
  if (collaborationBusy.value) { collaborationRealtimePending = true; return }
  if (transitFormOpen.value && !transitBusy.value) {
    // Preserve the draft; reload the version so a concurrent mutation disables submission.
    return load(true)
  }
  if (transitBusy.value) return
  if (legSaving.value || workflowBusy.value) return
  if (legDirty.value || standardHubDraft.value) return load(true)
  if (associatedTeamsBusy.value) return
  if (associatedTeamsEditing.value) {
    // SignalR carries invalidations (including duplicates). Only a different persisted
    // case revision or revoked permission makes a draft stale.
    const id = caseId.value, actor = auth.userId, base = associatedTeamsSnapshot.value?.version
    return operationsApi.associatedTeams(id).then(snapshot => {
      if (id === caseId.value && actor === auth.userId && associatedTeamsEditing.value &&
          !associatedTeamsBusy.value && (snapshot.version !== base || !snapshot.canManage))
        associatedTeamsStale.value = true
    }).catch(() => {
      if (id === caseId.value && actor === auth.userId && associatedTeamsEditing.value) associatedTeamsStale.value = true
    })
  }
  if (originPlanningSaving.value) { originRealtimePending = true; return }
  if (documentationSaving.value) return
  if (originEditing.value) return refreshOriginSnapshot().then(() => {})
  if (documentationEditing.value) return refreshDocumentationDraft().then(() => {}).catch(() => {})
  if (selectedTab.value === 'COORDINACION_ORIGEN' && record.value && !requestingReview.value && !teamNote.value.trim() && !editing.value && !saving.value)
    return refreshOriginSnapshot().then(() => {})
  if (originPlanningDirty.value || cargoEdit.value || cargoBusy.value) { originPlanningStale.value = true; return }
  if (weightDirty.value || originWeightSaving.value) {
    originWeightStale.value = true
    return
  }
  if (requestingReview.value || reviewComment.value.trim() || teamNote.value.trim()) {
    reviewDraftChanged.value = true
    return
  }
  if (editing.value || saving.value) {
    serverChangedWhileEditing.value = true
    return
  }
  return load(true)
})
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => {
  originAutosaveFailed.value = false
  originRealtimePending = false
  originPartialSnapshot = false
  originEditing.value = false
  generalEditing.value = false; canEditGeneral.value = false
  caseEditContext.value = null; associatedTeamsSnapshot.value = null; associatedTeamsEditing.value = false; associatedTeamsBusy.value = false; associatedTeamsStale.value = false; associatedTeamsDraft.value = []; associatedTeamsError.value = ''
  ++originRouteSequence
  originRouteCatalogs.value = { pol: [], poe: [], pod: [] }
  originProviderCatalogs.value = { carrier: [], agent: [] }
  originEquipmentCatalogs.value = {}
  originTeams.value = []; originTeamError.value = ''
  originRouteLoading.value = false
  originRouteError.value = ''
  originPickupCatalog.value = []; originPickupCatalogError.value = ''
  ++originCatalogSequence
  originCatalogOptions.value = { whs: [], carrier: [], roadCarrier: [], airConnectionAirport: [] }
  originCatalogError.value = { whs: '', carrier: '', roadCarrier: '', airConnectionAirport: '' }
  originCatalogBusy.value = { whs: false, carrier: false, roadCarrier: false, airConnectionAirport: false }
  for (const { key } of originPartyRoles) {
    ++originPartySequence[key]
    originPartyOptions.value[key] = []
    originPartyErrors.value[key] = ''
    originPartyBusy.value[key] = false
  }
})
watch([selectedTab, () => record.value?.id], () => {
  if (selectedTab.value === 'COORDINACION_ORIGEN' && record.value && level('COORDINACION_ORIGEN') === 'EDITABLE') void loadOriginRouteCatalogs()
}, { flush: 'post' })
watch([selectedTab, () => record.value?.id, () => record.value?.version, originMaritimeProfile, originRoadProfile, originAirProfile], () => {
  if (record.value)
    for (const { key } of originPartyRoles) void loadOriginPartyOptions(key)
}, { flush: 'post' })
watch([selectedTab, () => record.value?.id, () => record.value?.version, originMaritimeProfile, originRoadProfile, originAirProfile, () => originRouteDraft.value.pol, () => originRouteDraft.value.poe, () => originProfileCurrent.value?.profile.isUnitedStates], () => {
  if (selectedTab.value === 'COORDINACION_ORIGEN' && (originMaritimeProfile.value || originRoadProfile.value || originAirProfile.value) && record.value) void loadOriginCatalogs()
}, { flush: 'post' })
watch([() => originRouteDraft.value.transportType, () => originRouteDraft.value.pol, () => originRouteDraft.value.poe], () => {
  if (generalEditing.value && originEditing.value) void loadOriginCatalogs()
}, { flush: 'post' })
function canLeaveCaseEdit() {
  if (cargoBusy.value) { error.value = 'Finalice o descarte la edición de mercancías antes de salir.'; return false }
  if (originPlanningSaving.value || associatedTeamsBusy.value || commonDraft.value || destinationDraft.value || transitFormOpen.value || (originEditing.value && (originPlanningDirty.value || weightDirty.value || cargoEdit.value || originGcfDirty.value)) || documentationEditing.value || associatedTeamsEditing.value) {
    error.value = 'Guarde o descarte los cambios del expediente antes de salir.'
    return false
  }
  return true
}
function warnPendingOperationalEdit(event: BeforeUnloadEvent) {
  if ((originEditing.value && (originPlanningDirty.value || weightDirty.value || cargoEdit.value || originGcfDirty.value)) ||
      documentationEditing.value || commonDraft.value || destinationDraft.value || transitFormOpen.value || cargoBusy.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', warnPendingOperationalEdit))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnPendingOperationalEdit))
onBeforeRouteLeave(canLeaveCaseEdit)
onBeforeRouteUpdate(canLeaveCaseEdit)
onBeforeUnmount(() => { ++reviewGeneration })
watch(() => record.value?.status, status => { if (status === "CANCELLED") { generalEditing.value = false; originEditing.value = false; editing.value = false; canEditGeneral.value = false } })
watch([caseId, () => auth.userId], () => { reviewCargoOpen.value = false; reviewRouteOpen.value = false; ++reviewGeneration; requestingReview.value = false; reviewFeedback.value = ''; leaving = false; ++sequence; access.value = []; record.value = null; workspace.value = null; originProfile.value = null; originProfileError.value = false; carrierSyncStatus.value = null; carrierSyncUnavailable.value = false; itinerary.value = null; destinationNavigation.value = null; destinationNavigationError.value = false; itineraryError.value = ''; legDraft.value = null; legSaving.value = false; legStale.value = false; protectedDocuments.value = null; protectedDocumentsError.value = false; protectedDownloadBusy.value = null; protectedDownloadError.value = ''; selectedTab.value = returnedPricingReviewId.value || route.query.commercialReview === '1' ? 'QUO' : 'RESUMEN'; comparisonFilter.value = 'ATTENTION'; quoSection.value = 'summary'; reviewComment.value = ''; reviewDraftChanged.value = false; void load() }, { immediate: true })
watch(() => route.query.commercialReview, value => {
  if (value === '1') {
    selectedTab.value = 'QUO'
    quoSection.value = 'summary'
  }
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1700px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <div class="flex items-center">
      <RouterLink to="/operations/cases" class="inline-flex items-center gap-2 text-sm font-bold text-[var(--dh-primary)] hover:underline">
        <ArrowLeft class="h-4 w-4" /> Todos los trámites
      </RouterLink>
    </div>
    <DhPageHeader :title="record?.idtra || 'Expediente operativo'" subtitle="Centro de control operativo" :icon="FolderOpen" :hide-excel-export="true">
      <template #actions>
        <DhBadge v-if="record" :variant="record.status === 'CANCELLED' || confirmedHold ? 'danger' : 'primary'">{{ record.status === 'CANCELLED' ? 'Cancelado' : confirmedHold ? 'HOLD · En espera' : routing.state.execution ? routingLabel(routing.state.execution.state) : currentDepartmentStatus }}</DhBadge>
        <DhBadge v-if="record?.isUrgent" variant="danger">CARGA URGENTE</DhBadge>
        <DhBadge v-if="record?.sourceQuoteId" :variant="commercialVariant">{{ commercialLabel }}</DhBadge>
        <DhButton v-if="record?.canManageUrgency" variant="secondary" :icon="Flag"
          :label="record.isUrgent ? 'Quitar urgencia' : 'Marcar como urgente'"
          :loading="urgencySaving" :disabled="urgencySaving" @click="toggleUrgency" />
        <DhButton variant="secondary" :icon="RefreshCw" label="Actualizar" :loading="loading" :disabled="originEditing || documentationEditing || transitFormOpen || !!commonDraft || !!destinationDraft || cargoBusy" @click="load()" />
        <RouterLink v-if="record && canEditSummary && selectedTab === 'RESUMEN'" :to="{ name: 'operations-case-edit', params: { id: record.id } }">
          <DhButton :icon="Pencil" label="Completar o modificar apertura" />
        </RouterLink>
      </template>
    </DhPageHeader>
    <p v-if="urgencyFeedback" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ urgencyFeedback }}</p>
    <p v-if="urgencyError" role="alert" class="text-sm text-[var(--dh-text)]">{{ urgencyError }}</p>
    <DhCard v-if="record?.status === 'CANCELLED'" padding="sm" title="Cancelación del trámite">
      <DhBadge variant="danger">Cancelado</DhBadge>
      <p class="mt-2 whitespace-pre-wrap break-words text-sm">{{ record.cancellationReason || 'Motivo no registrado' }}</p>
      <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ record.cancelledByName || 'Usuario no registrado' }} · {{ formatCaseLastUpdate(record.cancelledAtUtc) }}</p>
    </DhCard>
    <DhModal :open="taskOpen" :title="taskTarget ? 'Modificar actividad' : 'Crear actividad'" @close="!collaborationBusy && (taskOpen = false)">
      <div class="space-y-3">
        <p class="text-sm">{{ collabTeam(taskTeamId) }}</p>
        <DhSelect v-model="manualStage" :options="manualStageOptions" :disabled="!!taskTarget" label="Etapa" />
        <DhInput v-model="taskTitle" label="Actividad" :maxlength="200" />
        <DhTextarea v-model="taskDetails" label="Detalle" :rows="3" />
        <DhSelect v-model="manualAssignee" :options="manualAssigneeOptions" label="Responsable" />
        <DhInput v-model="manualDue" type="datetime-local" label="Fecha límite (opcional)" />
        <DhCheckbox v-model="manualBlocking" label="Bloquea el avance de etapa" />
      </div>
      <template #footer><DhButton :loading="collaborationBusy" :disabled="!taskTeamId || !taskTitle.trim() || !manualStage || !manualAssignee" label="Guardar actividad" @click="saveTask" /></template>
    </DhModal>
    <DhModal :open="!!ftlChecklistEvidenceTarget" :title="checklistDisplayTitle(ftlChecklistEvidenceTarget?.title || 'Registrar evidencia')" @close="!collaborationBusy && (ftlChecklistEvidenceTarget = null)">
      <div class="space-y-3">
        <DhInput v-if="ftlEvidenceNeedsDate" v-model="ftlChecklistEventDate" type="date" label="Fecha real del evento" />
        <DhTextarea v-model="ftlChecklistEvidence" label="Resultado, referencia de evidencia y observaciones" :rows="4" />
        <p v-if="ftlChecklistEvidenceTarget?.ruleCode === 'TRANSIT_2027_TER_10'" class="text-sm text-[var(--dh-text-muted)]">Indique cada cruce, su fecha, resultado e incidencias; no registre cruces futuros como realizados.</p>
      </div>
      <template #footer>
        <DhButton variant="secondary" :disabled="collaborationBusy" @click="ftlChecklistEvidenceTarget = null">Cancelar</DhButton>
        <DhButton :disabled="collaborationBusy || !ftlChecklistEvidence.trim() || (ftlEvidenceNeedsDate && !ftlChecklistEventDate)" @click="saveFtlChecklistEvidence">Confirmar evidencia</DhButton>
      </template>
    </DhModal>
    <DhModal :open="!!cancellationTarget" title="Eliminar actividad" @close="!collaborationBusy && (cancellationTarget = null)">
      <p class="text-sm">Se retirará del checklist aplicable y se conservará el historial de auditoría. ¿Desea continuar?</p>
      <template #footer><DhButton :loading="collaborationBusy" label="Eliminar actividad" @click="cancelTask" /></template>
    </DhModal>
    <DhCard v-if="record && collaboration?.caseId === record.id" data-operations-special-instructions padding="sm" title="Instrucciones especiales" :icon="ClipboardList">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <DhBadge v-if="openInstructions" variant="warning">{{ openInstructions }} instrucciones pendientes</DhBadge>
        <DhButton v-if="canCreateInstruction" size="sm" :icon="Plus" label="Agregar instrucción" @click="openInstruction()" />
      </div>
      <p v-if="level('RESUMEN') !== 'LOCKED' && level('RESUMEN') !== 'NOT_APPLICABLE' && typeof openingData.observations === 'string' && openingData.observations.trim()" class="mt-2 whitespace-pre-wrap break-words text-sm">Observaciones de apertura: {{ openingData.observations }}</p>
      <p v-if="!collaboration.instructions.length" class="mt-2 text-sm text-[var(--dh-text-muted)]">Sin instrucciones especiales</p>
      <div v-for="instruction in collaboration.instructions" :key="instruction.id" class="border-b border-[var(--dh-border)] py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="font-semibold">{{ instruction.teamName || collabTeam(instruction.teamId) }}</p>
          <DhBadge :variant="instruction.status === 'COMPLETED' ? 'success' : 'warning'">{{ statusLabel(instruction.status) }}</DhBadge>
        </div>
        <p class="whitespace-pre-wrap break-words text-sm">{{ instruction.body }}</p>
        <p class="text-xs text-[var(--dh-text-muted)]">Registrado: {{ collabName(instruction.createdBy) }} · {{ formatCaseLastUpdate(instruction.createdAtUtc) }}</p>
        <p v-if="instruction.updatedAtUtc" class="text-xs text-[var(--dh-text-muted)]">Modificado: {{ collabName(instruction.updatedBy || null) }} · {{ formatCaseLastUpdate(instruction.updatedAtUtc) }}</p>
        <div v-for="item in instruction.followups" :key="item.id" class="mt-2 rounded-xl bg-[var(--dh-input)] p-2 text-sm">
          <p class="whitespace-pre-wrap break-words">{{ item.body }}</p><p class="text-xs text-[var(--dh-text-muted)]">{{ statusLabel(item.status) }} · {{ collabName(item.createdBy) }} · {{ formatCaseLastUpdate(item.createdAtUtc) }}</p>
        </div>
        <div class="mt-2 flex flex-wrap gap-2">
          <DhButton v-if="canFollowInstruction(instruction)" size="sm" variant="secondary" label="Registrar seguimiento" :disabled="collaborationBusy" @click="openFollowup(instruction)" />
          <DhButton v-if="canManageInstruction(instruction)" size="sm" variant="secondary" label="Editar" :disabled="collaborationBusy" @click="openInstruction(instruction)" />
          <DhButton v-if="canManageInstruction(instruction)" size="sm" variant="secondary" label="Eliminar" :disabled="collaborationBusy" @click="instructionDeleteTarget = instruction" />
        </div>
      </div>
    </DhCard>
    <Teleport v-if="originEditing && routeEditorHost" :to="routeEditorHost">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" :class="{ 'pointer-events-none': originPlanningSaving }" :aria-busy="originPlanningSaving">
              <DhSelect v-for="key in visibleOriginRouteKeys" :key="key" :label="originRouteDraft.transportType === 'AIR' ? (key === 'pol' ? 'Aeropuerto de origen (IATA)' : 'Aeropuerto de destino (IATA)') : originRouteDraft.transportType === 'ROAD' ? (key === 'pol' ? 'Origen / POL' : key === 'poe' ? 'Entrada / POE' : 'Destino final / POD (opcional)') : originRouteLabels[key]" :model-value="originRouteDraft[key]" :options="originRouteOptions(key)" searchable :disabled="originRouteLoading" @update:model-value="originRouteDraft[key] = String($event)" />
              <div v-if="originLegacyRoadDestination"><p class="text-xs text-[var(--dh-text-muted)]">Destino histórico registrado</p><p class="text-sm font-semibold">{{ originLegacyRoadDestination }}</p></div>
              <DhSelect v-model="originRouteDraft.incoterm" label="Incoterm" :options="originIncotermOptions" searchable />
              <DhSelect :model-value="originRouteDraft.transportType" label="Transporte" :options="originTransportOptions" @update:model-value="selectOriginTransport(String($event))" />
              <DhSelect :model-value="originRouteDraft.shipmentType" label="Tipo de embarque" :options="originShipmentOptions(originRouteDraft.transportType)" @update:model-value="selectOriginShipment(String($event))" />
              <DhSelect v-if="originCarrierVisible" v-model="originRouteDraft.carrier" label="Naviera" searchable :options="originProviderOptions('carrier')" :disabled="originRouteLoading" />
              <OperationsAirlineSelect v-if="originRouteDraft.transportType === 'AIR' && (generalEditing || !originAirProfile)"
                v-model="originDetailsDraft.values.airlineId" :saved-name="originDetailsDraft.values.airlineId === originDetailsBase.values.airlineId ? originRouteBase.airline : undefined" :disabled="originPlanningSaving" />
              <DhSelect v-if="generalEditing && originRouteDraft.transportType === 'ROAD' && canReadRoadSupplierCoverage" :model-value="originDetailsDraft.values.roadCarrier || ''" @update:model-value="originDetailsDraft.values.roadCarrier = String($event || '')" label="Transportista SRM" :options="originCatalogOptions.roadCarrier" searchable :disabled="originCatalogBusy.roadCarrier || !originRouteDraft.pol || !originRouteDraft.poe" />
              <p v-if="generalEditing && originRouteDraft.transportType === 'ROAD' && originCatalogError.roadCarrier" role="alert" class="col-span-full text-sm">{{ originCatalogError.roadCarrier }}</p>
              <DhSelect v-model="originRouteDraft.agent" label="Agente" searchable :options="originProviderOptions('agent')" :disabled="originRouteLoading" />
              <template v-if="originRouteDraft.incoterm === 'EXW'">
                <div class="col-span-full">
                  <PricingInlandServiceLocation :model-value="originPickupPoints[0] || {address:''}" :locations="originPickupPoints" kind="pickup" operational single-point incoterm-code="EXW" @update:locations="originRouteDraft.pickupPointsJson = JSON.stringify($event)" />
                  <p v-if="originPickupServicePresent" class="mt-2 text-sm font-semibold">Servicio de recolección registrado</p>
                  <DhSelect v-else v-model="originPickupServiceSelection" label="Servicio de recolección requerido (EXW)" :options="originPickupOptions" searchable />
                  <p v-if="originPickupCatalogError" class="text-xs" role="alert">{{ originPickupCatalogError }} <DhButton variant="secondary" size="sm" label="Reintentar" @click="loadOriginPickupCatalog" /></p>
                  <p v-if="!originExwPickupReady" class="mt-2 text-xs text-[var(--dh-text-muted)]">Guarda el punto de recolección y selecciona el servicio de catálogo antes de confirmar EXW.</p>
                </div>
              </template>
              <template v-if="originLtlProfile || originAirProfile">
                <div v-if="originRouteDraft.incoterm !== 'EXW'"><p class="text-xs text-[var(--dh-text-muted)]">Lugar de recolección registrado</p><p class="text-sm font-semibold">{{ openingField('pickupAddress', openingData) || 'Por confirmar' }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Lugar de entrega registrado</p><p class="text-sm font-semibold">{{ openingField('destinationAddress', openingData) || 'Por confirmar' }}</p></div>
              </template>
              <Teleport v-if="originNeedsPlannedEquipment && (reviewRouteOpen || generalEditing || originCargoHost)" :to="originCargoHost || routeEditorHost!" :disabled="generalEditing || reviewRouteOpen">
              <div v-if="originNeedsPlannedEquipment" class="col-span-full space-y-2">
                <div class="flex items-center justify-between"><p class="text-sm font-semibold">Equipos de transporte</p><DhButton size="sm" variant="secondary" :icon="Plus" label="Agregar equipo" @click="addOriginEquipment" /></div>
                <div v-for="(row,index) in originPlannedEquipment" :key="index" class="grid gap-2 sm:grid-cols-3">
                  <DhSelect searchable label="Tipo de equipo" :model-value="originEquipmentSelection(row) || (row.equipmentType ? 'saved:' + row.equipmentType : '')" :options="originEquipmentOptions(row)" @update:model-value="updateOriginEquipment(index, {equipmentCatalogId: String($event), equipmentType: originPlannedOptions.find(option => option.value === $event)?.label || ''})" />
                  <DhInput label="Cantidad" type="number" :min="1" :model-value="String(row.quantity)" @update:model-value="updateOriginEquipment(index, {quantity: Number($event)})" />
                  <DhButton variant="secondary" size="sm" label="Retirar equipo" @click="removeOriginEquipment(index)" />
                </div>
              </div>
              </Teleport>
              <template v-if="canEditOriginAssignment && editableAssignmentStage">
                <DhSelect :model-value="originRouteDraft.originTeamId" :label="generalEditing ? 'Equipo de la etapa activa' : 'Equipo operativo'" :options="originTeamOptions" searchable @update:model-value="selectOriginTeam(String($event))" />
                <p class="text-xs text-[var(--dh-text-muted)]">El operativo responsable se determina automáticamente por el pool del equipo.</p>
                <p v-if="originTeamError" role="alert" class="col-span-full text-sm">{{ originTeamError }}</p>
              </template>
              <p v-if="originClassificationDirty || originRouteChanged || originAssignmentChanged" class="col-span-full text-sm text-[var(--dh-text-muted)]">Confirme los cambios de ruta, transporte o equipo al finalizar la edición.</p>
              <p v-if="originRouteError" role="alert" class="col-span-full text-sm text-[var(--dh-text-muted)]">{{ originRouteError }}</p>
            </div>
    </Teleport>

    <p v-if="collaborationError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ collaborationError }}</p>
    <DhModal :open="!!polCorrectionDraft" title="Rectificar POL" @close="!polCorrectionBusy && (polCorrectionDraft=null)">
      <div v-if="polCorrectionDraft" class="space-y-3">
        <p class="text-sm">POL vigente: {{ openingField('pol',openingData) || 'Sin registrar' }}</p>
        <DhSelect :model-value="polCorrectionDraft.selected?.id || ''" label="POL correcto" searchable :options="polCorrectionCatalog.map(row=>({value:row.id,label:row.value}))" :disabled="polCorrectionBusy" @update:model-value="selectPolCorrection(String($event || ''))" />
        <DhTextarea v-model="polCorrectionDraft.reason" label="Motivo de la rectificación (obligatorio)" :rows="3" :disabled="polCorrectionBusy" />
        <p class="text-sm text-[var(--dh-text-muted)]">Únicamente corrige la referencia de Origen del mismo país; conserva los movimientos reales y las referencias históricas.</p>
        <p v-if="polCorrectionError" role="alert" class="text-sm">{{ polCorrectionError }}</p>
        <p v-if="polCorrectionDraft.version!==record?.version" role="alert" class="text-sm">El expediente cambió. Cancela y vuelve a consultar.</p>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton label="Cancelar" variant="secondary" :disabled="polCorrectionBusy" @click="polCorrectionDraft=null" />
          <DhButton label="Guardar rectificación" :loading="polCorrectionBusy" :disabled="!polCorrectionPayload" @click="savePolCorrection" />
        </div>
      </div>
    </DhModal>
    <DhModal :open="!!legConsolidationDraft" title="Asociar consolidado al tramo" @close="!legConsolidationBusy && (legConsolidationDraft=null)">
      <div v-if="legConsolidationDraft" class="space-y-3">
        <DhSelect v-model="legConsolidationDraft.scheduleId" label="Consolidado" searchable :options="legConsolidationOptions.map(row=>({value:row.id,label:itineraryOptionLabel(row)}))" :disabled="legConsolidationBusy" />
        <p v-if="legConsolidationError" role="alert" class="text-sm">{{ legConsolidationError }}</p>
        <p v-if="itineraryCurrent?.caseVersion!==legConsolidationDraft.caseVersion" role="alert" class="text-sm">El expediente cambió. Cancela y vuelve a consultar el tramo.</p>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton label="Cancelar" variant="secondary" :disabled="legConsolidationBusy" @click="legConsolidationDraft=null" />
          <DhButton label="Guardar" :loading="legConsolidationBusy" :disabled="!legConsolidationDraft.scheduleId || itineraryCurrent?.caseVersion!==legConsolidationDraft.caseVersion" @click="saveLegConsolidation" />
        </div>
      </div>
    </DhModal>
    <DhModal :open="equipmentExtraIndex !== null && !generalEditing" priority size="lg" title="Detalle histórico del equipo" @close="closeEquipmentExtra">
      <template v-if="equipmentExtraIndex !== null && originDetailsDraft.equipment[equipmentExtraIndex]">
        <p class="mb-3 text-sm text-[var(--dh-text-muted)]">Estos valores históricos no sustituyen las líneas de mercancías. Para registrar mercancías, use Datos de la carga.</p>
        <dl class="grid gap-3 sm:grid-cols-2">
          <div v-for="field in [{label:'Equipo',value:originEquipmentTypes?.[equipmentExtraIndex]},{label:'Contenedor / furgón',value:originContainerRows[equipmentExtraIndex]?.container},{label:'Marchamo',value:originContainerRows[equipmentExtraIndex]?.seal},{label:'Cargue',value:originContainerRows[equipmentExtraIndex]?.loaded},{label:'Peso histórico',value:originContainerRows[equipmentExtraIndex]?.weight},{label:'Volumen histórico',value:originContainerRows[equipmentExtraIndex]?.volume},{label:'Bultos históricos',value:originContainerRows[equipmentExtraIndex]?.packages},{label:'Tipo de bulto',value:originContainerRows[equipmentExtraIndex]?.packageType},{label:'Descripción registrada',value:originContainerRows[equipmentExtraIndex]?.description},{label:'Placa',value:originDetailsDraft.equipment[equipmentExtraIndex]?.vehiclePlate}]" :key="field.label"><dt class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</dt><dd class="break-words text-sm font-semibold">{{ field.value || 'Pendiente' }}</dd></div>
        </dl>
      </template>
      <template #footer><DhButton variant="secondary" label="Cerrar" @click="closeEquipmentExtra" /></template>
    </DhModal>
    <DhModal :open="!!transitHandoffForm" :title="transitHandoffLabel" @close="closeTransitForm">
      <div v-if="transitHandoffForm" class="space-y-3">
        <p class="text-sm">El arribo real ya está registrado. Se cerrará Tránsito y se entregará la operación al equipo de {{ transitHandoffPanama ? 'Panamá' : 'Destino' }}. La actividad de transferencia del checklist se completa automáticamente.</p>
        <p v-if="transitFormStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">El expediente cambió. Cierra y vuelve a consultar el estado vigente.</p>
        <p v-if="transitFormError" role="alert" class="text-sm">{{ transitFormError }}</p>
      </div>
      <template #footer><DhButton :loading="transitBusy" :disabled="transitFormStale || !transitHandoffReady" label="Confirmar transferencia" @click="submitTransitForm" /></template>
    </DhModal>
    <DhModal :open="!!quoteServiceDraft" :title="quoteServiceDraft?.remove ? 'Retirar servicios de la solicitud' : 'Añadir servicios para cotizar'" @close="!quoteServiceBusy && resetQuoteServiceProposal()">
      <div v-if="quoteServiceDraft" class="space-y-3">
        <DhMultiSelect v-model="quoteServiceDraft.catalogServiceIds" label="Servicios" :options="quoteServiceOptions" placeholder="Seleccione uno o varios servicios del catálogo" :show-selected-labels="true" :disabled="quoteServiceLoading || quoteServiceBusy || !quoteServiceOptions.length" />
        <p class="text-xs text-[var(--dh-text-muted)]">{{ quoteServiceDraft.catalogServiceIds.length }} servicio(s) seleccionado(s) · Máximo 50 por solicitud.</p>
        <p v-if="!quoteServiceLoading && !quoteServiceOptions.length && !quoteServiceError" class="text-xs text-[var(--dh-text-muted)]">No hay servicios adicionales disponibles en el catálogo.</p>
        <DhTextarea v-model="quoteServiceDraft.reason" label="Motivo de la solicitud" :rows="3" :disabled="quoteServiceBusy" />
        <p class="text-xs text-[var(--dh-text-muted)]">{{ quoteServiceDraft.reason.trim().length }} / 300 caracteres · Mínimo 10. Los servicios seleccionados se guardan juntos y se incorporan a las diferencias para enviar a Pricing sin modificar la QUO aceptada.</p>
        <p v-if="quoteServiceError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ quoteServiceError }}</p>
      </div>
      <template #footer><DhButton :label="'Guardar servicios (' + (quoteServiceDraft?.catalogServiceIds.length || 0) + ')'" :loading="quoteServiceBusy" :disabled="!quoteServiceValid" @click="saveQuoteServiceProposal" /></template>
    </DhModal>
    <DhModal :open="!!extraDraft" :title="extraDraft?.editing ? 'Editar cargo adicional' : 'Registrar cargos adicionales'" :size="extraDraft?.editing ? 'md' : 'lg'" @close="!extraBusy && resetExtraDraft()">
      <div v-if="extraDraft" class="space-y-3">
        <p v-if="extraLoading" class="text-sm text-[var(--dh-text-muted)]">Consultando costos y recargos aplicables al trámite…</p>
        <DhMultiSelect v-if="!extraDraft.editing" v-model="extraSelection" label="Rubros de costos y recargos" :options="extraOptions"
          placeholder="Seleccione uno o varios rubros" search-placeholder="Buscar rubros..." :disabled="extraBusy || extraLoading || !extraOptions.length" />
        <div v-for="form in extraForms" :key="form.lineId" class="rounded-xl border border-[var(--dh-border)] p-3 space-y-3">
          <div>
            <p class="text-sm font-semibold">{{ form.description }}</p>
            <p class="text-xs text-[var(--dh-text-muted)]">{{ form.supplierName || 'Proveedor no configurado en el catálogo' }} · {{ validExtraCurrency(form.currencyCode) ? form.currencyCode : 'Moneda pendiente de configurar' }} · {{ chargeBasisLabel(form.chargeBasis) }} · {{ form.quantity || 'Cantidad pendiente' }}</p>
            <p v-if="!validExtraCurrency(form.currencyCode)" role="alert" class="text-xs text-[var(--dh-text-muted)]">El rubro no tiene una moneda financiera válida en Config. Revisá el valor de la moneda en el catálogo.</p>
            <p v-if="!extraQuantity(form)" role="alert" class="text-xs text-[var(--dh-text-muted)]">Completá las mediciones del trámite antes de guardar.</p>
            <p v-if="form.supplierNeedsSelection && extraSupplierError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ extraSupplierError }}</p>
            <p v-if="form.supplierNeedsSelection && !form.supplierName && !extraSupplierError" class="text-xs text-[var(--dh-text-muted)]">Este rubro no tiene proveedor asignado. Seleccioná el proveedor real del cargo.</p>
          </div>
          <DhSelect v-if="form.supplierNeedsSelection && canSelectExtraSupplier" :model-value="form.supplierChoiceId" searchable label="Proveedor del cargo" :options="extraSupplierOptions" placeholder="Seleccione proveedor SRM" :disabled="extraBusy || extraLoading || !extraSupplierOptions.length" @update:model-value="setExtraSupplier(form, $event)" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DhSelect v-model="form.area" label="Área responsable" :options="extraAreaOptions" :disabled="extraBusy || extraDraft.editing || extraAreaOptions.length === 1" />
            <DhInput v-model="form.unitCost" type="number" min="0.0001" step="any" label="Costo unitario real" :disabled="extraBusy" />
          </div>
          <p class="text-sm font-semibold">Costo adicional total: {{ validExtraCurrency(form.currencyCode) ? form.currencyCode + ' ' + amountLabel(extraTotal(form)) : 'Moneda pendiente' }}</p>
          <DhTextarea v-model="form.reason" label="Justificación del cargo" :rows="2" :disabled="extraBusy" />
          <p class="text-xs text-[var(--dh-text-muted)]">{{ form.reason.trim().length }} / 300 caracteres · Justificación obligatoria · No modifica la QUO original.</p>
        </div>
        <p v-if="extraForms.length && !extraValid && !extraLoading && !extraStale" role="status" class="text-xs text-[var(--dh-text-muted)]">Para guardar, cada rubro debe tener moneda válida, proveedor, área, cantidad, costo real positivo y justificación de hasta 300 caracteres.</p>
        <p v-if="extraStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">La referencia cambió. Cierra el registro y revisa el expediente antes de volver a registrar cargos pendientes.</p>
        <p v-if="extraError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ extraError }}</p>
      </div>
      <template #footer><DhButton :loading="extraBusy" :disabled="!extraValid" :label="extraDraft?.editing ? 'Guardar cargo adicional' : 'Guardar cargos (' + extraForms.length + ')'" @click="saveAdditionalCost" /></template>
    </DhModal>
    <DhModal :open="!!checkDraft" :title="checkDraft?.status === 'MATCH' ? 'Confirmar costo' : checkDraft?.status === 'NOT_APPLICABLE' ? 'Solicitar exención del costo' : 'Registrar diferencia de costo'" @close="!checkBusy && (checkDraft = null)">
      <div v-if="checkDraft" class="space-y-3">
        <p class="font-semibold">{{ checkDraft.description }}</p>
        <p class="text-sm">Costo cotizado: {{ currency(checkDraft.currencyCode, checkDraft.currencyName) || 'Moneda pendiente' }} {{ amountLabel(checkDraft.quoted) }}</p>
        <p v-if="checkDraft.status === 'MATCH'" class="text-sm text-[var(--dh-text-muted)]">Se confirmará que el costo real coincide con la QUO aceptada.</p>
        <template v-else>
          <p class="text-sm text-[var(--dh-text-muted)]">{{ chargeBasisLabel(checkDraft.chargeBasis) }} · Cantidad {{ checkDraft.quantity ?? '—' }}</p>
          <p v-if="checkDraft.status === 'NOT_APPLICABLE'" class="text-sm">Solicita a Pricing que revise el rubro con costo de cero.</p>
          <template v-else>
            <DhInput v-model="checkActual" label="Nuevo costo solicitado (total del rubro)" :disabled="checkBusy" />
            <DhSelect v-if="currencyOptions.length" v-model="checkCurrency" label="Moneda del costo informado" :options="currencyOptions" :disabled="checkBusy" />
            <DhInput v-model="checkSupplier" label="Proveedor" :maxlength="200" :disabled="checkBusy" />
          </template>
          <p v-if="checkCurrencyChanged" class="text-sm">Cambio de moneda. Pricing conciliará los importes en sus respectivas monedas.</p>
          <p v-else class="text-sm font-semibold">Diferencia: {{ currency(checkDraft.currencyCode, checkDraft.currencyName) || 'Moneda pendiente' }} {{ amountLabel(checkDifference) }}</p>
          <DhTextarea v-model="checkReason" :label="checkDraft.status === 'NOT_APPLICABLE' ? 'Justificación obligatoria' : 'Motivo de la diferencia'" :rows="3" :disabled="checkBusy" />
          <p class="text-xs text-[var(--dh-text-muted)]">La diferencia se guardará en Operations y se incluirá en la comparación comercial para la solicitud consolidada a Pricing.</p>
        </template>
        <p v-if="checkError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ checkError }}</p>
      </div>
      <template #footer><DhButton :loading="checkBusy" :disabled="!checkDraftValid || checkBusy" :label="checkDraft?.status === 'MATCH' ? 'Confirmar costo' : checkDraft?.status === 'NOT_APPLICABLE' ? 'Guardar justificación' : 'Guardar diferencia'" @click="saveCostCheck" /></template>
    </DhModal>
    <DhModal :open="!!attachmentTarget" title="Adjuntar documentos a anotación" @close="!collaborationBusy && (attachmentTarget = null)">
      <div class="space-y-3">
        <DhDropZone title="Arrastre los documentos aquí" description="PDF · hasta 10 archivos por carga" accept=".pdf,application/pdf" multiple :disabled="collaborationBusy || !!attachmentRegistration" browse-label="Seleccionar archivos" @files="queueAttachments" @rejected="collaborationError = 'Solo se admiten PDF e imágenes PNG, JPG, GIF o WebP.'" />
        <div v-for="(file,index) in queuedFiles" :key="index" class="flex items-center justify-between gap-2 text-sm">
          <span class="break-all">{{ file.name }}</span><DhButton variant="secondary" size="sm" label="Quitar" :disabled="collaborationBusy || !!attachmentRegistration" @click="queuedFiles = queuedFiles.filter((_,i) => i !== index)" />
        </div>
        <p v-if="attachmentRegistration" class="text-xs text-[var(--dh-text-muted)]">Archivo cargado; falta confirmar su asociación privada. Puede reintentar sin volver a subirlo.</p>
      </div>
      <template #footer><DhButton :loading="collaborationBusy" :disabled="!queuedFiles.length && !attachmentRegistration" label="Guardar adjuntos" @click="saveAttachments" /></template>
    </DhModal>
    <DhModal :open="instructionOpen" :title="instructionEditTarget ? 'Editar instrucción especial' : 'Agregar instrucción especial'" @close="!collaborationBusy && closeInstruction()">
      <div class="space-y-3">
        <DhTextarea v-model="instructionText" label="Instrucción específica" :rows="4" />
        <DhMultiSelect v-if="!instructionEditTarget" v-model="instructionTeams" :options="managerOptions" label="Equipos responsables" />
      </div>
      <template #footer><DhButton :loading="collaborationBusy" :disabled="!instructionText.trim() || instructionText.trim().length > 10000 || !instructionTeams.length" label="Guardar instrucción" @click="saveInstruction" /></template>
    </DhModal>
    <DhModal :open="!!instructionDeleteTarget" title="Eliminar instrucción especial" @close="!collaborationBusy && (instructionDeleteTarget = null)">
      <p>¿Eliminar esta instrucción especial? Se conservará su historial de auditoría.</p>
      <template #footer><DhButton :loading="collaborationBusy" label="Confirmar eliminación" @click="deleteInstruction" /></template>
    </DhModal>
    <DhModal :open="!!followupTarget" title="Registrar seguimiento" @close="!collaborationBusy && (followupTarget = null)">
      <div class="space-y-3">
        <DhTextarea v-model="followupText" label="Seguimiento" :rows="4" />
        <DhSelect v-model="followupStatus" :options="instructionStatusOptions" label="Estado" />
      </div>
      <template #footer><DhButton :loading="collaborationBusy" :disabled="!followupText.trim()" label="Guardar seguimiento" @click="saveFollowup" /></template>
    </DhModal>
    <DhModal :open="changeCustomerOpen && !!changeCustomerDraft" title="Modificar cliente" size="lg" @close="closeCustomerChange">
      <div v-if="changeCustomerDraft" class="space-y-4">
        <div class="grid gap-3 sm:grid-cols-2">
          <div><p class="text-xs text-[var(--dh-text-muted)]">Cuenta actual</p><p class="font-semibold">{{ accountName || readable(openingData.clientName) }}</p></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">División actual</p><p class="font-semibold">{{ openingData.crmDivisionName || 'Cuenta general' }}</p></div>
        </div>
        <div class="flex items-end gap-2">
          <DhInput class="min-w-0 flex-1" v-model="changeCustomerQuery" label="Buscar cuenta o división" placeholder="Nombre, identificación o ID CRM" :disabled="changeCustomerBusy" @keyup.enter="searchCustomerOptions" />
          <DhButton label="Buscar" variant="secondary" :loading="changeCustomerLoading" :disabled="changeCustomerBusy" @click="searchCustomerOptions" />
        </div>
        <DhSelect label="Nueva división" :model-value="changeCustomerDraft.divisionId || 'general'" :options="customerChangeDivisionOptions" :disabled="!mayChangeDivision || changeCustomerBusy || changeCustomerLoading" searchable @update:model-value="chooseCustomerDivision" />
        <DhSelect label="Nueva cuenta CRM" :model-value="changeCustomerDraft.accountId" :options="customerChangeAccountOptions" :disabled="!mayChangeAccount || changeCustomerBusy || changeCustomerLoading" searchable @update:model-value="changeCustomerDraft.accountId = String($event)" />
        <DhTextarea v-model="changeCustomerDraft.reason" label="Motivo obligatorio" :rows="3" :disabled="changeCustomerBusy" />
        <p v-if="record?.version !== changeCustomerDraft.expectedVersion" role="alert" class="text-sm text-red-500">La versión del expediente cambió. Cancela y vuelve a abrir la modificación.</p>
        <p v-if="changeCustomerError" role="alert" class="text-sm text-red-500">{{ changeCustomerError }}</p>
      </div>
      <template #footer>
        <DhButton variant="secondary" label="Cancelar" :disabled="changeCustomerBusy" @click="closeCustomerChange" />
        <DhButton label="Guardar cambios" :loading="changeCustomerBusy" :disabled="!customerChangeValid || changeCustomerLoading" @click="persistCustomerChange" />
      </template>
    </DhModal>
    <DhModal :open="customerDialog" title="Notificar estado al cliente" @close="!customerBusy && (customerDialog = false)">
      <div class="space-y-3">
        <p class="text-sm">Estado: <strong>{{ customerDraft?.label }}</strong></p>
        <DhMultiSelect v-model="customerContactIds" :options="customerContactOptions" label="Contactos destinatarios" :disabled="customerBusy" />
        <DhDropZone title="Arrastre los documentos aquí" description="PDF · hasta 10 documentos y 5 MiB en total" accept=".pdf,application/pdf" multiple :disabled="customerBusy" browse-label="Seleccionar archivos" @files="queueCustomerFiles" @rejected="customerError = 'Solo se admiten PDF.'" />
        <div v-for="(file,index) in customerFiles" :key="index" class="flex items-center justify-between gap-2 text-sm"><span class="break-all">{{ file.name }}</span><DhButton variant="secondary" size="sm" label="Quitar" :disabled="customerBusy" @click="customerFiles=customerFiles.filter((_,i)=>i!==index)" /></div>
        <p class="text-xs text-[var(--dh-text-muted)]">Al confirmar, el sistema solicitará el envío de un correo real a los contactos seleccionados, con estos adjuntos.</p>
        <p v-if="customerError" role="alert" class="text-sm text-red-500">{{ customerError }}</p>
      </div>
      <template #footer><DhButton :loading="customerBusy" :disabled="!customerContactIds.length" label="Confirmar envío" @click="sendCustomerNotification" /></template>
    </DhModal>
    <DhModal :open="customerStatusLeaveOpen" title="Cambios sin guardar" size="sm" priority @close="resolveCustomerStatusLeave(false)">
      <p class="text-sm text-[var(--dh-text)]">Hay cambios sin guardar en Status Cliente o Número de tracking. Si salís del expediente, se descartarán.</p>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton label="Cancelar" variant="secondary" @click="resolveCustomerStatusLeave(false)" />
          <DhButton label="Salir sin guardar" variant="danger" @click="resolveCustomerStatusLeave(true)" />
        </div>
      </template>
    </DhModal>
    <DhModal :open="customerStatusHistoryOpen" title="Historial de Status Cliente / Notas para el cliente" @close="customerStatusHistoryOpen = false">
      <div v-for="entry in statusSnapshot?.history || []" :key="entry.id" class="border-t border-[var(--dh-border)] py-2"><p class="text-xs text-[var(--dh-text-muted)]">{{ statusSnapshot?.people[entry.actorUserId ?? ''] || collabName(entry.actorUserId) }} · {{ dateLabel(entry.occurredAtUtc) }}</p><p class="whitespace-pre-wrap break-words text-sm">{{ historyBody(entry.afterJson) }}</p></div>
    </DhModal>
    <div v-if="error" role="alert" class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{{ error }}</div>
    <div v-if="serverChangedWhileEditing" role="alert" class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
      Otro usuario modificó el trámite. Actualice para revisar la nueva versión antes de guardar.
      <DhButton size="sm" variant="secondary" label="Recargar" @click="serverChangedWhileEditing = false; load()" />
    </div>
    <DhCard v-if="route.query.openingApproved === 'assigned' || route.query.openingApproved === 'pending'" padding="sm" role="status">{{ route.query.openingApproved === 'assigned' ? 'Apertura aprobada y asignada a Coordinación Origen.' : 'Apertura aprobada. La asignación a Coordinación Origen está pendiente de confirmación del pool.' }}</DhCard>
    <div v-if="message" role="status" class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{{ message }}</div>
    <div v-if="comparison?.pricingPending" role="alert" class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
      <strong>Revisión comercial pendiente:</strong> {{ discrepancyCount ? discrepancyCount + ' diferencia(s) comercial(es) requieren seguimiento en Pricing.' : comparison.pendingServices ? comparison.pendingServices + ' servicio(s) requieren seguimiento en Pricing.' : 'La solicitud está pendiente de resolución o confirmación.' }}
    </div>
    <div v-if="loading && !record" class="rounded-2xl bg-[var(--dh-input)] p-8 text-center text-[var(--dh-text-muted)]">Cargando expediente operativo…</div>

    <template v-if="record && workspace">
      <DhModal :open="!!workflowAction" :title="workflowActionTitle" @close="!workflowBusy && (workflowAction = null)">
        <div v-if="workflowAction" class="space-y-3">
          <template v-if="workflowAction.kind === 'DEPARTURE' || workflowAction.kind === 'ARRIVAL'">
            <DhInput  :model-value="originInstantLocal(workflowAction.actualAt)" type="datetime-local" :label="'Fecha y hora real'" :disabled="workflowBusy" @update:model-value="workflowAction.actualAt = originInstantWithLocal(workflowAction.actualAt, $event)" />
            <DhSelect :model-value="originInstantOffset(workflowAction.actualAt)" :options="originInstantOffsetOptions(workflowAction.actualAt)" label="Zona horaria (UTC)" :disabled="workflowBusy || !originInstantLocal(workflowAction.actualAt)" @update:model-value="workflowAction.actualAt = originInstantWithOffset(workflowAction.actualAt, String($event ?? ''))" />
          </template>
          <template v-if="workflowAction.kind === 'DESTINATION'">
            <template v-for="phase in destinationFieldGroups(workflowAction.fieldCodes)" :key="phase.key">
              <DhCard v-if="phase.fields.length" padding="sm" :title="phase.title">
                <div class="grid gap-3 sm:grid-cols-2">
                  <template v-for="field in phase.fields" :key="field.code">
                    <div v-if="destinationProfileShared(workflowAction.legId,field.code)" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }} · Destino común</p><p class="break-words text-sm">{{ workflowAction.fields[field.code] || 'Pendiente en Destino' }}</p></div>
                    <DhInput v-else-if="destinationFieldType(field.code) === 'date'" :type="destinationFieldType(field.code)" :model-value="workflowAction.fields[field.code] ?? ''" :label="field.label" @update:model-value="workflowAction.fields[field.code] = $event" />
                    <DhTextarea v-else :model-value="workflowAction.fields[field.code] ?? ''" :label="field.label" :rows="2" @update:model-value="workflowAction.fields[field.code] = $event ?? ''" />
                  </template>
                </div>
              </DhCard>
            </template>
          </template>
          <DhTextarea v-model="workflowAction.evidence" label="Referencia de evidencia y observaciones" :rows="3" />
          <p v-if="workflowError" role="alert" class="text-sm">{{ workflowError }}</p>
          <p v-if="workflowAction.caseVersion !== itineraryCurrent?.caseVersion" class="text-sm text-[var(--dh-text-muted)]">El expediente cambió. Vuelve a abrir esta acción para revisar la versión vigente.</p>
        </div>
        <template #footer><DhButton label="Confirmar y guardar" :disabled="!workflowCanSubmit" :loading="workflowBusy" @click="submitWorkflowAction" /></template>
      </DhModal>

      <DhCard v-if="returnedPricingReviewId && auth.hasScope('operations.cost.read')" padding="sm" title="Resultado de la modificación de Pricing">
        <div class="flex flex-wrap items-center justify-between gap-3" role="status">
          <div>
            <DhBadge :variant="returnedPricingReview?.status === 'RESOLVED_MODIFIED' ? 'success' : 'warning'">
              {{ returnedPricingReview?.status === 'RESOLVED_MODIFIED' ? 'Tarifa modificada · costos conciliados' : 'Conciliación pendiente de verificar' }}
            </DhBadge>
            <p class="mt-2 text-sm">{{ returnedPricingReview?.decisionReason || 'Operations está verificando la revisión. Los montos aún no se consideran coincidentes.' }}</p>
            <p v-if="returnedPricingReview?.status === 'RESOLVED_MODIFIED'" class="mt-1 text-xs text-[var(--dh-text-muted)]">Se conservó la aceptación comercial original. Los otros campos pendientes mantienen su estado.</p>
          </div>
          <DhButton v-if="returnedPricingReview?.status !== 'RESOLVED_MODIFIED'" size="sm" variant="secondary" :icon="RefreshCw" label="Verificar conciliación" @click="load(true)" />
        </div>
      </DhCard>
      <DhCard v-if="confirmedHold" padding="sm" title="Trámite en HOLD" subtitle="Estado informado por Operations. Consulta el seguimiento comercial antes de continuar.">
        <div class="flex flex-wrap items-center justify-between gap-3" role="status">
          <DhBadge variant="danger">HOLD · En espera</DhBadge>
          <DhButton v-if="record.sourceQuoteId && canOpenComparison" variant="secondary" size="sm" label="Consultar revisión comercial" @click="selectCaseTab('QUO')" />
        </div>
      </DhCard>
      <DhCard v-if="selectedTab !== 'RESUMEN'" padding="sm"><div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="min-w-0">
          <p class="text-xs font-bold text-[var(--dh-text-muted)]">Cliente</p>
          <p class="mt-1 break-words font-bold">{{ accountName || String(openingData.clientName || '') || 'Nombre pendiente de CRM' }}</p>
          <p class="mt-1 break-words text-xs text-[var(--dh-text-muted)]">Ejecutivo: {{ clientExecutiveName || String(openingData.executiveName || '') || responsibleName(record.executiveUserId) }}</p>
          <p class="text-xs text-[var(--dh-text-muted)]">División: {{ openingData.crmDivisionName || 'Cuenta general' }}</p>
          <RouterLink :to="`/crm/accounts/${record.accountId}`" class="text-xs text-[var(--dh-primary)] hover:underline">Consultar cuenta CRM</RouterLink>
          <DhButton v-if="mayChangeCustomer" class="mt-2" label="Modificar cliente" variant="secondary" size="sm" :icon="Pencil" :disabled="editing || originEditing || documentationEditing" @click="openCustomerChange" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-[var(--dh-text-muted)]">Ruta y procedencia</p>
          <div class="mt-1 flex flex-wrap gap-1"><DhBadge variant="primary">{{ record.modalityCode }}</DhBadge><DhBadge variant="neutral">{{ record.apertureType === 'AUTOMATIC' ? 'Automática' : 'Manual' }}</DhBadge><DhBadge v-if="openingField('incoterm', openingData)" variant="neutral">{{ openingField('incoterm', openingData) }}</DhBadge></div>
          <p class="mt-2 break-words text-sm font-semibold">{{ openingData.pol || countryLabel(record.originCountryCode, openingData.pol) || 'Pendiente' }} → {{ openingData.pod || countryLabel(record.destinationCountryCode, openingData.pod) || 'Pendiente' }}</p>
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-[var(--dh-text-muted)]">Departamento y responsable</p>
          <p class="mt-1 font-bold">{{ currentResponsibility ? summaryDepartmentLabel(currentResponsibility.departmentCode) : 'Sin etapa efectiva visible' }}</p>
          <p v-if="currentResponsibility" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ currentResponsibility.teamName || 'Equipo sin asignar' }}</p>
          <p v-if="currentResponsibility" class="mt-1 text-xs font-semibold">{{ responsibleName(currentResponsibility.assignedUserId) }}</p>
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-[var(--dh-text-muted)]">Estado operativo</p>
          <DhBadge class="mt-1" :variant="record.status === 'CANCELLED' || confirmedHold ? 'danger' : 'primary'">{{ currentDepartmentStatus }}</DhBadge>
          <p class="mt-2 text-xs text-[var(--dh-text-muted)]">Actualizado: {{ formatCaseLastUpdate(record.updatedAtUtc) }}</p>
          <p class="text-xs text-[var(--dh-text-muted)]">Versión {{ record.version }}</p>
        </div>
      </div></DhCard>

      <div v-if="selectedTab === 'RESUMEN'" class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="break-words text-sm font-semibold">{{ accountName || readable(openingData.clientName) || 'Nombre pendiente de CRM' }}</p>
          <p class="text-xs text-[var(--dh-text-muted)]">División: {{ openingData.crmDivisionName || 'Cuenta general' }}</p>
          <p class="text-xs text-[var(--dh-text-muted)]">Ejecutivo: {{ clientExecutiveName || responsibleName(record.executiveUserId) }}</p>
          <RouterLink :to="`/crm/accounts/${record.accountId}`" class="text-xs text-[var(--dh-primary)] hover:underline">Consultar cuenta CRM</RouterLink>
        </div>
        <DhButton v-if="mayChangeCustomer" label="Modificar cliente" variant="secondary" size="sm" :icon="Pencil" :disabled="editing || originEditing || documentationEditing" @click="openCustomerChange" />
        <div class="flex flex-wrap items-center gap-2"><DhBadge variant="neutral">{{ record.apertureType === 'AUTOMATIC' ? 'Automática' : 'Manual' }}</DhBadge></div>
      </div>

      <DhCard v-if="routingViewAllowed && selectedTab === 'APERTURAS' && (routing.state.execution || routing.state.readFailed || routingPlanAllowed)" title="Ruta operativa" padding="compact" class="min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <DhBadge v-if="routing.state.execution" variant="primary">{{ routingLabel(routing.state.execution.state) }}</DhBadge>
            <DhBadge v-if="routing.state.execution?.requiresReview" variant="warning">Revisión requerida</DhBadge>
            <p v-if="routing.state.execution" class="mt-1 text-sm text-[var(--dh-text-muted)]">Etapas autorizadas de Aperturas: {{ collaboration?.openingStages?.length ?? 'Pendiente de consultar' }} · Versión {{ routing.state.execution.version }}</p>
            <p v-else class="text-sm text-[var(--dh-text-muted)]">La ruta se calcula al guardar o aprobar la apertura.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <DhButton v-if="routingPlanAllowed" :label="routing.state.open ? 'Cerrar revisión del itinerario' : 'Revisar itinerario'" variant="secondary" :disabled="routing.state.busy || editing || originEditing || documentationEditing || generalEditing || transitFormOpen || !!commonDraft || legDirty || !!standardHubDraft" @click="routing.show()" />
            <DhButton v-if="routing.state.readFailed" label="Reintentar" size="sm" variant="secondary" :icon="RefreshCw" :loading="routing.state.loading" @click="routing.refresh()" />
          </div>
        </div>
        <div class="mt-3 space-y-4" data-dynamic-routing aria-live="polite">
          <p v-if="routing.state.loading" class="text-sm text-[var(--dh-text-muted)]">Consultando instancias autorizadas…</p>
          <p v-if="routing.state.error" role="alert" class="break-words text-sm text-[var(--dh-text)]">{{ routing.state.error }}</p>
          <p v-if="routing.state.notice" role="status" class="text-sm">{{ routing.state.notice }}</p>
          <p v-if="routing.state.unavailable" class="text-sm text-[var(--dh-text-muted)]">La apertura aún no tiene un plan operativo registrado.</p>
          <p v-if="routing.state.execution?.requiresReview" role="alert" class="text-sm">Revisa los datos de la apertura y el itinerario para que el motor actualice la ruta.</p>
          <p v-if="routing.state.execution && !routing.stages.value.length" class="text-sm text-[var(--dh-text-muted)]">La ruta existe, pero no hay instancias visibles con tus permisos actuales.</p>
          <div v-if="routing.state.open && routing.planning.value" class="space-y-3 border-t border-[var(--dh-border)] pt-3">
            <h3 class="font-bold">Planificación de tramos</h3>
            <p class="text-sm text-[var(--dh-text-muted)]">Indica los tramos en orden; en una revisión conserva la identidad de los tramos ejecutados que devuelve el servidor. El servidor decide el alcance, las etapas, sus responsables y la validez de la propuesta. Sin tramos explícitos, el servidor puede calcular una ruta directa.</p>
            <p v-if="routing.state.catalogError" role="alert" class="text-sm">{{ routing.state.catalogError }}</p>
            <DhSelect :model-value="routing.state.entryHubServiceLineId" label="Servicio de transferencia en entrada (si corresponde)" :options="routingServiceOptions" :disabled="routing.state.busy" @update:model-value="routing.state.entryHubServiceLineId = String($event || '')" />
            <DhCard v-for="(leg,index) in routing.state.legs" :key="leg.id" padding="compact" class="min-w-0">
              <div class="mb-2 flex items-center justify-between gap-2">
                <h4 class="font-semibold">Tramo {{ index + 1 }}</h4>
                <DhButton label="Quitar" :icon="Trash2" variant="ghost" size="sm" :disabled="routing.state.busy" @click="routing.removeLeg(index)" />
              </div>
              <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <DhSelect v-if="routingExistingLegOptions.length" :options="routingLegIdentityOptions(leg.id)" :model-value="routingExistingLegOptions.some(option=>option.value===leg.id) ? leg.id : ''" label="Identidad de tramo existente (para revisión)" :disabled="routing.state.busy" @update:model-value="routingSetLegIdentity(index,$event)" />
                <DhSelect searchable :options="routing.state.locations" :model-value="leg.fromLocationId" label="Salida" :disabled="routing.state.busy || routing.state.catalogLoading" @update:model-value="leg.fromLocationId = String($event || '')" />
                <DhSelect searchable :options="routing.state.locations" :model-value="leg.toLocationId" label="Llegada" :disabled="routing.state.busy || routing.state.catalogLoading" @update:model-value="leg.toLocationId = String($event || '')" />
                <DhSelect :options="routingModes" :model-value="leg.transport" label="Transporte" :disabled="routing.state.busy" @update:model-value="leg.transport = String($event || '')" />
                <DhSelect :options="routingShipments" :model-value="leg.shipment || ''" label="Tipo de embarque" :disabled="routing.state.busy" @update:model-value="leg.shipment = String($event || '') || null" />
                <DhSelect :options="routingKinds" :model-value="leg.destinationKind" label="Operación al llegar" :disabled="routing.state.busy" @update:model-value="leg.destinationKind = $event === 'FINAL' ? 'FINAL' : $event === 'ENTRY_TRANSFER' ? 'ENTRY_TRANSFER' : 'NONE'" />
                <DhSelect :options="routingServiceOptions" :model-value="leg.serviceLineId || ''" label="Servicio operativo asociado" :disabled="routing.state.busy" @update:model-value="leg.serviceLineId = String($event || '') || null" />
              </div>
            </DhCard>
            <div class="flex flex-wrap gap-2">
              <DhButton label="Añadir tramo" :icon="Plus" variant="secondary" :disabled="routing.state.busy || routing.state.catalogLoading || routing.state.legs.length >= 100" @click="routing.addLeg()" />
              <DhButton label="Consultar plan calculado" variant="secondary" :disabled="routing.state.busy || routing.state.loading" @click="routing.preview(true)" />
              <DhButton label="Validar propuesta" :disabled="routing.state.busy || routing.state.loading || routing.state.legs.some(leg=>!leg.fromLocationId || !leg.toLocationId || !leg.transport)" @click="routing.preview()" />
            </div>
            <DhCard v-if="routing.state.plan" title="Resultado del servidor" padding="compact" class="min-w-0">
              <DhBadge :variant="routing.state.plan.requiresReview ? 'warning' : 'primary'">{{ routing.state.plan.requiresReview ? 'Revisión requerida' : 'Sin observaciones del motor' }}</DhBadge>
              <p v-if="!routing.previewCurrent.value" class="mt-2 text-sm text-[var(--dh-text-muted)]">Vista de consulta o propuesta modificada. Valida nuevamente antes de preparar.</p>
              <ul v-if="routing.state.plan.reviewReasons.length" class="mt-2 list-disc space-y-1 pl-5 text-sm">
                <li v-for="reason in routing.state.plan.reviewReasons" :key="reason" class="break-words">{{ routingReviewMessage(reason) }}</li>
              </ul>
              <ol v-if="routing.state.plan.segments.length" class="mt-3 space-y-2">
                <li v-for="segment in orderedRoutingStages(routing.state.plan.segments)" :key="segment.id" class="rounded-xl border border-[var(--dh-border)] p-2 text-sm break-words">
                  Tramo {{ segment.sequence }} · {{ routingLocationLabel(segment.fromLocationId) }} ({{ segment.fromCountry }}) → {{ routingLocationLabel(segment.toLocationId) }} ({{ segment.toCountry }}) · {{ segment.transport }} {{ segment.shipment || '' }} <DhBadge v-if="segment.provisional" variant="warning">Provisional</DhBadge>
                </li>
              </ol>
              <ol class="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <li v-for="stage in orderedRoutingStages(routing.state.plan.stages)" :key="stage.id" class="rounded-xl border border-[var(--dh-border)] p-3 text-sm min-w-0">
                  <p class="font-bold break-words">{{ stage.sequence }}. {{ routingLabel(stage.kind) }} · {{ stage.locationLabel }} ({{ stage.country }})</p>
                  <p>{{ stage.transport }} {{ stage.shipment || '' }}</p>
                  <p class="break-words">{{ summaryDepartmentLabel(stage.department) }} · {{ stage.teamName || 'Equipo pendiente' }}</p>
                  <DhBadge v-if="stage.requiresTeamTransfer" variant="neutral">Cambio de equipo</DhBadge>
                </li>
              </ol>
              <DhButton v-if="routing.canPrepare.value" class="mt-3" label="Preparar ruta validada" :icon="Save" :disabled="routing.state.loading" @click="routing.prepare()" />
            </DhCard>
          </div>
        </div>
      </DhCard>
      <DhTabs :model-value="selectedRoutingId || selectedTab" :items="caseTabItems" aria-label="Departamentos del expediente"
        class="scroll-px-1" @update:model-value="selectCaseTab">
        <template #label="{ item }">
          <span>{{ item.label }}</span>
          <span v-if="routingTabDetails.get(item.key)" class="block text-xs">{{ routingTabDetails.get(item.key) }}</span>
        </template>
      </DhTabs>

      <p v-if="selectedRoutingStage?.canReadWorkspace === false" class="text-sm text-[var(--dh-text-muted)]">
        {{ operationsStageState(selectedRoutingStage.state).label }} · {{ selectedRoutingStage.plan.teamName }}
      </p>
      <p v-if="routing.state.readFailed" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ routing.state.error }}</p>
      <Teleport v-if="statusSnapshot && (selectedTab === 'RESUMEN' || documentOnlyAccess || !['EDITABLE', 'READ_ONLY'].includes(level('RESUMEN')))"
        :key="selectedTab === 'RESUMEN' ? 'summary' : 'workspace'"
        :to="selectedTab === 'RESUMEN' ? '#operations-customer-status' : 'body'" :disabled="selectedTab !== 'RESUMEN'" defer>
        <DhCard padding="sm" class="min-w-0 sm:col-span-2 xl:col-span-12">
          <DhTextarea :model-value="customerStatusDraft" label="Status Cliente / Notas para el cliente" :rows="8" @update:model-value="updateCustomerStatusDraft" />
          <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
            <p role="status" class="mr-auto text-xs text-[var(--dh-text-muted)]">{{ customerStatusSaving ? 'Guardando…' : customerStatusDirty ? 'Cambios sin guardar' : 'Guardado' }}</p>
            <DhButton size="sm" label="Guardar" :icon="Save" :loading="customerStatusSaving" :disabled="!customerStatusDirty || customerStatusSaving" @click="persistCustomerStatus" />
          </div>
          <p v-if="customerStatusError" role="alert" class="text-sm text-red-500">{{ customerStatusError }}</p>
          <DhButton v-if="customerStatusDirty && !customerStatusSaving" size="sm" variant="ghost" label="Descartar cambios" @click="discardCustomerStatusDraft" />
          <DhButton v-if="statusSnapshot.history.length" size="sm" variant="ghost" :label="'Historial de modificaciones (' + statusSnapshot.history.length + ')'" @click="customerStatusHistoryOpen = true" />
        </DhCard>
      </Teleport>
      <div v-show="routingWorkspaceAvailable" class="min-w-0" :class="showDepartmentChecklist ? 'grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(300px,30%)]' : 'space-y-4'">
      <div class="min-w-0">
      <DhCard v-if="record && ['RESUMEN','FINANZAS'].includes(selectedTab) && (record.financialStatusLabel || record.financialStatusOptions?.length)" title="Avance financiero" padding="sm" class="mb-3">
        <DhBadge variant="neutral">{{ record.financialStatusLabel || 'Sin estado financiero registrado' }}</DhBadge>
        <div v-if="record.financialStatusOptions?.length" class="mt-3 grid gap-3">
          <DhSelect v-model="financeStatusDraft" label="Siguiente estado financiero" :options="record.financialStatusOptions.map(option=>({value:option.code,label:option.label}))" :disabled="financeStatusBusy" />
          <DhTextarea v-model="financeEvidenceDraft" label="Evidencia o referencia verificable" :rows="2" :disabled="financeStatusBusy" />
          <p v-if="financeStatusError" class="text-sm text-[var(--dh-text-muted)]" role="alert">{{ financeStatusError }}</p>
          <DhButton label="Registrar avance financiero" :loading="financeStatusBusy" :disabled="!financeEvidenceDraft.trim() || !financeStatusDraft" @click="saveFinancialStatus" />
        </div>
      </DhCard>
      <DhCard v-if="(['COORDINACION_ORIGEN','DESTINO','PANAMA','COSTA_RICA','FINANZAS'].includes(selectedTab) && selectedRoutingStage?.kind !== 'TRANSIT') && record?.sourceQuoteId && auth.hasScope('operations.cost.read') && ['EDITABLE','READ_ONLY'].includes(level('QUO'))" title="Costos y revisión comercial" padding="sm" class="mb-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-[var(--dh-text-muted)]">Registra el costo informado por el proveedor y las diferencias respecto a la QUO. El expediente comparte una sola referencia comercial.</p>
          <DhButton size="sm" variant="secondary" label="Validar costos / registrar diferencias" @click="openStageCosts" />
        </div>
        <div v-if="selectedTab === 'FINANZAS' && quoteTotals.length" data-finance-cost-summary class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="group in quoteTotals" :key="group.code" class="min-w-0 rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">{{ group.code }} · Costo cotizado</p><p class="font-bold tabular-nums">{{ group.completeCost ? amountLabel(group.cost) : 'Incompleto' }}</p></div>
        </div>
        <p v-if="originRouteBase.incoterm === 'EXW'" class="mt-2 text-sm">Recolección EXW: {{ openingField('pickupAddress', openingData) || 'Punto pendiente' }} · {{ originPickupServicePresent ? 'Servicio registrado' : 'Servicio pendiente' }}</p>
      </DhCard>
      <div v-if="selectedTab === 'RESUMEN'" class="space-y-4">
        <div data-operations-summary-bento ref="operationalTimelineAnchor" class="grid min-w-0 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-12">
        <DhCard class="min-w-0 sm:col-span-2 xl:col-span-12" padding="compact">
          <h2 class="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">Progreso del trámite</h2>
          <p v-if="!summarySteps.length" class="text-sm text-[var(--dh-text-muted)]">Sin etapas operativas visibles.</p>
          <ol v-else class="grid min-w-0 grid-cols-2 gap-3 sm:flex sm:gap-0 sm:overflow-x-auto" aria-label="Etapas del trámite">
            <li v-for="(step,index) in summarySteps" :key="step.key" :aria-current="step.state === 'current' ? 'step' : undefined" class="relative min-w-0 text-center sm:min-w-36 sm:flex-1 sm:px-2">
              <span v-if="index < summarySteps.length - 1" aria-hidden="true" class="absolute left-1/2 top-4 hidden h-0.5 w-full bg-[var(--dh-border)] sm:block" :class="step.state === 'completed' ? '!bg-[var(--dh-primary)]' : ''" />
              <span class="relative mx-auto flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold" :class="step.state === 'current' || step.state === 'completed' ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-white' : step.transversal ? 'border-dashed border-[var(--dh-primary)] bg-[var(--dh-card)] text-[var(--dh-primary)]' : 'border-[var(--dh-border)] bg-[var(--dh-card)] text-[var(--dh-text-muted)]'">
                <Check v-if="step.state === 'completed'" class="h-4 w-4" aria-hidden="true" /><span v-else-if="step.transversal" aria-hidden="true">↔</span><span v-else>{{ summarySteps.slice(0, index + 1).filter(item => !item.transversal).length }}</span>
              </span>
              <p class="mt-2 break-words text-xs font-bold sm:text-sm" :class="step.state === 'current' ? 'text-[var(--dh-primary)]' : 'text-[var(--dh-text)]'">{{ step.label }}</p>
              <p class="mt-0.5 break-words text-xs text-[var(--dh-text-muted)]">{{ step.hint }}</p>
              <p v-if="step.location" class="mt-0.5 break-words text-xs text-[var(--dh-text-muted)]">{{ step.location }}</p>
              <p v-if="step.team" class="mt-0.5 break-words text-xs text-[var(--dh-text-muted)]">{{ step.team }}</p>
              <p v-if="step.progress != null" class="text-xs tabular-nums text-[var(--dh-text-muted)]">{{ step.progress }}%</p>
            </li>
          </ol>
        </DhCard>
          <DhCard v-if="originTransportSnapshot" title="Transporte del itinerario de Origen" padding="compact" class="min-w-0 sm:col-span-2 xl:col-span-12">
              <p class="mb-2 text-xs text-[var(--dh-text-muted)]">{{ originTransportSnapshot.scheduleId === String(openingData.sharedItineraryId || openingData.consolidationId || '') ? 'Datos heredados del calendario compartido.' : 'Referencia histórica de un itinerario anterior.' }}</p>
              <dl class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETD</dt><dd>{{ originTransportSnapshot.etd || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETA</dt><dd>{{ originTransportSnapshot.eta || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">Booking</dt><dd>{{ originTransportSnapshot.booking || 'Pendiente' }}</dd></div>
                <template v-if="originTransportSnapshot.modality === 'LCL'"><div><dt class="text-xs text-[var(--dh-text-muted)]">Buque</dt><dd>{{ originTransportSnapshot.vessel || 'Pendiente' }}</dd></div><div><dt class="text-xs text-[var(--dh-text-muted)]">Viaje</dt><dd>{{ originTransportSnapshot.voyage || 'Pendiente' }}</dd></div></template>
                <div class="sm:col-span-2"><dt class="text-xs text-[var(--dh-text-muted)]">{{ originTransportSnapshot.modality === 'LCL' ? 'Contenedor / marchamo' : 'Furgón / marchamo' }}</dt>
                  <dd v-if="!originTransportSnapshot.equipmentResolved">Pendiente de asignación</dd>
                  <template v-else><dd v-for="equipment in originTransportSnapshot.equipment" :key="equipment.id">{{ equipment.number }} · {{ equipment.seal || 'Sin marchamo' }}</dd></template>
                  <dd v-if="originTransportSnapshot.equipmentResolved && !originTransportSnapshot.equipment.length">Sin equipo registrado</dd>
                </div>
              </dl>
            </DhCard>
          <DhCard v-if="!routing.state.execution && itineraryCurrent?.routeOverview?.some(leg => leg.sharedTransport)" title="Transporte por tramos y HUB" padding="compact" class="min-w-0 sm:col-span-2 xl:col-span-12">
              <div v-for="leg in (itineraryCurrent?.routeOverview ?? []).filter(leg => leg.sharedTransport)" :key="leg.id" class="mb-3">
                <h3 class="mb-2 text-sm font-semibold">{{ leg.fromLabel }} → {{ leg.toLabel }}</h3>
                <template v-if="leg.sharedTransport"><dl class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETD</dt><dd>{{ leg.sharedTransport.etd || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETA</dt><dd>{{ leg.sharedTransport.eta || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">Booking</dt><dd>{{ leg.sharedTransport.booking || 'Pendiente' }}</dd></div>
                <template v-if="leg.sharedTransport.modality === 'LCL'"><div><dt class="text-xs text-[var(--dh-text-muted)]">Buque</dt><dd>{{ leg.sharedTransport.vessel || 'Pendiente' }}</dd></div><div><dt class="text-xs text-[var(--dh-text-muted)]">Viaje</dt><dd>{{ leg.sharedTransport.voyage || 'Pendiente' }}</dd></div></template>
                <div class="sm:col-span-2"><dt class="text-xs text-[var(--dh-text-muted)]">{{ leg.sharedTransport.modality === 'LCL' ? 'Contenedor / marchamo' : 'Furgón / marchamo' }}</dt>
                  <dd v-if="!leg.sharedTransport.equipmentResolved">Pendiente de asignación</dd>
                  <template v-else><dd v-for="equipment in leg.sharedTransport.equipment" :key="equipment.id">{{ equipment.number }} · {{ equipment.seal || 'Sin marchamo' }}</dd></template>
                  <dd v-if="leg.sharedTransport.equipmentResolved && !leg.sharedTransport.equipment.length">Sin equipo registrado</dd>
                </div>
              </dl></template>
              </div>
            </DhCard>

          <DhCard padding="compact" title="Información general" class="min-w-0 sm:col-span-2 xl:col-span-12 [&>header]:mb-2 [&>header]:items-center">
            <template #header><h2 class="flex min-w-0 items-center gap-2 text-sm font-bold"><component :is="Layers3" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Información general</h2></template>
            <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
              <div class="min-w-0 xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><p class="text-xs text-[var(--dh-text-muted)]">Semáforo operativo</p><DhBadge :variant="summarySemaphore === 'Atención requerida' || summarySemaphore === 'En espera' ? 'danger' : summarySemaphore === 'Datos por confirmar' ? 'warning' : 'neutral'">{{ summarySemaphore }}</DhBadge><p class="mt-1 text-xs text-[var(--dh-text-muted)]">Estado del expediente</p><p class="break-words text-xs font-semibold">{{ operationsLabel(record.status) }}</p></div>
              <div class="min-w-0 col-span-2 xl:col-span-1 xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><div class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Próximo hito</p><p class="break-words text-sm font-semibold">{{ summaryMilestone ? summaryMilestone.title : 'Sin hito registrado' }}</p></div><p class="text-xs text-[var(--dh-text-muted)]">{{ summaryMilestone ? dateLabel(summaryMilestone.plannedAtUtc) : '' }}</p><p class="text-xs text-[var(--dh-text-muted)]">Actualizado: {{ formatCaseLastUpdate(record.updatedAtUtc) }}</p></div>
            </div>
          </DhCard>
        <div id="operations-customer-status" class="contents"></div>
          <DhCard v-if="auth.hasScope('operations.audit.read')" title="Historial del trámite" padding="compact" class="min-w-0 sm:col-span-2 xl:col-span-12">
            <DhButton size="sm" variant="secondary" :icon="History" label="Consultar historial" @click="summaryDetail = 'historial'" />
          </DhCard>
          <DhCard padding="compact" title="Apertura" class="min-w-0 sm:col-span-2 xl:col-span-12 [&>header]:mb-2 [&>header]:items-center">
            <template #header><h2 class="flex min-w-0 items-center gap-2 text-sm font-bold"><component :is="FolderOpen" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Apertura</h2></template>
            <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Bloqueantes</p><DhBadge :variant="!completeness ? 'neutral' : completeness.missingFields.length ? 'danger' : 'success'">{{ completeness?.missingFields.length ?? '—' }}</DhBadge></div>
              <div class="xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><p class="text-xs text-[var(--dh-text-muted)]">Por confirmar</p><DhBadge :variant="!completeness ? 'neutral' : completeness.fields.some(f => f.completionStatus === 'PENDIENTE_PERMITIDO') ? 'warning' : 'success'">{{ completeness ? completeness.fields.filter(f => f.completionStatus === 'PENDIENTE_PERMITIDO').length : '—' }}</DhBadge></div>
              <div class="col-span-2 xl:col-span-1 xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><p class="text-xs text-[var(--dh-text-muted)]">Validación</p><DhBadge :variant="openingSummaryStep?.state === 'completed' ? 'success' : openingSummaryStep?.state === 'current' ? 'primary' : 'neutral'">{{ openingSummaryStep?.state === 'current' ? currentDepartmentStatus : openingSummaryStep?.hint || 'Sin registro' }}</DhBadge></div>
            </div>
            <p v-if="completenessError" role="alert" class="mt-1 text-xs">No se pudo consultar la validación.</p>
            <p v-if="completeness?.missingFields.length" class="mt-1 break-words text-xs text-[var(--dh-text-muted)]">{{ completeness.fields.filter(f => f.completionStatus === 'PENDIENTE_BLOQUEANTE').slice(0,3).map(f => openingFieldLabel(f.fieldCode)).join(' · ') }}</p>
            <div class="mt-1 flex flex-wrap gap-1"><DhButton v-if="['READ_ONLY','EDITABLE'].includes(level('APERTURAS'))" size="sm" variant="ghost" label="Consultar validación" @click="openingCompleted ? summaryDetail = 'validacion' : selectCaseTab('APERTURAS')" /><RouterLink v-if="canEditSummary" :to="{ name: 'operations-case-edit', params: { id: record.id } }"><DhButton size="sm" variant="ghost" label="Datos de apertura" /></RouterLink></div>
          </DhCard>


          <DhCard padding="compact" title="Información comercial / QUO" class="min-w-0 sm:col-span-1 xl:col-span-7 [&>header]:mb-2 [&>header]:items-center">
            <template #header><h2 class="flex min-w-0 items-center gap-2 text-sm font-bold"><component :is="FileText" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Información comercial / QUO</h2></template>
            <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
              <div class="min-w-0"><div v-for="field in summaryCommercialFields" :key="field.label"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-xs font-semibold">{{ field.value }}</p></div></div>
              <div class="min-w-0 xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><p class="text-xs text-[var(--dh-text-muted)]">QUO</p><template v-if="workspace.quotes.some(quote => quote.status === 'ACCEPTED' || quote.status === 'LINKED')"><RouterLink v-for="quote in workspace.quotes.filter(quote => quote.status === 'ACCEPTED' || quote.status === 'LINKED')" :key="quote.id" :to="`/pricing/rates/${quote.quoteOptionId || quote.quoteId}/wizard?mode=view`" class="block break-words text-sm font-bold text-[var(--dh-primary)] hover:underline">{{ quote.quoteNumber || 'Número pendiente de consulta' }}</RouterLink></template><DhBadge v-else variant="warning">{{ pendingQuoteLink ? 'Vinculación pendiente' : 'Sin QUO' }}</DhBadge><DhButton v-if="canLinkQuote && !record.sourceQuoteId" size="sm" variant="ghost" label="Vincular QUO" @click="selectCaseTab('QUO')" /></div>
              <div class="min-w-0 col-span-2 xl:col-span-1 xl:border-l xl:border-[var(--dh-border)] xl:pl-2"><p class="text-xs text-[var(--dh-text-muted)]">Seguimiento de Pricing</p><DhBadge v-if="record.sourceQuoteId" :variant="commercialVariant">{{ commercialLabel }}</DhBadge><p v-if="comparison?.currentReview" class="text-xs">{{ statusLabel(comparison.currentReview.status) }}</p><p v-if="comparison?.hasSnapshot" class="text-xs text-[var(--dh-text-muted)]">{{ unconfirmedCount }} por confirmar · {{ discrepancyCount }} diferencias</p><p v-if="commercialReviews?.alerts.some(item => !item.resolvedAtUtc)" class="text-xs">Alertas: {{ commercialReviews.alerts.filter(item => !item.resolvedAtUtc).length }}</p></div>
            </div>
            <div class="mt-1 flex flex-wrap gap-1"><DhButton v-if="level('QUO') !== 'LOCKED' && level('QUO') !== 'NOT_APPLICABLE'" size="sm" variant="ghost" label="Consultar QUO" @click="selectCaseTab('QUO')" /><DhButton size="sm" variant="ghost" label="Detalles de la cuenta y contactos" @click="summaryDetail = 'cuenta'" /><DhButton size="sm" variant="ghost" label="Alertas comerciales" @click="summaryDetail = 'pricing'" /></div>
          </DhCard>
          <DhCard padding="compact" title="Documentación" data-timeline-category="documents" tabindex="-1" class="min-w-0 sm:col-span-1 xl:col-span-5 [&>header]:mb-2 [&>header]:items-center">
            <template #header><h2 class="flex min-w-0 items-center gap-2 text-sm font-bold"><component :is="FileText" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Documentación</h2></template>
            <div class="grid grid-cols-2 gap-2"><div class="flex items-center gap-2"><span class="dh-bg-primary-soft rounded-lg px-2 py-1 text-lg font-black text-[var(--dh-primary)]">{{ linkedCaseDocuments.length }}</span><span class="text-xs text-[var(--dh-text-muted)]">Documentos vinculados</span></div><div class="flex items-center gap-2 border-l border-[var(--dh-border)] pl-2"><span class="dh-bg-primary-soft rounded-lg px-2 py-1 text-lg font-black text-[var(--dh-primary)]">{{ protectedDocumentsError ? '—' : currentRegistryDocuments.length }}</span><span class="text-xs text-[var(--dh-text-muted)]">Familias documentales</span></div></div><p class="mt-1 text-xs text-[var(--dh-text-muted)]">Trámites vinculados: {{ workspace.relatedCases?.length ?? '—' }}</p>
            <div class="mt-1 flex flex-wrap gap-1"><DhButton v-if="level('DOCUMENTACION') !== 'LOCKED' && level('DOCUMENTACION') !== 'NOT_APPLICABLE'" size="sm" variant="ghost" label="Abrir Documentación" @click="selectCaseTab('DOCUMENTACION')" /><DhButton size="sm" variant="ghost" label="Documentos y vínculos" @click="summaryDetail = 'documentos'" /></div>
          </DhCard>
          <DhCard padding="compact" title="Responsables" class="min-w-0 sm:col-span-2 xl:col-span-12 [&>header]:mb-2 [&>header]:items-center">
            <template #header><h2 class="flex min-w-0 items-center gap-2 text-sm font-bold"><component :is="Users" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Responsables</h2></template>
            <div class="grid grid-cols-2 gap-2 xl:grid-cols-3"><div class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Equipo</p><p class="break-words text-sm font-semibold">{{ currentResponsibility?.teamName || 'Por asignar' }}</p></div><div class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Operativo asignado</p><p class="break-words text-sm font-semibold">{{ responsibleName(currentResponsibility?.assignedUserId) }}</p></div><div class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Supervisión</p><p class="break-words text-sm font-semibold">{{ currentResponsibility?.supervisorUserIds?.length ? currentResponsibility.supervisorUserIds.map(id => responsibleName(id)).join(', ') : 'Por asignar' }}</p></div></div><div class="mt-1 flex flex-wrap gap-1"><DhButton size="sm" variant="ghost" label="Gestionar equipos y responsables" @click="summaryDetail = 'responsables'" /><DhButton size="sm" variant="ghost" label="Notificaciones" @click="summaryDetail = 'notificaciones'" /></div>
          </DhCard>
      <DhCard class="min-w-0 sm:col-span-2 xl:col-span-12" v-if="!routing.state.execution && itineraryCurrent?.canPrepare" title="Preparación de etapas operativas" subtitle="Documentación transversal, destino final y gestión local de exportación Costa Rica o Panamá cuando corresponda. Las transferencias intermedias requieren un itinerario validado.">
        <div class="flex flex-wrap gap-2">
          <DhButton label="Preparar etapas" :loading="workflowBusy" @click="prepareWorkflow" />
          <DhButton v-if="directItineraryInput" label="Registrar itinerario directo" :disabled="workflowBusy" @click="prepareDirectItinerary" />
        </div>
        <p v-if="workflowError && !workflowAction" role="alert" class="mt-2 text-sm">{{ workflowError }}</p>
      </DhCard>

        </div>
        <DhModal :open="summaryDetail !== null" :title="summaryDetailTitle" size="xl" @close="closeSummaryDetails"><div class="space-y-3">
          <template v-if="summaryDetail === 'cuenta'">
              <div class="mt-3"><div class="mb-3 grid gap-3 sm:grid-cols-2">
                                          <div v-for="field in [{label:'Razón social', value:readable(accountDetails.legalName)}, {label:'Identificación', value:readable(accountDetails.taxId)}, {label:'Teléfono', value:readable(accountDetails.phone)}, {label:'Correo', value:readable(accountDetails.email)}, {label:'Dirección', value:readable(accountDetails.address)}].filter(x => x.value)" :key="field.label"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm">{{ field.value }}</p></div>
            </div>
            <h4 class="mb-2 border-t border-[var(--dh-border)] pt-3 text-sm font-semibold">Contactos operativos</h4>
            <p v-if="contactsLoading" class="text-sm text-[var(--dh-text-muted)]">Consultando CRM…</p>
            <p v-else-if="contactsError" role="alert" class="text-sm text-[var(--dh-text-muted)]">No se pudieron consultar los contactos. Actualice el expediente para reintentar.</p>
            <p v-else-if="!contacts.length" class="text-sm text-[var(--dh-text-muted)]">El cliente no tiene contactos operativos activos registrados.</p>
            <div v-else class="grid gap-3 sm:grid-cols-2">
              <div v-for="contact in contacts" :key="contact.id" class="min-w-0 border-b border-[var(--dh-border)] py-2">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="break-words text-sm font-bold">{{ contact.name || [contact.firstName, contact.lastName].filter(Boolean).join(' ') || 'Nombre no registrado' }}</p>
                  <DhBadge v-if="contact.isPrimary" variant="primary">Principal</DhBadge>
                  <DhBadge v-if="selectedContacts.has(contact.id)" variant="neutral">En apertura</DhBadge>
                  <DhBadge v-for="division in contact.divisions || []" :key="division.id" variant="neutral">{{ division.name }}</DhBadge>
                </div>
                <p v-if="contact.jobTitle" class="text-xs text-[var(--dh-text-muted)]">{{ contact.jobTitle }}</p>
                <p class="mt-1 break-all text-sm">{{ contact.email || 'Correo no registrado' }}</p>
                <p class="break-words text-xs text-[var(--dh-text-muted)]">{{ contact.phone || 'Teléfono no registrado' }}</p>
              </div>
            </div>
          </div>
          </template>
          <template v-else-if="summaryDetail === 'validacion'">
<DhCard v-if="record.apertureType !== 'AUTOMATIC' || !['PENDING_VALIDATION','APERTURA_REQUIERE_CAMBIOS'].includes(record.status)" title="Validación de apertura" subtitle="Campos obligatorios y estados de confirmación" padding="sm">
            <p v-if="completenessError" role="alert" class="text-xs text-[var(--dh-text-muted)]">No se pudieron consultar los estados.</p>
            <p v-else-if="!completeness" class="text-xs text-[var(--dh-text-muted)]">Consultando estados…</p>
            <template v-else>
              <DhBadge :variant="completeness.missingFields.length ? 'danger' : 'success'">{{ completeness.missingFields.length ? completeness.missingFields.length + ' bloqueantes' : 'Sin campos bloqueantes' }}</DhBadge>
              <DhTabs v-model="completenessGroup" :items="completenessTabs" aria-label="Estados de apertura" class="mt-3" />
              <div class="mt-2 max-h-72 overflow-y-auto dh-scrollbar">
                <div v-for="field in visibleCompleteness" :key="field.id" class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2">
                  <div class="min-w-0 flex-1"><p class="text-xs font-medium">{{ field.label }}</p><p v-if="field.reason" class="mt-1 break-words text-xs text-[var(--dh-text-muted)]">{{ field.reason }}</p></div>
                  <DhBadge :variant="openingStatusVariant(field.completionStatus)">{{ openingStatusLabel(field.completionStatus) }}</DhBadge>
                </div>
                <p v-if="!visibleCompleteness.length" class="py-3 text-xs text-[var(--dh-text-muted)]">No hay campos en este estado.</p>
              </div>
            </template>
          </DhCard>
          </template>
          <template v-else-if="summaryDetail === 'responsables'">
<DhCard padding="sm" title="Departamentos y responsables" subtitle="Etapas, equipos, operativos y validadores del expediente.">
            <div v-for="stage in workspace.stages" :key="stage.id" class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dh-border)] p-3 last:mb-0">
              <div>
                <p class="text-sm font-bold">{{ statusLabel(stage.departmentCode) }}</p>
                <p class="text-xs text-[var(--dh-text-muted)]">Equipo: {{ stage.teamName || 'Por asignar' }}</p>
                <p v-if="stage.departmentCode !== 'APERTURAS'" class="mt-1 text-xs font-semibold">Operativo: {{ responsibleName(stage.assignedUserId) }}</p>
                <p v-if="stage.supervisorUserIds?.length" class="mt-1 text-xs text-[var(--dh-text-soft)]">
                  Supervisión: {{ stage.supervisorUserIds.map(id => responsibleName(id)).join(', ') }}
                </p>
                <p v-if="stage.assignedAtUtc" class="mt-1 text-xs text-[var(--dh-text-muted)]">Asignación: {{ dateLabel(stage.assignedAtUtc) }}</p>
                <p v-for="reviewer in (workspace.validators || []).filter(v => v.caseStageId === stage.id)"
                  :key="reviewer.userId" class="mt-1 text-xs text-[var(--dh-text-soft)]">
                  Validador {{ reviewer.slot }}: {{ responsibleName(reviewer.userId) }} · {{ statusLabel(reviewer.status) }}
                  <span v-if="reviewer.reviewedAtUtc">· {{ dateLabel(reviewer.reviewedAtUtc) }}</span>
                </p>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Inicio: {{ dateLabel(stage.startedAtUtc) }} · Finalización: {{ dateLabel(stage.completedAtUtc) }}</p>
              </div>
              <DhBadge :variant="operationsStageState(stage.status).variant">{{ operationsStageState(stage.status).label }}</DhBadge>
            </div>
            <p v-if="!workspace.stages.length" class="text-sm text-[var(--dh-text-muted)]">No hay departamentos asignados.</p>
          </DhCard>
          <DhCard padding="sm" title="Equipos operativos" subtitle="Responsables por etapa y equipos adicionales. La asignación de operativos se mantiene automática.">
            <template #actions><DhButton v-if="associatedTeamsSnapshot?.canManage && !associatedTeamsEditing" :icon="Pencil" variant="secondary" size="sm" label="Editar equipos" @click="startAssociatedTeamEditing" /></template>
            <div v-if="associatedTeamsEditing" class="space-y-3">
              <div v-for="(row,index) in associatedTeamsDraft" :key="index" class="grid gap-2 sm:grid-cols-3">
                <DhSelect searchable label="Equipo operativo" :model-value="row.teamId" :options="associatedTeamOptions" :disabled="associatedTeamsBusy" @update:model-value="setAssociatedTeam(index, String($event))" />
                <p class="self-center text-sm">{{ row.userId ? responsibleNames[row.userId] || row.userId : 'Asignación automática' }}</p>
                <DhButton variant="secondary" size="sm" label="Retirar equipo" :disabled="associatedTeamsBusy" @click="associatedTeamsDraft.splice(index,1)" />
              </div>
              <p v-if="associatedTeamsStale" role="alert" class="text-sm">El expediente cambió. Descarte los cambios y vuelva a abrir la edición.</p>
              <p v-if="originTeamError" role="alert" class="text-sm">{{ originTeamError }}</p>
              <div class="flex flex-wrap justify-end gap-2">
                <DhButton :icon="Plus" variant="secondary" label="Agregar equipo" :disabled="associatedTeamsBusy || associatedTeamsDraft.length >= 40" @click="associatedTeamsDraft.push({teamId:'',userId:''})" />
                <DhButton variant="secondary" label="Cancelar" :disabled="associatedTeamsBusy" @click="discardAssociatedTeamEditing" />
                <DhButton :icon="Save" label="Guardar equipos" :loading="associatedTeamsBusy" :disabled="!associatedTeamsValid" @click="saveAssociatedTeams" />
              </div>
            </div>
            <template v-else-if="associatedTeamsSnapshot">
              <div v-for="team in associatedTeamsSnapshot.teams" :key="team.teamId" class="flex flex-wrap items-center justify-between border-b border-[var(--dh-border)] py-2"><p class="text-sm font-semibold">{{ team.teamName }} · {{ summaryDepartmentLabel(team.departmentCode) }}</p><p class="text-sm">{{ responsibleNames[team.userId] || team.userId }}</p></div>
              <p v-if="!associatedTeamsSnapshot.teams.length" class="text-sm text-[var(--dh-text-muted)]">Sin equipos adicionales asignados.</p>
            </template>
            <p v-if="associatedTeamsError" role="alert" class="text-sm text-red-500">{{ associatedTeamsError }}</p>
          </DhCard>
          </template>
          <template v-else-if="summaryDetail === 'documentos'">
<DhCard padding="sm" title="Trámites vinculados">
            <p v-if="!workspace.relatedCases" class="text-sm text-[var(--dh-text-muted)]">Consulta de vínculos no disponible.</p>
            <p v-else-if="!workspace.relatedCases.length" class="text-sm text-[var(--dh-text-muted)]">No hay otros trámites vinculados visibles.</p>
            <div v-for="item in workspace.relatedCases || []" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2">
              <RouterLink :to="{ name: 'operations-case-detail', params: { id: item.id } }"><DhButton size="sm" variant="secondary" :label="item.idtra" /></RouterLink>
              <span class="text-xs text-[var(--dh-text-muted)]">{{ item.modalityCode }}</span><DhBadge variant="neutral">{{ statusLabel(item.status) }}</DhBadge>
            </div>
          </DhCard><div id="summary-document-registry"></div>
          </template>
          <template v-else-if="summaryDetail === 'pricing'">
        <DhCard padding="sm" title="Alertas e incidencias comerciales">
          <p v-if="!commercialReviews" class="text-sm text-[var(--dh-text-muted)]">Sin consulta autorizada de alertas comerciales.</p>
          <div v-for="alert in commercialReviews?.alerts.filter(item => !item.resolvedAtUtc) || []" :key="alert.id" class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2"><p class="text-sm">{{ statusLabel(alert.code) }}</p><DhBadge :variant="alert.severity === 'RED' ? 'danger' : alert.severity === 'YELLOW' ? 'warning' : 'neutral'">{{ statusLabel(alert.status) }}</DhBadge></div>
          <p v-if="commercialReviews && !commercialReviews.alerts.some(item => !item.resolvedAtUtc)" class="text-sm text-[var(--dh-text-muted)]">Sin alertas comerciales activas registradas.</p>
        </DhCard>
          </template>
          <template v-else-if="summaryDetail === 'embarque'">
          <DhCard padding="sm" title="Información logística" :icon="summaryTransportIcon" class="min-w-0">
            <div class="mb-3 flex flex-wrap gap-1"><DhBadge variant="neutral">{{ record.modalityCode }}</DhBadge><DhBadge v-if="openingField('transportType', openingData)" variant="neutral">{{ openingField('transportType', openingData) }}</DhBadge><DhBadge v-if="openingField('incoterm', openingData)" variant="neutral">{{ openingField('incoterm', openingData) }}</DhBadge></div>
          <ol class="grid gap-0" :class="summaryRoute.length === 2 ? 'grid-cols-2' : 'grid-cols-3'" :aria-label="summaryRoute.length === 2 ? 'Ruta de origen a destino' : 'Ruta POL, POE y POD'">
            <li v-for="(point,index) in summaryRoute" :key="point.label" class="relative min-w-0 text-center">
              <span v-if="index < summaryRoute.length - 1" aria-hidden="true" class="absolute left-1/2 top-3 w-full border-t-2 border-dashed border-[var(--dh-primary)]" />
              <span class="relative mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[var(--dh-card)] text-[var(--dh-primary)]"><MapPin class="h-5 w-5" aria-hidden="true" /></span>
              <p class="mt-1 break-words text-sm font-bold">{{ point.value }}</p><p class="text-xs text-[var(--dh-text-muted)]">{{ point.label }}</p>
            </li>
          </ol>
          <div class="mt-3 grid gap-x-4 gap-y-3 border-t border-[var(--dh-border)] pt-3 grid-cols-2 sm:grid-cols-3">
            <div v-if="Array.isArray(openingData.equipment) && openingData.equipment.length"><p class="text-xs text-[var(--dh-text-muted)]">Equipos</p><div class="flex flex-wrap gap-1"><DhBadge v-for="(item,index) in openingData.equipment" :key="index" variant="neutral">{{ (item as { quantity: number; equipmentType: string }).quantity }} × {{ (item as { quantity: number; equipmentType: string }).equipmentType }}</DhBadge></div></div>
            <div v-for="field in summaryLogistics" :key="field.label" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm font-semibold">{{ field.value }}</p></div>
          </div>
          <div v-if="openingServices.length" class="mt-3 flex flex-wrap gap-1"><DhBadge v-for="service in openingServices" :key="service" variant="neutral">{{ service }}</DhBadge></div>
          </DhCard>

<DhCard padding="sm" title="Detalle del embarque"><section v-for="section in summaryDetailSections" :key="section.title" class="mb-3 border-b border-[var(--dh-border)] pb-3"><h3 class="mb-2 text-sm font-bold">{{ section.title }}</h3><dl class="grid gap-2 sm:grid-cols-2"><div v-for="field in section.rows" :key="field.key" class="min-w-0"><dt class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</dt><dd class="break-words text-sm">{{ field.value }}</dd></div></dl></section><section v-if="Array.isArray(openingData.equipmentUnits) && openingData.equipmentUnits.length"><h3 class="text-sm font-bold">Equipos, contenedores y marchamos</h3><div v-for="(unit,index) in openingData.equipmentUnits" :key="index" class="grid gap-2 border-t border-[var(--dh-border)] py-2 text-sm sm:grid-cols-3"><span>Equipo {{ index + 1 }} · {{ readable((unit as Record<string,unknown>).containerNumber) || 'Por confirmar' }}</span><span>Marchamo: {{ readable((unit as Record<string,unknown>).sealNumber) || 'Por confirmar' }}</span><span>Cargue: {{ readable((unit as Record<string,unknown>).equipmentLoadedDate) || 'Por confirmar' }}</span></div></section></DhCard>
          </template>
          <template v-else-if="summaryDetail === 'notificaciones'">
<DhCard padding="sm" title="Historial de notificaciones del cliente">
            <div class="mb-3 flex flex-wrap gap-2">
              <DhButton v-if="customerHistory?.canSend" size="sm" label="Notificar al cliente" @click="openCustomerNotification" />
              <DhButton v-if="auth.hasScope('notifications.history.view')" size="sm" variant="secondary" label="Actualizar entregas" @click="refreshCustomerDeliveries()" />
            </div>
            <p v-if="customerSuccess" role="status" class="text-sm text-emerald-500">{{ customerSuccess }}</p>
            <p v-if="customerError && !customerDialog" role="alert" class="text-sm text-red-500">{{ customerError }}</p>
            <p v-if="!auth.hasScope('notifications.history.view') || notificationHistoryUnavailable" class="text-xs text-[var(--dh-text-muted)]">No se dispone de confirmación de entrega del servicio de notificaciones.</p>
            <p v-if="customerHistory && !customerNotificationRows.length" class="text-sm text-[var(--dh-text-muted)]">No hay notificaciones de estado registradas.</p>
            <div v-for="item in customerNotificationRows" :key="item.id" class="border-b border-[var(--dh-border)] py-3">
              <p class="break-words text-sm font-semibold">{{ item.statusLabel }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">Solicitud: {{ dateLabel(item.createdAtUtc) }}</p>
              <div v-for="recipient in item.recipients" :key="recipient.id" class="mt-2">
                <div class="flex flex-wrap items-center gap-2"><span class="break-all text-sm">{{ recipient.displayName || recipient.address }}</span><DhBadge :variant="recipient.delivered ? 'success' : 'neutral'">{{ recipient.status }}</DhBadge></div>
                <p class="break-all text-xs">{{ recipient.address }}</p>
                <p class="text-xs text-[var(--dh-text-muted)]">Envío: {{ recipient.date ? dateLabel(recipient.date) : 'No confirmado' }}</p>
              </div>
              <p v-if="item.attachments.length" class="mt-2 text-xs font-semibold">Documentos adjuntos</p>
              <p v-for="(file,index) in item.attachments" :key="index" class="break-all text-xs">{{ file.fileName }}</p>
            </div>
            <p v-if="notificationHistoryTruncated" class="mt-2 text-xs text-[var(--dh-text-muted)]">Confirmaciones limitadas a los últimos 500 registros del trámite.</p>
          </DhCard>
          </template>
          <template v-else-if="summaryDetail === 'historial'">
<DhCard padding="sm" :icon="ClipboardList" title="Datos de apertura">
            <div v-if="editing && canEditSummary" class="space-y-4">
              <div class="grid gap-4 sm:grid-cols-2">
                <DhSelect v-model="edit.modalityCode" label="Modalidad" :options="modalityOptions" />
                <DhInput v-model="edit.originCountryCode" label="País de origen (ISO)" placeholder="CR" />
                <DhInput v-model="edit.destinationCountryCode" label="País de destino (ISO)" placeholder="HN" />
              </div>
              <p class="text-xs text-[var(--dh-text-muted)]">Los cambios se auditan y requieren la versión vigente. Cliente, ejecutivo y QUO aceptada no se modifican desde este formulario.</p>
              <div class="flex justify-end gap-2">
                <DhButton variant="secondary" label="Cancelar" @click="editing = false; captureEdit(record)" />
                <DhButton :icon="Save" label="Guardar cambios" :loading="saving" :disabled="!validEdit" @click="saveEdit" />
              </div>
            </div>
            <div v-else class="grid gap-x-5 gap-y-1 sm:grid-cols-2 2xl:grid-cols-3">
              <div v-for="item in [
                { key: 'Creado', value: dateLabel(record.createdAtUtc) },
                { key: 'Creado por', value: responsibleName(record.createdBy) },
              ]" :key="item.key" class="min-w-0 border-b border-[var(--dh-border)] py-2">
                <p class="text-xs text-[var(--dh-text-muted)]">{{ item.key }}</p>
                <p class="mt-1 break-words text-sm font-bold">{{ item.value }}</p>
              </div>
            </div>
          </DhCard><div v-if="auth.hasScope('operations.audit.read')"><DhCard padding="sm" title="Historial y trazabilidad">
            <OperationsAuditTimeline :events="audit" :users="actors" empty-title="Sin movimientos" empty-description="Todavía no hay eventos registrados." />
          </DhCard></div>
          </template>
        </div></DhModal>
      </div>

      <div v-else-if="selectedTab === 'QUO'" data-quo-bento class="grid min-w-0 grid-cols-1 items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        <DhCard v-if="canLinkQuote" class="col-span-full min-w-0" padding="sm" :icon="FileText" title="Agregar QUO al expediente" subtitle="Busca una cotización aceptada del mismo cliente y tipo de embarque. El IDTRA actual se conserva.">
          <template #actions><DhBadge :variant="pendingQuoteLink ? 'warning' : 'neutral'">{{ pendingQuoteLink ? 'Vinculación pendiente' : 'Sin QUO' }}</DhBadge></template>
          <p v-if="pendingQuoteLink" class="text-sm"><DhBadge variant="warning">Pendiente de confirmación de Pricing</DhBadge></p>
          <template v-else>
            <form class="flex flex-wrap items-end gap-3" @submit.prevent="searchAcceptedQuotes">
              <div class="min-w-0 flex-1"><DhInput v-model="quoteSearch" label="Buscar cotización" placeholder="Número de QUO" /></div>
              <DhButton type="submit" label="Buscar" :loading="quoteLinkBusy" :disabled="!quoteSearch.trim()" />
            </form>
            <div v-if="quoteCandidates.length" class="mt-3 space-y-3">
              <DhSelect searchable v-model="quoteSelection" label="Cotización" placeholder="Seleccionar QUO" :options="quoteCandidates.map(rate => ({ value: rate.id, label: [rate.quoNumber || rate.rateCode, rate.revisionNumber && 'REV ' + rate.revisionNumber, rate.polName + ' → ' + (rate.podName || rate.poeName), rate.idtraNumber].filter(Boolean).join(' · ') }))" />
              <DhCard v-if="selectedQuoteCandidate" padding="sm">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p class="font-semibold">{{ selectedQuoteCandidate.quoNumber || selectedQuoteCandidate.rateCode }}</p>
                    <p class="text-sm text-[var(--dh-text-muted)]">{{ selectedQuoteCandidate.clientName || 'Cliente del expediente' }} · {{ selectedQuoteCandidate.shipmentMode }}</p>
                  </div>
                  <DhBadge variant="success">Aceptada</DhBadge>
                </div>
                <dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt class="text-xs text-[var(--dh-text-muted)]">Ruta</dt><dd>{{ selectedQuoteCandidate.polName }} → {{ selectedQuoteCandidate.podName || selectedQuoteCandidate.poeName }}</dd></div>
                  <div><dt class="text-xs text-[var(--dh-text-muted)]">IDTRA existentes</dt><dd>{{ selectedQuoteCandidate.idtraNumber || 'Sin IDTRA registrado' }}</dd></div>
                </dl>
                <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs text-[var(--dh-text-muted)]">Se mantiene el IDTRA del expediente y la información operativa existente.</p>
                  <DhButton label="Vincular QUO" :loading="quoteLinkBusy" :disabled="!quoteSelection" @click="requestQuoteLink" />
                </div>
              </DhCard>
            </div>
          </template>
        </DhCard>
        <DhCard :icon="FileText" class="col-span-full min-w-0 [&>header]:mb-3" padding="sm" title="Cotización vinculada" subtitle="Referencia comercial original e independiente del trámite.">
          <p v-if="quoteLinkMessage && !record.sourceQuoteId" role="status" class="mb-2 text-xs text-[var(--dh-text-muted)]">{{ quoteLinkMessage }}</p>
          <p v-if="quoteLinkError" role="alert" class="mb-2 text-xs text-[var(--dh-text-muted)]">{{ quoteLinkError }}</p>
          <p v-if="record.apertureType === 'MANUAL' && record.sourceQuoteId" class="mb-3 text-xs text-[var(--dh-text-muted)]">Los rubros representan la QUO completa, no una distribución financiera por IDTRA. Los datos de apertura manual se mantienen separados.</p>
          <div v-for="quote in workspace.quotes" :key="quote.id" class="mb-2 rounded-xl border border-[var(--dh-border)] p-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="break-words font-black">{{ quote.quoteNumber || (['PENDING_LINK', 'PENDING_ACCEPTED_LINK'].includes(quote.status) ? 'Solicitud de vinculación' : 'Solicitud no confirmada') }}</p>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ quote.status === 'ACCEPTED' ? 'Revisión ' + quote.snapshotVersion : ['PENDING_LINK', 'PENDING_REPLACEMENT', 'PENDING_OPERATIONAL', 'PENDING_OPERATIONAL_UNLINK', 'PENDING_ACCEPTED_LINK', 'PENDING_INDIVIDUAL_UNLINK'].includes(quote.status) ? 'Pendiente de confirmación' : ['REPLACED_OPERATIONAL', 'UNLINKED_OPERATIONAL', 'UNLINKED_RESERVATION', 'REPLACED', 'UNLINK_CONFIRMED'].includes(quote.status) ? 'Histórico · Sin vínculo actual' : 'Vinculación rechazada' }}</p>
              </div>
              <DhButton v-if="canManageQuoteLink && !['CANCELLED', 'COMPLETED'].includes(record.status) && ['PENDING_LINK', 'PENDING_ACCEPTED_LINK'].includes(quote.status)" size="sm" variant="secondary"
                label="Verificar vínculo" :loading="quoteLinkBusy" @click="submitQuoteLink(quote.quoteOptionId || quote.quoteId, true)" />
              <RouterLink :to="`/pricing/rates/${quote.quoteOptionId || quote.quoteId}/wizard?mode=view`" class="text-sm font-bold text-[var(--dh-primary)] hover:underline">Ver en Pricing</RouterLink>
            </div>

          </div>
          <p v-if="!workspace.quotes.length" class="text-sm text-[var(--dh-text-muted)]">
            {{ record.sourceQuoteId ? 'La cotización aún no tiene un snapshot comercial disponible en Operations.' : 'Sin cotización · La apertura fue creada sin cotización.' }}
          </p>
        </DhCard>
        <DhCard v-if="record.sourceQuoteId" title="Semáforo comercial" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3" data-quo-commercial-summary>
          <div class="mb-2 flex flex-wrap items-center gap-2"><DhBadge :variant="commercialVariant">{{ commercialLabel }}</DhBadge></div>
          <p v-if="comparisonError" role="alert" class="text-xs text-[var(--dh-text-muted)]">No se pudo consultar la comparación. Actualice el expediente.</p>
          <p v-else-if="!comparison?.hasSnapshot" class="text-xs text-[var(--dh-text-muted)]">No hay snapshot aceptado suficiente para comparar.</p>
          <template v-else>
            <div class="grid gap-2 sm:grid-cols-3" aria-label="Resumen de comparación comercial">
              <div class="min-w-0 rounded-xl bg-[var(--dh-input)] p-3 flex flex-wrap items-center justify-between gap-2"><DhBadge variant="success">Coinciden</DhBadge><p class="text-lg font-bold tabular-nums">{{ comparisonCounts.match }}</p></div>
              <div class="min-w-0 rounded-xl bg-[var(--dh-input)] p-3 flex flex-wrap items-center justify-between gap-2"><DhBadge variant="warning">Por confirmar</DhBadge><p class="text-lg font-bold tabular-nums">{{ unconfirmedCount }}</p></div>
              <div class="min-w-0 rounded-xl bg-[var(--dh-input)] p-3 flex flex-wrap items-center justify-between gap-2"><DhBadge variant="danger">Diferencias</DhBadge><p class="text-lg font-bold tabular-nums">{{ discrepancyCount }}</p></div>
            </div>
          </template>
        </DhCard>
        <DhTabs v-model="quoSection" :items="quoSections" aria-label="Secciones de la cotización" class="col-span-full" />
        <DhCard v-if="quoSection === 'services'" title="Servicios de la QUO" subtitle="Servicios aceptados y nuevas solicitudes de cotización." padding="sm" class="col-span-full min-w-0">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm font-semibold">Servicios cotizados</p>
            <div v-if="canProposeQuoteService" class="flex flex-wrap gap-2">
              <DhButton :icon="Plus" label="Añadir servicios para cotizar" :disabled="requestingReview || quoteServiceBusy" @click="openQuoteServiceProposal()" />
              <DhButton variant="secondary" label="Retirar servicios" :disabled="requestingReview || quoteServiceBusy" @click="openQuoteServiceProposal(true)" />
            </div>
          </div>
          <div v-if="quoteServices.length" class="flex flex-wrap gap-2"><DhBadge v-for="service in quoteServices" :key="service" variant="neutral">{{ service }}</DhBadge></div>
          <p v-else class="text-xs text-[var(--dh-text-muted)]">Sin servicios en el snapshot.</p>
          <div class="mt-4 space-y-2">
            <p class="text-sm font-semibold">Servicios adicionales solicitados</p>
            <p v-if="commercialReviews === null" class="text-xs text-[var(--dh-text-muted)]">No se pudo consultar el registro de servicios.</p>
            <p v-else-if="!quoteServiceProposals.length" class="text-xs text-[var(--dh-text-muted)]">No hay solicitudes de nuevos servicios.</p>
            <div v-for="service in quoteServiceProposals" :key="service.id" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dh-border)] p-3">
              <p class="text-sm font-semibold">{{ service.serviceName }}</p>
              <DhBadge :variant="service.requiresPricingReview ? 'warning' : 'success'">{{ !service.requiresPricingReview ? 'Conciliado' : openCommercialReview?.matchesCurrentComparison ? 'Pendiente de Pricing' : 'Pendiente de envío' }}</DhBadge>
            </div>
            <p class="text-xs text-[var(--dh-text-muted)]">Los nuevos servicios se incluyen en la solicitud de modificación junto con las demás diferencias. Pricing cotiza sus costos y venta.</p>
          </div>
        </DhCard>
        <template v-if="workspace.commercialData && quoSection === 'summary'">
          <DhCard title="Ruta cotizada" padding="compact" class="col-span-full min-w-0 [&>header]:mb-3"><dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div v-for="field in quoteRouteFields" :key="field.label"><dt class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</dt><dd class="text-sm font-semibold break-words">{{ field.value }}</dd></div></dl><p v-if="!quoteRouteFields.length" class="text-sm text-[var(--dh-text-muted)]">Ruta no disponible</p></DhCard>
          <DhCard title="Condiciones operativas" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3"><dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div v-for="field in quoteOverviewFields" :key="field.label"><dt class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</dt><dd class="text-sm font-semibold break-words">{{ field.value }}</dd></div></dl><p v-if="!quoteOverviewFields.length" class="text-sm text-[var(--dh-text-muted)]">Sin datos disponibles</p></DhCard>
          <DhCard title="Mercancía y servicios" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3"><p v-if="readable(quoteData.cargoDescription)" class="text-sm font-semibold break-words">{{ readable(quoteData.cargoDescription) }}</p><p v-if="quoteEquipment.length" class="mt-1 text-sm">{{ quoteEquipment.join(' · ') }}</p><p v-if="Number(quoteData.weightValue) > 0" class="mt-1 text-sm">{{ readable(quoteData.weightValue) }} {{ readable(quoteData.weightUnit) || 'kg' }}</p><p v-if="Number(quoteData.packageCount) > 0" class="mt-1 text-sm">{{ readable(quoteData.packageCount) }} bultos</p><p v-if="Number(quoteData.volumeValue) > 0" class="mt-1 text-sm">{{ readable(quoteData.volumeValue) }} {{ readable(quoteData.volumeUnit) || 'CBM' }}</p><div v-if="quoteServices.length" class="mt-2 flex flex-wrap gap-1"><DhBadge v-for="service in quoteServices" :key="service" variant="neutral">{{ service }}</DhBadge></div></DhCard>
        </template>
        <OperationsQuoteFinancialDetail
          v-if="quoSection === 'detail' && financialQuote?.quoteOptionId &&
            auth.hasScope('dhole.operations.costs.view') && auth.hasScope('operations.cost.read') && auth.hasScope('operations.finance.manage')"
          :key="auth.sessionId ?? undefined" :case-id="record.id" :case-version="record.version"
          :quote-id="financialQuote.quoteId" :option-id="financialQuote.quoteOptionId" :revision="financialQuote.snapshotVersion"
          class="col-span-full min-w-0"
        />
        <template v-if="workspace.commercialData && quoSection === 'detail'">
          <DhCard v-for="group in quoteFieldGroups" :key="group.title" :title="group.title" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3" data-quo-field-group>
            <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="field in group.fields" :key="field.label" class="min-w-0">
                <dt class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</dt>
                <dd class="break-words text-sm font-semibold">{{ field.value }}</dd>
              </div>
            </dl>
          </DhCard>
          <DhCard title="Mercancía y equipos cotizados" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3">
            <p class="text-sm">{{ readable(quoteData.packageCount) || '—' }} bultos · {{ readable(quoteData.weightValue) || '—' }} {{ readable(quoteData.weightUnit) || 'kg' }} · {{ readable(quoteData.volumeValue) || '—' }} {{ readable(quoteData.volumeUnit) || 'CBM' }}</p>
            <p v-if="quoteEquipment.length" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ quoteEquipment.join(' · ') }}</p>
          </DhCard>
          <DhCard title="Servicios cotizados" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3">
            <div v-if="quoteServices.length" class="flex flex-wrap gap-2"><DhBadge v-for="service in quoteServices" :key="service" variant="neutral">{{ service }}</DhBadge></div>
            <p v-else class="text-xs text-[var(--dh-text-muted)]">Sin servicios en el snapshot.</p>
          </DhCard>
        </template>
        <template v-if="workspace.commercialData && quoSection === 'costs'">
        <DhCard v-if="auth.hasScope('operations.cost.read') && quoteTotals.length" title="Costos cotizados por moneda" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3">
              <div v-for="group in quoteTotals" :key="group.code" class="flex flex-wrap items-center gap-3 py-1 text-sm">
                <strong>{{ group.code }}</strong>
                <span>Costo: {{ group.completeCost ? amountLabel(group.cost) : 'Incompleto' }}</span>
              </div>
              <p class="text-xs text-[var(--dh-text-muted)]">No sustituye el total comercial ni incluye impuestos no registrados en los rubros.</p>
        </DhCard>
        </template>
        <template v-if="workspace.commercialData && quoSection === 'detail'">
        <DhCard v-if="quoteDocuments.length" :title="'Documentos comerciales (' + quoteDocuments.length + ')'" padding="sm" class="col-span-full min-w-0 [&>header]:mb-3">
              <div v-for="document in quoteDocuments" :key="document.id" class="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>{{ document.fileName }}</span>
                <DhButton v-if="document.storageId" size="sm" variant="secondary" label="Descargar" @click="downloadQuoteDocument(document)" />
              </div>
              <p v-if="quoteDocumentError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ quoteDocumentError }}</p>
        </DhCard>
        <DhCard v-if="quoteCargoRows.length" title="Detalle de mercancía de la QUO" padding="sm" class="col-span-full min-w-0">
              <DhDataTable :sticky-actions="false" :columns="quoteCargoColumns" :rows="quoteCargoRows" />
        </DhCard>
        </template>
        <DhCard v-if="record.sourceQuoteId && (quoSection === 'summary' || quoSection === 'services' || (quoSection === 'costs' && auth.hasScope('operations.cost.read')))" title="Comparación comercial" padding="sm" class="col-span-full min-w-0" :class="quoSection === 'costs' ? 'order-last' : ''" subtitle="Compara los datos aceptados y la referencia operativa de costos vigente con el IDTRA.">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <DhBadge :variant="commercialVariant">{{ commercialLabel }}</DhBadge>
            <p v-if="comparison?.hasSnapshot" class="text-sm text-[var(--dh-text-muted)]">{{ discrepancyCount }} diferencias · {{ unconfirmedCount }} datos por confirmar</p>
          </div>
          <p v-if="comparisonError" role="alert" class="text-sm text-[var(--dh-text-muted)]">No se pudo consultar la comparación. Actualice el expediente.</p>
          <p v-else-if="!comparison?.hasSnapshot" class="text-sm text-[var(--dh-text-muted)]">No hay snapshot aceptado suficiente para comparar. No se presume coincidencia.</p>
          <template v-else>
            <p v-if="!confirmedHold && (discrepancyCount || unconfirmedCount)" class="mb-3 text-sm text-[var(--dh-text-muted)]" role="status">Revisa las discrepancias y los datos pendientes. Estos indicadores no confirman un bloqueo HOLD; el estado operativo lo determina Operations.</p>
            <div v-if="quoSection === 'summary' && auth.hasScope('operations.cost.read')" class="mb-3 flex justify-end">
              <DhButton variant="secondary" label="Ver y añadir servicios" @click="quoSection = 'services'" />
              <DhButton variant="secondary" label="Validar costos y registrar cargos adicionales" @click="quoSection = 'costs'" />
            </div>
            <template v-if="quoSection === 'summary'">
            <DhTabs v-model="comparisonFilter" :items="comparisonFilters" aria-label="Filtrar datos de la comparación" class="mb-3" />
            <DhDataTable :sticky-actions="false" :columns="comparisonColumns" :rows="visibleComparisonRows" :empty-text="comparisonFilter === 'ATTENTION' ? 'No hay diferencias ni datos pendientes.' : 'No hay datos en esta categoría.'">
              <template #cell-quoted="{ row }">{{ comparisonValue(row, 'quoted') }}</template>
              <template #cell-current="{ row }">{{ comparisonValue(row, 'current') }}</template>
              <template #cell-status="{ row }"><DhBadge :variant="comparisonStatusVariant(row.status)">{{ comparisonStatusLabel(row.status) }}</DhBadge></template>
            </DhDataTable>
            <p class="mt-3 text-xs text-[var(--dh-text-muted)]">La ausencia de un dato no equivale a un cambio confirmado. El peso y volumen se comparan en unidades normalizadas.</p>
            </template>
            <template v-if="quoSection === 'costs'">
              <p class="mb-2 text-sm font-semibold">Costos pendientes de envío</p>
              <DhDataTable :sticky-actions="false" :columns="comparisonColumns" :rows="costReviewRows" empty-text="No hay costos modificados o adicionales por enviar.">
                <template #cell-quoted="{ row }">{{ comparisonValue(row, 'quoted') }}</template>
                <template #cell-current="{ row }">{{ comparisonValue(row, 'current') }}</template>
                <template #cell-status="{ row }"><DhBadge :variant="comparisonStatusVariant(row.status)">{{ comparisonStatusLabel(row.status) }}</DhBadge></template>
              </DhDataTable>
            </template>
            <div v-if="comparison.requiresFullRequotation" class="mb-3 flex flex-wrap items-center gap-2" role="alert">
              <DhBadge variant="danger">Recotización integral requerida</DhBadge>
              <p class="text-sm">Cambio de condiciones de la operación o múltiples costos. La alerta continúa hasta conciliar la revisión comercial.</p>
            </div>
            <section v-if="openCommercialReview || comparison.draft || comparison.canRequest" class="mt-4 space-y-3 border-t border-[var(--dh-border)] pt-3">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-semibold">Solicitud de modificación · {{ record.idtra }}</h3>
                <DhBadge v-if="comparison.draft" variant="warning">Borrador</DhBadge>
                <DhBadge v-if="openCommercialReview" variant="warning">{{ openCommercialReview.correction ? 'Corrección solicitada' : statusLabel(openCommercialReview.status) }}</DhBadge>
              </div>
              <div v-if="comparison.draft" class="space-y-2">
                <p class="text-sm">{{ draftQuoteNumber }} · Revisión {{ comparison.draft.commercialRevision }} · {{ pendingReviewRows.length }} cambios pendientes</p>
                <DhDataTable :columns="draftColumns" :rows="pendingReviewRows" :sticky-actions="false">
                  <template #cell-changeType="{ row }">{{ row.quoted == null ? 'Alta' : row.current == null ? 'Retiro' : 'Cambio' }}</template>
                  <template #cell-amount="{ row }">{{ draftCostDifference(row) }}</template>
                  <template #cell-reason="{ row }">{{ row.change?.reason || '—' }}</template>
                </DhDataTable>
              </div>
              <div v-if="openCommercialReview?.correction" class="rounded-lg border border-[var(--dh-border)] p-3 text-sm">
                <p class="font-semibold">{{ reviewCorrectionLabels.join(' · ') }}</p>
                <p>{{ openCommercialReview.correction.reason }}</p>
                <p v-if="openCommercialReview.correction.decidedAtUtc" class="text-xs text-[var(--dh-text-muted)]">Pricing · {{ dateLabel(openCommercialReview.correction.decidedAtUtc) }}</p>
              </div>
              <div v-if="comparison.canRequest" class="flex flex-wrap gap-2">
                <DhButton v-if="reviewCargoStage" size="sm" variant="secondary" :label="reviewCargoOpen ? 'Cerrar carga' : 'Editar carga'" :disabled="cargoBusy || originEditing" @click="reviewCargoOpen = !reviewCargoOpen; resetCargoDraft()" />
                <DhButton v-if="canEditGeneral || canEditOriginPlanning && level('COORDINACION_ORIGEN') === 'EDITABLE'" size="sm" variant="secondary" label="Editar datos operativos"
                  :disabled="reviewCargoOpen || originEditing" @click="reviewRouteOpen = true; startOriginEditing(canEditGeneral ? true : undefined)" />
                <DhButton v-if="auth.hasScope('operations.cost.read')" size="sm" variant="secondary" label="Validar costos" :disabled="originEditing || cargoBusy || !!cargoEdit" @click="quoSection = 'costs'" />
                <DhButton v-if="canProposeQuoteService" size="sm" variant="secondary" label="Añadir servicios" @click="openQuoteServiceProposal()" />
                <DhButton v-if="canProposeQuoteService" size="sm" variant="secondary" label="Retirar servicios" @click="openQuoteServiceProposal(true)" />
              </div>
              <div v-if="reviewRouteOpen && originEditing" class="space-y-2">
                <div ref="reviewRouteHost" />
                <div class="flex justify-end gap-2">
                  <DhButton variant="secondary" label="Cancelar" :disabled="originPlanningSaving" @click="discardOriginEditing" />
                  <DhButton label="Guardar datos operativos" :loading="originPlanningSaving" :disabled="!originCanSave" @click="finishOriginEditing" />
                </div>
              </div>
              <div v-if="reviewCargoOpen && reviewCargoStage" class="space-y-2">
                <OperationsCargoDetail :key="record.id + ':review:' + reviewCargoStage" :case-id="record.id" :version="record.version" :shipment="operationalShipment"
                  :stage="reviewCargoStage" :refresh-key="cargoRefreshKey" :equipment-labels="originEquipmentTypes"
                  :equipment-catalog="reviewCargoStage === 'COORDINACION_ORIGEN' ? originPlannedOptions : undefined"
                  managed mode="edit" :applied="cargoApplied" :applied-edit="cargoEdit" :blocked="documentationSaving"
                  @busy="cargoBusy=$event" @apply="(edit, snapshot, base) => applyAndSaveCargo(edit, snapshot, base, true)" />
                <DhButton v-if="cargoEdit" label="Guardar carga" :loading="documentationSaving" :disabled="cargoBusy" @click="saveReviewCargo" />
              </div>
              <details v-if="openCommercialReview?.rows?.length">
                <summary class="cursor-pointer text-sm font-semibold">Cambios enviados</summary>
                <ul class="divide-y divide-[var(--dh-border)]">
                  <li v-for="row in openCommercialReview.rows" :key="row.field" class="grid gap-1 py-2 text-sm sm:grid-cols-[1fr_2fr]">
                    <span class="font-medium">{{ row.label }}</span>
                    <div class="min-w-0 break-words">
                      <p>{{ row.quoted || 'Sin valor' }} → {{ row.current || 'Sin valor' }}</p>
                      <p v-if="row.change" class="text-xs text-[var(--dh-text-muted)]">{{ [row.change.actorName || row.change.actorId, row.change.team, row.change.stage, dateLabel(row.change.atUtc)].filter(Boolean).join(' · ') }}</p>
                      <p v-if="row.change?.reason" class="text-xs text-[var(--dh-text-muted)]">{{ row.change.reason }}</p>
                    </div>
                  </li>
                </ul>
              </details>
              <template v-if="comparison.canRequest && openCommercialReview?.correction">
                <DhTextarea v-model="reviewComment" label="Respuesta a Pricing" :disabled="requestingReview" :rows="3" />
                <DhButton label="Enviar corrección a Pricing" :loading="requestingReview"
                  :disabled="originEditing || checkBusy || cargoBusy || !!cargoEdit || selectedMatchIds.length > 0 ||
                    reviewComment.trim().length > 300 || !reviewComment.trim()" @click="refreshCommercialReview" />
              </template>
              <template v-if="comparison.draft">
                <DhTextarea v-if="comparison.canRequest && !openCommercialReview?.correction" v-model="reviewComment" :disabled="requestingReview" label="Motivo del envío (opcional)" :rows="2" />
                <p v-if="reviewSubmissionBlocked" class="text-sm text-[var(--dh-text-muted)]">{{ reviewSubmissionBlocked }}</p>
                <DhButton :label="`Enviar cambios a Pricing (${pendingReviewRows.length})`" :loading="requestingReview"
                  :disabled="!!reviewSubmissionBlocked" @click="requestCommercialReview()" />
              </template>
              <DhButton v-if="comparison.canRetryDelivery && comparison.canRequest && auth.hasScope('operations.cost.read')"
                size="sm" variant="secondary" label="Reintentar envío a Pricing" :loading="requestingReview" @click="retryCommercialReviewDelivery" />
              <p v-if="reviewFeedback" class="text-xs text-[var(--dh-text-muted)]" role="status">{{ reviewFeedback }}</p>
              <p v-else-if="reviewDraftChanged" class="text-sm text-[var(--dh-text-muted)]" role="status">El expediente cambió. Revisa el borrador antes de enviar.</p>
            </section>
            <p v-else-if="discrepancyCount && !comparison.canRequest && !comparison.currentReview" class="mt-3 text-xs text-[var(--dh-text-muted)]">No tienes autorización para solicitar la revisión de este trámite.</p>
            <div v-if="comparison.history.some(x => x.id !== comparison?.currentReview?.id)" class="mt-4 space-y-2 border-t border-[var(--dh-border)] pt-3">
              <p class="text-sm font-semibold">Historial de revisiones comerciales</p>
              <div v-for="review in comparison.history.filter(x => x.id !== comparison?.currentReview?.id)" :key="review.id" class="border-b border-[var(--dh-border)] pb-2 text-sm">
                <p class="font-semibold">{{ statusLabel(review.status) }} · {{ dateLabel(review.requestedAtUtc) }}</p>
                <p class="break-words text-xs">{{ review.reason }}</p>
              </div>
            </div>
          </template>
          <div v-if="pendingCommercialAlerts.length" class="mt-3 border-t border-[var(--dh-border)] pt-3">
            <p class="text-sm font-semibold">Revisiones de servicios registradas previamente</p>
            <p v-for="review in commercialReviews?.reviews || []" :key="review.id" class="mt-1 text-xs">{{ statusLabel(review.status) }} · {{ review.reason }}</p>
          </div>
        </DhCard>
        <DhCard v-if="auth.hasScope('operations.cost.read') && quoSection === 'costs'" class="col-span-full min-w-0" padding="sm" title="Costos de la QUO" :subtitle="comparison?.costReferenceRevision ? 'Referencia comercial vigente · revisión ' + comparison.costReferenceRevision : 'Consulta los costos y proveedores registrados.'">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-[var(--dh-text-muted)]">{{ costWorkspaceRows.length }} rubros {{ snapshotCosts.length ? (comparison?.lastReconciledReview ? 'de la referencia operativa conciliada' : 'de la QUO aceptada') : 'registrados' }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <DhButton v-if="costWorkspaceStageId" size="sm" variant="secondary" label="Ver costos de todas las etapas"
                :disabled="costSelectionBlocked || selectedMatchIds.length > 0" @click="costWorkspaceStageId = undefined" />
              <DhButton v-if="extraAreaOptions.length" :icon="Plus" label="Registrar cargo adicional" :disabled="extraBusy || requestingReview || checkBusy || selectedMatchIds.length > 0" @click="openAdditionalCost()" />
            </div>
          </div>
          <p v-if="costError" role="alert" class="text-sm text-[var(--dh-text-muted)]">No se pudo consultar la información comercial. Utiliza Actualizar.</p>
          <p v-else-if="snapshotCosts.length && costs.length !== snapshotCosts.length" class="mb-3 text-xs text-[var(--dh-text-muted)]">La tabla incluye todos los rubros de la referencia comercial vigente, incluso los pendientes de validación.</p>
          <p v-if="costChecksError" role="alert" class="mb-2 text-sm text-[var(--dh-text-muted)]">No se pudieron cargar las validaciones. Actualiza el expediente.</p>
          <p v-if="costChecks?.state === 'ALLOCATION_REVIEW_REQUIRED'" class="mb-2 text-sm text-[var(--dh-text-muted)]">La QUO requiere asignación de costos por IDTRA antes de validar.</p>
          <p v-if="!costError && !costChecksError && costChecks?.state === 'AVAILABLE' && costWorkspaceRows.length && !costWorkspaceRows.some(row => row.validation?.canValidate)" class="mb-2 text-sm text-[var(--dh-text-muted)]">Las acciones se habilitan en los rubros asignados a una etapa que puedes validar.</p>
          <p v-if="checkMessage" role="status" class="mb-2 text-sm">{{ checkMessage }}</p>
          <p v-if="costBatchError" role="alert" class="mb-2 text-sm">{{ costBatchError }}</p>
          <div v-if="pendingMatchIds.length || selectedMatchIds.length" class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <DhCheckbox :model-value="allPendingSelected" label="Marcar todos los pendientes" :disabled="costSelectionBlocked || !pendingMatchIds.length" @update:model-value="toggleAllPendingMatches" />
              <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Marca únicamente los costos que coinciden. Guarda las marcas antes de registrar diferencias o cargos adicionales.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs text-[var(--dh-text-muted)]">{{ selectedMatchIds.length }} seleccionados</span>
              <DhButton size="sm" variant="secondary" label="Limpiar selección" :disabled="costSelectionBlocked || !selectedMatchIds.length" @click="selectedMatchIds = []" />
              <DhButton size="sm" :icon="Check" :label="'Guardar coincidencias (' + selectedMatchIds.length + ')'" :loading="costBatchBusy" :disabled="costSelectionBlocked || !selectedMatchIds.length" @click="saveSelectedCostChecks" />
            </div>
          </div>
          <div v-if="costChecks?.pickup" class="mb-3 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--dh-border)] p-3">
            <div>
              <p class="font-semibold">Recolecta · costo adicional de origen</p>
              <p class="text-sm tabular-nums">{{ currencyValue(costChecks.pickup.currencyCode) }} {{ amountLabel(costChecks.pickup.amount) }}</p>
              <p v-if="costChecks.pickup.reason" class="text-xs text-[var(--dh-text-muted)]">{{ costChecks.pickup.reason }}</p>
            </div>
            <DhBadge variant="warning">Pendiente de incorporar a la QUO</DhBadge>
          </div>
          <p v-if="!costError && !costRows.length" class="text-sm text-[var(--dh-text-muted)]">No hay rubros disponibles en la cotización aceptada.</p>
          <p v-if="!costError && costWorkspaceStageId && !costWorkspaceRows.length" class="mb-3 text-sm text-[var(--dh-text-muted)]">La referencia vigente no tiene rubros asignados a esta etapa.</p>
          <section v-for="group in costError ? [] : costGroups" :key="group.key" class="mb-5 min-w-0 space-y-2">
            <header class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="font-semibold">
                <DhButton variant="ghost" size="sm" :icon="ChevronDown" :label="group.title"
                  :aria-expanded="!collapsedCostGroups.includes(group.key)" @click="toggleCostGroup(group.key)" />
              </h3>
              <span class="text-xs tabular-nums text-[var(--dh-text-muted)]">
                {{ group.rows.length }} rubros · {{ group.validated }} de {{ group.rows.length }} validados
              </span>
            </header>
            <div v-show="!collapsedCostGroups.includes(group.key)" class="min-w-0 space-y-2">
              <dl v-for="total in group.totals" :key="total.code"
                class="grid grid-cols-3 gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2 text-xs tabular-nums">
                <div v-for="metric in [{ label: 'Cotizado', value: total.quoted }, { label: 'Confirmado', value: total.confirmed }, { label: 'Solicitado', value: total.requested }]" :key="metric.label">
                  <dt class="text-[var(--dh-text-muted)]">{{ metric.label }}</dt>
                  <dd class="font-semibold">{{ metric.value == null ? '—' : total.code + ' ' + amountLabel(metric.value) }}</dd>
                </div>
              </dl>
              <DhDataTable v-if="group.rows.length" compact :sticky-actions="false" :columns="costColumns" :rows="group.rows" row-key="id"
                :row-clickable="false" class="[&_.dh-data-table-desktop_td]:py-2 [&_.dh-data-table-desktop_th]:py-2">
              <template #cell-description="{ row }">
                <p class="break-words font-semibold">{{ readable(row.description) || 'Rubro pendiente de identificar' }}</p>
                <p v-if="row.validation?.stageKind === 'HUB' || row.validation?.ambiguous" class="text-xs text-[var(--dh-text-muted)]">{{ row.validation.ambiguous ? 'Tramo por confirmar' : [row.validation.segment, row.validation.team].filter(Boolean).join(' · ') }}</p>
                <p v-if="row.validation?.service && row.validation.service !== row.costDetailType" class="text-xs text-[var(--dh-text-muted)]">{{ row.validation.service }}</p>
              </template>
              <template #cell-supplierName="{ row }"><span class="block break-words">{{ readable(row.validation?.supplierName ?? row.supplierName) || '—' }}</span></template>
              <template #cell-costDetailType="{ row }">{{ costCategoryLabel(row.commercialCategory ?? row.costDetailType) }}</template>
              <template #cell-unitCost="{ row }"><span>{{ row.quantity ?? '—' }} × {{ amountLabel(row.unitCost) }}</span><p class="text-xs text-[var(--dh-text-muted)]">{{ chargeBasisLabel(row.chargeBasis) }}</p></template>
              <template #cell-costAmount="{ row }"><span class="whitespace-nowrap font-semibold tabular-nums">{{ currencyValue(row.currencyCode, row.currencyName) || 'Moneda pendiente' }} {{ amountLabel(row.costAmount) }}</span></template>
              <template #cell-actual="{ row }">
                <span v-if="row.validation?.confirmedAmount != null" class="tabular-nums">{{ currencyValue(row.currencyCode, row.currencyName) }} {{ amountLabel(row.validation.confirmedAmount) }}</span>
                <span v-else>—</span>
              </template>
              <template #cell-request="{ row }">
                <template v-if="row.validation?.requestedAmount != null">
                  <p class="whitespace-nowrap font-semibold tabular-nums">{{ currencyValue(row.validation.requestedCurrency) || currencyValue(row.currencyCode, row.currencyName) }} {{ amountLabel(row.validation.requestedAmount) }}</p>
                  <p v-if="row.validation.difference != null" class="text-xs tabular-nums">Diferencia {{ amountLabel(row.validation.difference) }}</p>
                  <p v-else class="text-xs">Cambio de moneda</p>
                  <p v-if="row.validation.reason" class="max-w-64 break-words text-xs text-[var(--dh-text-muted)]">{{ row.validation.reason }}</p>
                </template>
                <span v-else>—</span>
              </template>
              <template #cell-commercial="{ row }">
                <dl v-if="row.saleAmount != null" class="text-xs tabular-nums">
                  <div> <dt class="inline">Venta </dt><dd class="inline">{{ amountLabel(row.saleAmount) }}</dd></div>
                  <div> <dt class="inline">Utilidad </dt><dd class="inline">{{ amountLabel(row.utility) }}</dd></div>
                  <div v-if="row.margin != null"> <dt class="inline">Margen </dt><dd class="inline">{{ amountLabel(row.margin) }} %</dd></div>
                </dl>
                <span v-else>—</span>
              </template>
              <template #cell-validation="{ row }">
                <div v-if="row.validation" class="space-y-1">
                  <DhBadge :variant="['MATCH', 'UPDATED'].includes(row.validation.status) ? 'success' : row.validation.status === 'CHANGED' ? 'warning' : 'neutral'">
                    {{ selectedMatchIds.includes(row.id) ? 'Por guardar' : costStatusLabels[row.validation.status] }}
                  </DhBadge>
                  <p v-if="row.validation.checkedAtUtc" class="text-xs text-[var(--dh-text-muted)]">{{ [row.validation.actorName || row.validation.checkedBy && (actors.find(actor => actor.id === row.validation?.checkedBy)?.displayName || responsibleNames[row.validation.checkedBy] || row.validation.checkedBy), new Date(row.validation.checkedAtUtc).toLocaleString('es-CR')].filter(Boolean).join(' · ') }}</p>
                  <div v-if="row.validation.canValidate" class="flex flex-col items-start gap-1">
                    <DhButton v-if="canSelectMatch(row)" :disabled="costSelectionBlocked || selectedMatchIds.length > 0" size="sm" variant="secondary" label="Coincide" @click="openCostCheck(row, row.validation, 'MATCH')" />
                    <DhCheckbox :model-value="['MATCH', 'UPDATED'].includes(row.validation.status) || selectedMatchIds.includes(row.id)" label="Sí coincide" :disabled="costSelectionBlocked || !canSelectMatch(row)" @update:model-value="toggleCostMatch(row, $event)" />
                    <DhButton size="sm" variant="secondary" label="No coincide" :disabled="costSelectionBlocked || selectedMatchIds.length > 0" @click="openCostCheck(row, row.validation, 'CHANGED')" />
                    <DhButton v-if="row.costAmount != null && row.costAmount > 0" size="sm" variant="ghost" label="No aplica" :disabled="costSelectionBlocked || selectedMatchIds.length > 0" @click="openCostCheck(row, row.validation, 'NOT_APPLICABLE')" />
                  </div>
                  <span v-else class="text-xs text-[var(--dh-text-muted)]">{{ row.validation?.allocated === false ? 'Sin asignación a este IDTRA' : row.validation?.area && !row.validation.ambiguous ? 'Solo consulta' : 'Responsabilidad por confirmar' }}</span>
                </div>
                <span v-else>—</span>
              </template>
              </DhDataTable>
            </div>
          </section>
          <div v-if="additionalCostRows.length" class="mt-4 space-y-2">
            <p class="font-semibold">Cargos adicionales registrados</p>
            <DhDataTable :sticky-actions="false" :columns="additionalCostColumns" :rows="additionalCostRows">
              <template #cell-description="{ row }"><p class="font-semibold">{{ row.description }}</p><p class="text-xs text-[var(--dh-text-muted)]">{{ row.reason }}</p></template>
              <template #cell-area="{ row }">{{ extraAreaLabel(row.area) }}</template>
              <template #cell-amount="{ row }"><p class="font-semibold tabular-nums">{{ currencyValue(row.currencyCode) }} {{ amountLabel(row.amount) }}</p><p class="text-xs">{{ row.quantity }} × {{ amountLabel(row.unitCost) }} · {{ chargeBasisLabel(row.chargeBasis) }}</p></template>
              <template #cell-actions="{ row }"><DhBadge variant="warning">Cargo adicional</DhBadge><DhButton v-if="row.canEdit" class="mt-1" variant="secondary" size="sm" :icon="Pencil" label="Editar" :disabled="extraBusy || requestingReview || checkBusy || selectedMatchIds.length > 0" @click="openAdditionalCost(row)" /></template>
            </DhDataTable>
          </div>
        </DhCard>
        <DhCard v-if="auth.hasScope('operations.cost.read') && auth.hasScope('operations.finance.manage') && commercialConditions && quoSection === 'detail' && (commercialConditions.includes || commercialConditions.excludes || commercialConditions.subjectTo)" title="Condiciones de la QUO aceptada" padding="sm" class="col-span-full min-w-0">
          <div class="grid gap-3 lg:grid-cols-3">
            <DhCard v-for="term in [{ label: 'Incluye', value: commercialConditions.includes }, { label: 'No incluye', value: commercialConditions.excludes }, { label: 'Sujeto a', value: commercialConditions.subjectTo }].filter(term => term.value)" :key="term.label" :title="term.label" padding="compact" class="min-w-0">
              <p class="whitespace-pre-wrap break-words text-sm">{{ term.value }}</p>
            </DhCard>
          </div>
        </DhCard>
      </div>

      <div v-else data-operational-workspace ref="operationalTimelineAnchor">


        <OperationsStageTimeline :steps="operationalTimelineSteps" :id-prefix="selectedRoutingId || selectedTab" :enabled="['COORDINACION_ORIGEN','TRANSITO','DESTINO','PANAMA','COSTA_RICA','DOCUMENTACION','APERTURAS','FINANZAS'].includes(selectedTab)">

          <template v-if="['APERTURAS','COORDINACION_ORIGEN','DOCUMENTACION','TRANSITO','DESTINO','FINANZAS'].includes(selectedTab) && level(selectedTab) !== 'LOCKED' && level(selectedTab) !== 'NOT_APPLICABLE'">
          <DhCard v-for="stage in workspaceStageHeaders" :key="'stage-header:' + stage.stageId" data-stage-identity-card :data-destination-stage-header="selectedTab === 'DESTINO' && stage.active ? '' : undefined" :data-destination-stage-preview="selectedTab === 'DESTINO' && !stage.active ? '' : undefined" :icon="Layers3" :title="stage.title" padding="sm" class="min-w-0 order-[1] 2xl:col-span-2 [&>header]:mb-3" subtitle="Información de la etapa y trabajo de los equipos autorizados.">
            <div class="space-y-3">
              <div class="flex flex-wrap gap-2"><DhBadge :variant="operationsStageState(stage.stageStatus).variant">{{ operationsStageState(stage.stageStatus).label }}</DhBadge><DhBadge variant="neutral">{{ stage.canEdit ? 'Editable según permisos' : 'Solo lectura' }}</DhBadge></div>
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Equipo</p><p class="font-bold">{{ stage.teamName || 'Pendiente' }}</p></div>
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Inicio</p><p class="font-bold">{{ dateLabel(stage.startedAtUtc) }}</p></div>
              </div>
              <div v-if="selectedTab === 'COORDINACION_ORIGEN' && origin" class="rounded-xl border border-[var(--dh-border)] p-4">
                <p class="text-xs font-bold text-[var(--dh-text-muted)]">Estado específico de Origen</p>
                <p class="mt-2 font-black">{{ managementPending(stage.stageId) ? record?.managementValidationLabel : statusLabel(origin.progress?.statusCode || origin.stage.status) }}</p>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Salida real: {{ dateLabel(origin.progress?.actualDepartureAtUtc) }}</p>
                <div v-if="originRegularStatusEditable || managementSelectable(stage.stageId)" class="mt-4 space-y-2">
                  <DhSelect :model-value="displayedStageStatus(stage.stageId,originStatus)" label="Actualizar estado operativo" :options="managementOptions(stage.stageId,originRegularStatusEditable ? originStatusChoices : [{value:originStatus,label:statusLabel(originStatus)}],originStatus)" :disabled="managementBusy || (managementPending(stage.stageId) && !managementStage(stage.stageId)?.canResolve)" @update:model-value="selectStageStatus(stage.stageId,String($event),code=>{if(originRegularStatusEditable) originStatus=code})" />
                  <p v-if="managementError" role="alert" class="text-sm">{{ managementError }}</p>
                  <DhButton v-if="originRegularStatusEditable && !managementPending(stage.stageId) && !canEditOriginPlanning" :icon="Save" label="Cambiar estado operativo" :loading="savingOrigin"
                    :disabled="originEditing || cargoEdit !== null || !canEditOriginProgress || originPlanningDirty || weightDirty || originPlanningSaving || originStatus === (origin.progress?.statusCode || 'ORIGIN_COORDINATION')" @click="saveOriginStatus" />
                  <p class="text-xs text-[var(--dh-text-muted)]">{{ directOriginTracking ? 'Al confirmar la salida, continúa el seguimiento en la pestaña Tránsito con el mismo operativo.' : 'La ruta operativa define el siguiente equipo tras confirmar la salida real.' }}</p>
                </div>
              </div>

              <div v-if="stage.active && selectedTab !== 'COORDINACION_ORIGEN'" class="rounded-xl border border-[var(--dh-border)] p-4"><p class="text-xs font-bold text-[var(--dh-text-muted)]">Estado específico de {{ stage.title }}</p><p class="mt-2 font-black">{{ managementPending(stage.stageId) ? record?.managementValidationLabel : statusLabel(stage.stageStatus) }}</p>
                <DhSelect v-if="stage.stageStatus && managementSelectable(stage.stageId)" class="mt-4" label="Actualizar estado operativo" :model-value="displayedStageStatus(stage.stageId,stage.stageStatus)" :options="managementOptions(stage.stageId,[{value:stage.stageStatus,label:statusLabel(stage.stageStatus)}],stage.stageStatus)" :disabled="managementBusy || (managementPending(stage.stageId) && !managementStage(stage.stageId)?.canResolve)" @update:model-value="selectStageStatus(stage.stageId,String($event))" />
                <p v-if="managementError && managementSelectable(stage.stageId)" role="alert" class="text-sm">{{ managementError }}</p>
              </div>
              <p v-if="!stage.active" class="text-sm text-[var(--dh-text-muted)]">Esta etapa todavía no está disponible para este usuario. Consultar la ruta no activa etapas ni concede permisos.</p>
            </div>
          </DhCard>
          <DhCard data-stage-route-card :data-transit-route-card="selectedTab === 'TRANSITO' ? '' : undefined" :data-destination-route-card="selectedTab === 'DESTINO' ? '' : undefined" title="Ruta y participantes" class="min-w-0 order-[0] 2xl:col-span-2 [&>header]:mb-3" padding="compact">
            <template #actions>
              <DhButton v-if="selectedTab === 'COORDINACION_ORIGEN' && level('COORDINACION_ORIGEN') === 'EDITABLE' && !originEditing && canEditOriginPlanning" :icon="Pencil" variant="secondary" size="sm" label="Modificar datos" :disabled="loading || cargoBusy" @click="startOriginEditing" />
              <DhButton v-if="selectedTab === 'COORDINACION_ORIGEN' && polCorrectionAllowed && !originEditing" label="Rectificar POL" variant="secondary" size="sm" :disabled="loading || polCorrectionBusy" @click="openPolCorrection()" />
              <DhButton v-if="selectedTab === 'DESTINO' && auth.hasScope('operations.inventory.read')" variant="secondary" size="sm" label="Consultar inventario regional" @click="router.push({name:'operations-inventory'})" />
            </template>
            <div v-if="selectedTab === 'COORDINACION_ORIGEN' && originEditing && !generalEditing" ref="originRouteHost" />
            <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="field in sharedStageRouteFields" :key="field.label" class="min-w-0">
                <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p>
                <p class="break-words text-sm font-semibold">{{ field.value || 'Por confirmar' }}</p>
              </div>
            </div>
          </DhCard>
          <DhCard data-operational-cargo-card :title="selectedTab === 'COORDINACION_ORIGEN' ? 'Datos de mercancía' : 'Equipos y mercancías'" padding="compact" class="min-w-0 order-[15] 2xl:col-span-2 [&>header]:mb-3">
            <template #actions><DhButton v-if="selectedTab === 'DOCUMENTACION' && documentationCargoEditable && !documentationEditing" label="Modificar datos" :icon="Pencil" variant="secondary" @click="startDocumentationEdit" /></template>
            <DhInput v-if="selectedTab === 'COORDINACION_ORIGEN' && originEditing && !generalEditing && originFclBento" :model-value="originDetailsDraft.values.estimatedLoadingDate ?? ''" @update:model-value="originDetailsDraft.values.estimatedLoadingDate = String($event ?? '')" type="date" label="Cargue estimado" />
            <p v-else-if="selectedTab === 'COORDINACION_ORIGEN' && originFclBento" class="mb-2 text-sm">
              Cargue estimado · {{ originDetailsBase.values.estimatedLoadingDate || 'Por confirmar' }}
            </p>
            <div v-if="selectedTab === 'COORDINACION_ORIGEN' && originEditing && !generalEditing && originClassificationDirty && originNeedsPlannedEquipment" ref="originCargoHost" />
            <OperationsCargoDetail :key="record.id + ':' + selectedTab" :case-id="record.id" :version="record.version" :shipment="operationalShipment" :refresh-key="cargoRefreshKey" :equipment-labels="originEquipmentTypes" managed :stage="selectedTab" :stage-id="selectedTab === 'COORDINACION_ORIGEN' ? selectedOriginStageId : undefined" :equipment-catalog="selectedTab === 'COORDINACION_ORIGEN' && !originClassificationDirty ? originPlannedOptions : undefined"
              :begin-edit="selectedTab === 'COORDINACION_ORIGEN' && canEditOriginPlanning && !generalEditing ? startOriginEditing : selectedTab === 'DOCUMENTACION' && documentationCargoEditable ? startDocumentationEdit : undefined" :applied="['COORDINACION_ORIGEN','DOCUMENTACION'].includes(selectedTab) ? cargoApplied : undefined" :applied-edit="['COORDINACION_ORIGEN','DOCUMENTACION'].includes(selectedTab) ? cargoEdit : undefined" :mode="(selectedTab === 'COORDINACION_ORIGEN' && originEditing && !generalEditing && !originClassificationDirty) || (selectedTab === 'DOCUMENTACION' && documentationEditing) ? 'edit' : 'read'" :blocked="selectedTab === 'COORDINACION_ORIGEN' ? originPlanningSaving || originPlanningStale : selectedTab === 'DOCUMENTACION' && (documentationSaving || documentationVersion !== record.version && documentationEditing)" @busy="cargoBusy=$event" @apply="applyAndSaveCargo" />
            <DhInput v-if="selectedTab === 'COORDINACION_ORIGEN' && originEditing && !generalEditing"  :model-value="originDetailsDraft.values.tracking || ''" @update:model-value="originDetailsDraft.values.tracking = String($event || '')" label="Número de tracking" :maxlength="250" />
            <OperationsTrackingNumber v-else-if="trackingSnapshot" :value="trackingPublished" :draft="trackingDraft" :editable="false" :busy="trackingBusy" :dirty="false" :error="trackingError" />
            <p v-else><span class="text-xs text-[var(--dh-text-muted)]">Número de tracking</span> · {{ trackingPublished || 'Por confirmar' }}</p>
          <div v-if="selectedTab === 'DOCUMENTACION' && documentationEditing" class="sticky bottom-0 z-20 flex flex-wrap justify-end gap-2">
              <DhButton label="Cancelar" variant="secondary" :disabled="documentationSaving || cargoBusy" @click="cancelDocumentationEdit" />
              <DhButton label="Guardar cambios" :loading="documentationSaving" :disabled="!cargoEdit || cargoBusy || documentationVersion !== record.version" @click="saveDocumentationEdit" />
            </div>

            <template v-if="!originFullEquipmentMeasurements && (selectedTab !== 'COORDINACION_ORIGEN' || !originEditing)">
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Peso estimado (kg)</p><p class="font-semibold">{{ amountLabel(estimatedWeightKg) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Peso real total (kg)</p><p class="font-semibold">{{ amountLabel(originFtlWeightFromEquipment ? originFtlEquipmentWeightKg : confirmedWeightKg) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Diferencia (kg)</p><p class="font-semibold">{{ amountLabel(originFtlWeightFromEquipment ? draftWeightDifference : weightDifference) }}</p></div>
            </div>
            <div v-for="group in visibleOriginGroups.filter(item=>originCargoGroup(item.title))" :key="group.title" class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="field in group.fields" :key="field.key" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm font-semibold">{{ field.key === 'invoiceReference' ? invoiceReferenceLabel : originFieldLabelValue(field) }}</p></div>
            </div>

            </template>
          </DhCard>
          <DhCard v-if="selectedTab !== 'COORDINACION_ORIGEN' && !originFullEquipmentMeasurements && originContainerRows.length" data-stage-equipment-card :data-transit-equipment-card="selectedTab === 'TRANSITO' ? '' : undefined" :data-destination-equipment-card="selectedTab === 'DESTINO' ? '' : undefined" :title="originFtlProfile ? 'Furgones y marchamos' : 'Contenedores y marchamos'" padding="sm" class="min-w-0 order-[7] 2xl:col-span-2 [&>header]:mb-3">
          <DhDataTable :sticky-actions="false" compact :columns="originContainerColumns" :rows="originContainerPageRows">
            <template #cell-type="{ row }">{{ row.index + 1 }} · {{ row.type }}</template>
            <template #cell-actions="{ row }"><DhButton size="sm" variant="ghost" label="Ver datos" @click="openEquipmentExtra(row.index)" /></template>
          </DhDataTable>
          <p class="text-sm tabular-nums">Peso total: {{ amountLabel(originFtlEquipmentWeightKg) }} KG · Volumen total: {{ amountLabel(originEquipmentVolumeCbm) }} CBM</p>
          <DhPagination v-if="originContainerRows.length > 10" :page="originContainerCurrentPage" :page-size="originContainerPageSize" :total="originContainerRows.length" @update:page="originContainerPage = $event" @update:page-size="originContainerPageSize = $event" />
        </DhCard>
          </template>
          <OperationsStageSummary v-if="selectedTab === 'FINANZAS' && ['EDITABLE','READ_ONLY'].includes(level('FINANZAS'))" data-finance-route-summary class="min-w-0 order-[20] 2xl:col-span-2"
            :stages="summaryStageCards" :legs="summaryLegCards" />
          <DhCard v-if="['COORDINACION_ORIGEN','TRANSITO','DESTINO'].includes(selectedTab) && (selectedTab === 'TRANSITO' || transitRouteOverview.length || itineraryCurrent?.expectedHubRoute?.length || itineraryCurrent?.canPrepare || standardHubDraft) && (!directOriginTracking || itineraryCurrent?.expectedHubRoute?.length || itineraryCurrent?.transit.length || transitRouteOverview.length || itineraryError || workflowError)" data-transit-itinerary-card title="Itinerario por tramo" padding="sm" class="min-w-0 order-[10] 2xl:col-span-2 [&>header]:mb-3" subtitle="Fechas planificadas, estimadas y reales independientes.">
            <div v-if="selectedTab === 'TRANSITO' && transitHandoffPanama && transitTrackingCurrent?.arrivalAt" class="space-y-2 pb-3">
              <DhBadge :variant="transitHandoffDone ? 'success' : 'neutral'">{{ transitHandoffDone ? 'Arribo a Panamá confirmado · Tránsito completado' : 'Arribo a Panamá confirmado · Transferencia pendiente' }}</DhBadge>
              <p class="text-sm">La transferencia administrativa se gestiona en el panel Cierre de Tránsito, no en el itinerario.</p>
            </div>
            <div v-if="transitRouteOverview.length" class="space-y-2 pb-3">
              <div v-for="leg in transitRouteOverview" v-show="!sharedItineraryLegs.some(row => row.id === leg.id)" :key="'overview:' + leg.id" class="rounded-xl border border-[var(--dh-border)] p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-sm font-semibold">{{ hubLegLabel(leg) }} · {{ leg.sequence }}</p>
                  <DhBadge variant="neutral">{{ statusLabel(leg.status) }}</DhBadge>
                </div>
                <p class="text-sm break-words">{{ leg.fromLabel }} → {{ leg.toLabel }}</p>
                <template v-if="!sharedItineraryLegs.some(row => row.id === leg.id)">
                  <p class="text-xs text-[var(--dh-text-muted)]">Seguimiento compartido · Movimientos reales a cargo del equipo responsable</p>
                  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                    <p>ETD: {{ formatLegCalendarDate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes) || 'Por confirmar' }}</p>
                    <p>ETA: {{ formatLegCalendarDate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes) || 'Por confirmar' }}</p>
                    <template v-if="leg.transportCode === 'AIR'">
                      <p v-if="leg.flight">Número de vuelo · {{ leg.flight }}</p>
                      <p v-if="leg.airConnectionAirportName">Aeropuerto de conexión · {{ leg.airConnectionAirportName }}</p>
                    </template>
                    <template v-else-if="leg.transportCode === 'MARITIME' && leg.sharedTransport?.modality === 'LCL'">
                      <p v-if="leg.sharedTransport.vessel">Buque · {{ leg.sharedTransport.vessel }}</p>
                      <p v-if="leg.sharedTransport.voyage">Viaje · {{ leg.sharedTransport.voyage }}</p>
                    </template>
                    <p>ATD: {{ dateLabel(leg.actualDepartureAtUtc) }}</p>
                    <p>ATA: {{ dateLabel(leg.actualArrivalAtUtc) }}</p>
                  </div>
                </template>
              </div>
            </div>
            <div v-for="leg in sharedItineraryLegs" :key="leg.id" class="space-y-3 border-b border-[var(--dh-border)] py-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div><p class="text-sm font-semibold">Tramo {{ leg.sequence }} · {{ leg.fromLabel }} → {{ leg.toLabel }}</p><p v-if="leg.ownerDepartment" class="text-xs text-[var(--dh-text-muted)]">Responsable: {{ summaryDepartmentLabel(leg.ownerDepartment) }}</p></div>
                <DhBadge variant="neutral">{{ statusLabel(leg.status) }} · {{ leg.transportCode }}</DhBadge>
              </div>
              <OperationsLegAirline v-if="leg.transportCode === 'AIR'" :key="record.id + ':' + leg.id"
                :case-id="record.id" :case-version="itineraryCurrent?.caseVersion ?? record.version"
                :leg-id="leg.id" :leg-version="leg.version" :stage-id="leg.ownerStageId || leg.transitStageId"
                :airline="leg.airline" :can-edit="leg.canEditAirline"
                :disabled="record.version !== itineraryCurrent?.caseVersion || originEditing || !!legDraft"
                @saved="load(true)" />
              <div v-if="leg.transportCode === 'AIR' && (leg.flight || leg.airConnectionAirportName)" class="grid gap-2 sm:grid-cols-2 text-sm">
                <p v-if="leg.flight">Número de vuelo · {{ leg.flight }}</p>
                <p v-if="leg.airConnectionAirportName">Aeropuerto de conexión · {{ leg.airConnectionAirportName }}</p>
              </div>
              <div v-else-if="leg.transportCode === 'MARITIME' && leg.sharedTransport?.modality === 'LCL'" class="grid gap-2 sm:grid-cols-2 text-sm">
                <p v-if="leg.sharedTransport.vessel">Buque · {{ leg.sharedTransport.vessel }}</p>
                <p v-if="leg.sharedTransport.voyage">Viaje · {{ leg.sharedTransport.voyage }}</p>
              </div>
              <div v-if="leg.consolidationReference || leg.canLinkConsolidation" class="space-y-2">
                <p class="text-sm">Consolidado del tramo: {{ leg.consolidationReference || 'Sin asociar' }}</p>
                <DhButton v-if="leg.canLinkConsolidation && !legConsolidationDraft" label="Asociar consolidado" :disabled="legConsolidationBusy" @click="openLegConsolidation(leg)" />

              </div>
              <div class="grid gap-2 sm:grid-cols-2 text-sm">
                <p>Salida planificada: {{ leg.plannedDepartureAtUtc ? dateLabel(leg.plannedDepartureAtUtc) : 'No registrada' }}</p><p>Llegada planificada: {{ leg.plannedArrivalAtUtc ? dateLabel(leg.plannedArrivalAtUtc) : 'No registrada' }}</p>
                <p>ETD: {{ formatLegCalendarDate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes) || 'Por confirmar' }} <span v-if="leg.estimatedDepartureSource">({{ leg.estimatedDepartureSource }})</span></p>
                <p>ETA: {{ formatLegCalendarDate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes) || 'Por confirmar' }} <span v-if="leg.estimatedArrivalSource">({{ leg.estimatedArrivalSource }})</span></p>
                <p>Salida real (hora local): {{ leg.actualDepartureAtUtc ? dateLabel(leg.actualDepartureAtUtc) : 'Por confirmar' }}</p><p>Llegada real (hora local): {{ leg.actualArrivalAtUtc ? dateLabel(leg.actualArrivalAtUtc) : 'Por confirmar' }}</p>
              </div>
              <div class="grid gap-2 sm:grid-cols-3">
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Tránsito estimado</p><p class="text-sm font-semibold">{{ leg.estimatedTransit.state === 'CALCULATED' && leg.estimatedTransit.days != null ? new Intl.NumberFormat('es-CR', { maximumFractionDigits: 2 }).format(leg.estimatedTransit.days) + ' días' : 'Por confirmar' }}</p></div>
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Tránsito real</p><p class="text-sm font-semibold">{{ leg.actualTransit?.state === 'CALCULATED' && leg.actualTransit.days != null ? new Intl.NumberFormat('es-CR', { maximumFractionDigits: 2 }).format(leg.actualTransit.days) + ' días' : 'Por confirmar' }}</p></div>
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Desviación vs. llegada planificada</p><p class="text-sm font-semibold">{{ leg.arrivalDeviationDays == null ? 'Sin base de comparación' : new Intl.NumberFormat('es-CR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(leg.arrivalDeviationDays) + ' días' }}</p><DhBadge v-if="leg.arrivalDeviationDays != null" :variant="leg.arrivalDeviationDays > 0 ? 'warning' : 'success'">{{ leg.actualArrivalAtUtc ? 'Real' : 'Estimada' }}</DhBadge></div>
              </div>
              <DhButton v-if="leg.canConfirmActuals && (leg.ownerDepartment === 'TRANSITO')" :label="leg.actualDepartureAtUtc ? transitArrivalLabel(leg.transportCode) : 'Confirmar salida real'" :disabled="workflowBusy || !workflowActualScope || (!!leg.actualDepartureAtUtc && !!leg.checklistHandoffRequired && !stageCanAdvance(leg.transitStageId))" @click="openActual(leg)" />
              <p v-if="leg.actualConfirmationBlockCode || (leg.canConfirmActuals && !workflowActualScope)" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ workflowErrorLabels[leg.actualConfirmationBlockCode || 'OPERATIONS_SCOPE_REQUIRED'] || 'El tramo todavía no permite confirmar fechas reales.' }}</p>
              <div v-if="leg.actualConfirmationBlockCode === 'OPERATIONS_PREVIOUS_DESTINATION_REQUIRED'" class="space-y-2">
                <p class="text-sm">Gestión intermedia pendiente: {{ intermediateDestinationLabel(leg) }}. El equipo responsable debe confirmar la transferencia local antes de iniciar este tramo.</p>
                <DhButton v-if="previousDestination(leg)" variant="secondary" :label="'Ir a gestión intermedia · ' + intermediateDestinationLabel(leg)" @click="selectCaseTab('DESTINO')" />
                <p v-else class="text-xs text-[var(--dh-text-muted)]">La gestión corresponde al equipo de destino intermedio autorizado.</p>
              </div>
              <p v-if="leg.canConfirmActuals && leg.actualDepartureAtUtc && leg.checklistHandoffRequired && !stageCanAdvance(leg.transitStageId)" class="text-sm text-[var(--dh-text-muted)]">Completa el checklist de Tránsito para confirmar el movimiento y transferir la etapa.</p>
              <DhButton v-if="leg.canEditEstimates && !legDraft" label="Editar datos del tramo" @click="editLeg(leg)" />
              <div v-if="legDraft?.legId === leg.id" class="space-y-2">
                <p class="text-xs text-[var(--dh-text-muted)]">Selecciona las fechas estimadas de este tramo.</p>
                <DhInput v-model="legDraft.etd" type="date" label="ETD" :disabled="legSaving || Boolean(leg.sharedTransport?.etd && leg.sharedTransport.scheduleId === leg.consolidationScheduleId)" />
                <DhInput v-model="legDraft.eta" type="date" label="ETA" :disabled="legSaving || Boolean(leg.sharedTransport?.eta && leg.sharedTransport.scheduleId === leg.consolidationScheduleId)" />
                <p v-if="legStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">El expediente cambió. Recarga antes de guardar.</p>
                <div class="flex flex-wrap gap-2">
                  <DhButton variant="secondary" label="Cancelar / recargar" :disabled="legSaving" @click="cancelLegEstimates" />
                  <DhButton label="Guardar estimaciones" :disabled="!legPatch || legSaving" :loading="legSaving" @click="saveLegEstimates" />
                </div>
              </div>
            </div>
            <div v-if="itineraryCurrent?.expectedHubRoute?.length && !transitRouteOverview.length" class="space-y-2 pb-3">
              <p class="text-sm font-semibold">Ruta HUB prevista</p>
              <p class="text-sm">{{ itineraryCurrent.expectedHubRoute.map(destinationCountryName).join(' → ') }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">Pendiente de registrar terminales y servicios verificados; no representa movimientos reales.</p>
            </div>
            <template v-if="directOriginTracking && !itineraryCurrent?.expectedHubRoute?.length">
              <p class="text-sm text-[var(--dh-text-muted)]">Operación directa. Registra el ETA, estado y llegada real en las secciones de seguimiento y confirmación de llegada.</p>
            </template>
            <template v-else-if="itineraryCurrent && ((!itineraryCurrent.transit.length && !transitRouteOverview.length) || itineraryCurrent.canRevisePlan || standardHubDraft)">
              <p v-if="!transitRouteOverview.length" class="text-sm text-[var(--dh-text-muted)]">No hay tramos registrados o visibles para este perfil.</p>
              <div v-if="itineraryCurrent.canPrepare" class="mt-3 space-y-3">
                <DhButton v-if="standardHubRoute && !standardHubDraft" :label="standardHubRoute.reviseExisting ? 'Modificar planificación HUB' : 'Generar itinerario HUB'" :loading="workflowBusy" @click="openStandardHubPlan" />
                <DhButton v-else-if="!itineraryCurrent.canRevisePlan && !standardHubRoute && connectionRoute && !connectionDraft" label="Configurar itinerario por tramos" :loading="workflowBusy" @click="openConnectionPlan" />
                <DhButton v-else-if="!itineraryCurrent.canRevisePlan && !standardHubRoute && directItineraryInput" label="Registrar itinerario directo" :disabled="workflowBusy" @click="prepareDirectItinerary" />
                <DhButton v-else-if="!itineraryCurrent.canRevisePlan && !standardHubRoute && !connectionDraft" label="Preparar etapas de Destino" :disabled="workflowBusy" @click="prepareWorkflow" />
                <div v-if="standardHubDraft" class="space-y-3 border-t border-[var(--dh-border)] pt-3">
                  <p class="text-sm font-semibold">{{ standardHubDraft.countries.join(' → ') }}</p>
                  <template v-for="(country,index) in standardHubDraft.countries" :key="country">
                    <p v-if="standardHubDraft.stops[index] && (index===0 || index===standardHubDraft.countries.length-1 || standardHubDraft.stops[index]?.id===standardHubDraft.fixedEntryId)" class="text-sm">{{ standardHubDraft.stops[index]?.label }}</p>
                    <DhSelect v-else :model-value="standardHubDraft.stops[index]?.id || ''" :label="'Terminal HUB '+country" searchable :options="hubLocationOptions(country)" :disabled="workflowBusy" @update:model-value="chooseStandardHubStop(index,String($event))" />
                    <DhSelect v-if="index>0&&index<standardHubDraft.countries.length-1" :model-value="standardHubDraft.services[index-1] ?? ''" @update:model-value="standardHubDraft.services[index-1]=String($event ?? '')" :label="'Servicio operativo HUB '+country" searchable :options="hubServiceOptions" :disabled="workflowBusy" />
                  </template>
                  <p class="text-xs text-[var(--dh-text-muted)]">Selecciona las terminales verificadas y los servicios reales para cada HUB. El sistema genera los tramos según la modalidad; no registra movimientos reales.</p>
                  <p v-if="!standardHubRoute || standardHubDraft.version !== standardHubRoute.version" role="alert" class="text-sm text-[var(--dh-text-muted)]">El expediente cambió. Se conservaron los datos ingresados; cancela y vuelve a abrir la planificación para trabajar con la versión vigente.</p>
                  <div class="flex flex-wrap gap-2"><DhButton variant="secondary" label="Cancelar" :disabled="workflowBusy" @click="standardHubDraft=null"/><DhButton label="Guardar itinerario HUB" :disabled="!standardHubCanSave||workflowBusy" :loading="workflowBusy" @click="saveStandardHubPlan"/></div>
                </div>
                <div v-if="connectionDraft" data-transit-connection-plan class="space-y-3 border-t border-[var(--dh-border)] pt-3">
                  <p class="text-sm font-semibold">{{ connectionDraft.from.label }} → {{ connectionDraft.entry.label }} → {{ connectionDraft.to.label }}</p>
                  <p v-if="connectionDraft.from.canonicalId || connectionDraft.entry.canonicalId || connectionDraft.to.canonicalId" class="text-xs text-[var(--dh-text-muted)]">Se recuperaron referencias históricas con coincidencia única en el catálogo activo. Confirma que las ubicaciones corresponden al embarque; se conservará la ruta comercial original.</p>
                  <DhSelect v-model="connectionDraft.firstMode" label="Transporte del primer tramo" :options="connectionModes(connectionDraft.from,connectionDraft.entry)" :disabled="workflowBusy" />
                  <DhSelect v-model="connectionDraft.secondMode" label="Transporte de la conexión al destino final" :options="connectionModes(connectionDraft.entry,connectionDraft.to)" :disabled="workflowBusy" />
                  <DhSelect v-model="connectionDraft.entryService" label="Operación en el punto de conexión" :options="connectionEntryOptions" :disabled="workflowBusy" />
                  <p class="text-xs text-[var(--dh-text-muted)]">Selecciona el transporte real y si existe un servicio contratado en la conexión. Registrar el itinerario no confirma ningún arribo.</p>
                  <div class="flex flex-wrap gap-2"><DhButton variant="secondary" label="Cancelar" :disabled="workflowBusy" @click="connectionDraft = null" /><DhButton label="Guardar itinerario por tramos" :disabled="!connectionCanSave || workflowBusy" :loading="workflowBusy" @click="saveConnectionPlan" /></div>
                </div>
              </div>
              <p v-else class="mt-2 text-sm text-[var(--dh-text-muted)]">La planificación requiere una asignación operativa vigente y los permisos de planificación de este expediente.</p>
            </template>
            <p v-else-if="itinerary && !itinerary.enabled" class="text-sm text-[var(--dh-text-muted)]">El servicio de itinerarios está deshabilitado en este entorno.</p>
            <p v-else-if="!itineraryCurrent && !itineraryError" class="text-sm text-[var(--dh-text-muted)]">Itinerario no disponible para este expediente o perfil.</p>
            <p v-if="workflowError && !workflowAction" role="alert" class="text-sm">{{ workflowError }}</p>
            <p v-if="itineraryError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ itineraryError }}</p>
          </DhCard>
      <div v-if="selectedTab === 'DESTINO'" data-operations-destination-bento class="contents">
        
        
        <p v-if="destinationCommonLoading" class="order-[20] 2xl:col-span-2 text-sm text-[var(--dh-text-muted)]">Cargando datos comunes de Destino…</p>
        <p v-if="destinationCommonError" role="alert" class="order-[20] 2xl:col-span-2 text-sm">{{ destinationCommonError }}</p>
        <template v-for="section in destinationCommonRows" :key="commonIdentity(section)">
          <OperationsStageTimeline nested :steps="destinationSteps(section)" :id-prefix="'DESTINO-' + commonIdentity(section)" data-destination-scope :data-destination-country="section.scope.country" :data-hub-owner-stage="section.scope.stageId" :aria-label="destinationCountryName(section.scope.country)" class="min-w-0 order-[20] col-span-full rounded-xl border border-[var(--dh-border)] p-2 sm:p-3">
          <DhCard data-destination-state-card padding="sm" class="min-w-0 order-[0] 2xl:col-span-2 [&>header]:mb-3" :title="'Estado operativo · ' + destinationCountryName(section.scope.country)" :subtitle="section.scope.regionalCrPartial ? 'Regional · cobertura parcial' : section.scope.kind === 'LOCAL_EXPORT' ? 'Gestión local de exportación' : section.scope.kind === 'FINAL' ? 'Destino final' : 'Entrada / transferencia'">
            <template #actions>
              <DhButton v-if="section.canEdit && !commonEditing(section)" :icon="Pencil" variant="secondary" size="sm" label="Modificar datos" :disabled="!!commonDraft || !!destinationDraft || commonSaveBusy || destinationCommon?.caseVersion !== record.version" @click="editDestinationCommon(section)" />

            </template>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Estado operativo</p><DhBadge :variant="section.stageStatus==='IN_PROGRESS'?'primary':section.stageStatus==='COMPLETED'?'success':'neutral'">{{ section.operationalStatusLabel || statusLabel(section.stageStatus) }}</DhBadge></div>
              <div v-if="section.scope.kind !== 'LOCAL_EXPORT' && section.scope.legId"><p class="text-xs text-[var(--dh-text-muted)]">ETD · itinerario compartido</p><p class="text-sm font-semibold">{{ formatLegCalendarDate(destinationEstimateLeg(section.scope.legId)?.estimatedDepartureAtUtc, destinationEstimateLeg(section.scope.legId)?.estimatedDepartureOffsetMinutes) || 'Por confirmar' }}</p></div>
              <div v-if="section.scope.kind !== 'LOCAL_EXPORT'"><p class="text-xs text-[var(--dh-text-muted)]">ETA · itinerario compartido</p><p class="text-sm font-semibold">{{ formatLegCalendarDate(destinationEstimateLeg(section.scope.legId)?.estimatedArrivalAtUtc ?? section.scope.eta, destinationEstimateLeg(section.scope.legId)?.estimatedArrivalOffsetMinutes) || 'Por confirmar' }}</p></div>
              <div v-if="section.scope.kind !== 'LOCAL_EXPORT'"><p class="text-xs text-[var(--dh-text-muted)]">Fecha real de arribo</p><p class="text-sm font-semibold">{{ dateLabel(section.scope.arrival) }}</p></div>
              <div v-if="section.scope.kind !== 'LOCAL_EXPORT'"><p class="text-xs text-[var(--dh-text-muted)]">Terminal registrada</p><p class="break-words text-sm font-semibold">{{ section.scope.terminalLabel || 'Por confirmar' }}</p></div><div v-else><p class="text-xs text-[var(--dh-text-muted)]">Transporte de exportación</p><p class="text-sm font-semibold">{{ section.scope.transport === 'AIR' ? 'Aéreo' : section.scope.transport === 'ROAD' ? 'Terrestre' : 'Marítimo' }}</p></div>
            </div>
            <p v-if="section.scope.regionalCrPartial" class="mt-3 text-sm text-[var(--dh-text-muted)]">Únicamente servicios contratados de recolección y aduanas terrestres de exportación hacia Regional. Importación, entregas, almacenaje e impuestos no pertenecen a esta etapa.</p>
            <p v-if="section.scope.country === 'PA' && section.scope.kind === 'ENTRY_TRANSFER'" class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ itineraryCurrent?.panamaHandoff ? 'Panamá es el responsable operativo desde el arribo hasta la llegada terrestre al destino final.' : 'Panamá es un punto de conexión. Las gestiones de este tramo no acreditan la entrega en el destino final.' }}</p>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <DhBadge variant="neutral">{{ section.canEdit ? 'Editable según permisos' : 'Solo lectura' }}</DhBadge>
            </div>
            <div v-if="section.canEdit && section.stageStatus==='READY'" class="mt-3 flex flex-wrap gap-2">
                <DhButton v-if="section.stageStatus==='READY'" label="Iniciar gestión" :disabled="!!commonDraft || !!destinationDraft || commonSaveBusy || destinationCommon?.caseVersion!==record.version" :loading="commonSaveBusy" @click="startDestinationCommon(section)" />
             </div>
             <p v-if="commonEditing(section) && !commonDraftCurrent" role="alert" class="mt-2 text-sm">El expediente cambió. Conserva los datos que necesitas antes de cancelar y volver a abrir la edición.</p>
            <p v-if="commonEditing(section) && commonOptionsBusy" class="mt-2 text-sm">Consultando catálogos existentes…</p>
            <p v-if="commonSaveError && (commonEditing(section) || !commonDraft)" role="alert" class="mt-2 text-sm">{{ commonSaveError }}</p>
            <p v-if="!section.canEdit" class="mt-2 text-xs text-[var(--dh-text-muted)]">La edición requiere una etapa activa y permisos operativos efectivos.</p>
          </DhCard>
          <component :is="'div'" class="contents">
          <DhCard v-for="phase in commonPhases(section)" :key="commonIdentity(section)+':'+phase"
            :data-destination-country="section.scope.country" :data-destination-phase="phase"
            :style="{ order: destinationCardOrder(section,phase) }"
            :title="(commonPhaseTitle(section,phase) || 'Fase operativa').replace(/^\d+\.\s*/, '')"
            padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3">
            <div v-if="isRegionalDestination(section) && phase===15" class="mb-3 grid gap-2 sm:grid-cols-2">
              <div><p class="text-xs text-[var(--dh-text-muted)]">País de operación</p><p class="text-sm font-semibold">{{ destinationCountryName(section.scope.country) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Transporte del tramo</p><p class="text-sm font-semibold">{{ section.scope.transport }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Alcance autorizado</p><p class="text-sm">{{ section.scope.kind==='FINAL'?'Destino final':section.scope.kind==='LOCAL_EXPORT'?'Exportación local':'Entrada / transferencia' }}</p></div>
            </div>
            <div v-if="isRegionalDestination(section) && phase===16" class="mb-3 grid gap-2 sm:grid-cols-3">
              <div><p class="text-xs text-[var(--dh-text-muted)]">País de salida</p><p class="text-sm">{{ section.scope.regionalFromCountry ? destinationCountryName(section.scope.regionalFromCountry) : 'Pendiente' }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">País de entrada</p><p class="text-sm">{{ destinationCountryName(section.scope.country) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Tiempo en frontera</p><p class="text-sm font-semibold">{{ regionalBorderDuration(section) }}</p></div>
            </div>
            <div v-if="phase===1 && section.scope.kind!=='LOCAL_EXPORT'" class="mb-3 grid gap-2 sm:grid-cols-2">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Arribo real heredado de Tránsito</p><p class="text-sm font-semibold">{{ dateLabel(section.scope.arrival) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Terminal registrada</p><p class="text-sm font-semibold">{{ section.scope.terminalLabel || 'Pendiente' }}</p></div>
              <div><DhBadge :variant="section.checks.some(c=>c.code==='DES-02'&&c.complete)?'success':'warning'">{{ section.checks.some(c=>c.code==='DES-02'&&c.complete)?'Arribo confirmado':'Arribo pendiente' }}</DhBadge></div>
            </div>
            <div v-if="phase===19" class="mb-3 space-y-2">
              <DhBadge :variant="section.checks.some(c=>c.code==='REG-06'&&c.complete)?'success':'warning'">{{ section.checks.some(c=>c.code==='REG-06'&&c.complete)?'Pago confirmado':section.progress.tax?'Evidencia pendiente de validación':'Pendiente de Finanzas' }}</DhBadge>
              <p class="text-sm text-[var(--dh-text-muted)]">La solicitud no acredita el pago. Finanzas confirma la fecha, referencia y comprobante aprobado.</p>
              <div v-if="section.progress.tax" class="grid gap-2 sm:grid-cols-2 text-sm">
                <p>Fecha de pago: {{ section.progress.tax.paidAt }}</p><p>Referencia de pago: {{ section.progress.tax.paymentReference }}</p>
                <p>Comprobante: {{ section.documents.REG_TAX_RECEIPT?.find(d=>d.value===section.progress.tax?.documentId)?.label || 'Consultar documentación' }}</p>
              </div>
            </div>
            <div v-if="phase===3 && section.scope.kind!=='LOCAL_EXPORT'" class="mb-3 grid gap-2 sm:grid-cols-2">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Liberación documental · Documentación</p><DhBadge :variant="section.documentaryRelease.confirmed?'success':'warning'">{{ section.documentaryRelease.confirmed?'Liberada':'Pendiente' }}</DhBadge></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha de liberación documental</p><p class="text-sm font-semibold">{{ section.documentaryRelease.confirmed ? dateLabel(section.documentaryRelease.date) : 'Pendiente' }}</p></div>
              <div class="sm:col-span-2"><p class="text-xs text-[var(--dh-text-muted)]">Evidencia documental existente</p><p v-for="evidence in section.documentaryRelease.evidence" :key="evidence.id" class="break-words text-sm">{{ evidence.label }}</p><p v-if="!section.documentaryRelease.evidence.length" class="text-sm">Pendiente</p></div>
            </div>
            <div v-if="phase===6 && section.scope.expectedPackages != null" class="mb-3 grid gap-2 sm:grid-cols-2"><div><p class="text-xs text-[var(--dh-text-muted)]">Bultos registrados en el expediente</p><p class="text-sm font-semibold">{{ section.scope.expectedPackages }}</p></div><div><p class="text-xs text-[var(--dh-text-muted)]">Diferencia de recepción</p><p class="text-sm font-semibold">{{ commonReceiptDifference(section) ?? 'Pendiente' }}</p></div></div>
            <template v-if="phase===2">
              <p class="mb-2 text-sm">Días libres negociados en QUO: <strong>{{ section.scope.quotedDays ?? 'Por confirmar' }}</strong></p>
              <p v-if="!section.scope.equipmentNumbers.length" class="text-sm text-[var(--dh-text-muted)]">No hay unidades identificadas en Origen. Registra los equipos existentes antes de validar su devolución.</p>
              <DhSelect v-if="commonEditing(section) && section.scope.explicitEquipmentAssociation" label="Asociar unidad existente a este tramo" :model-value="''" :options="[{value:'',label:'Seleccionar equipo'},...section.scope.equipmentNumbers.filter(n=>!commonUnits(section).some(u=>u.number===n)).map(n=>({value:n,label:n}))]" @update:model-value="addCommonUnit(section,String($event || ''))" />
              <div v-for="unit in commonUnits(section)" :key="unit.number" class="mt-3 rounded-xl border border-[var(--dh-border)] p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="font-bold">{{ unit.number }}</p>
                  <DhBadge :variant="['EXPIRED','RETURNED_LATE','DUE_TODAY','DUE_SOON'].includes(commonDayStatus(section,unit).alert)?'warning':'neutral'">{{ commonAlertLabel(commonDayStatus(section,unit).alert) }}</DhBadge>
                  <DhButton v-if="commonEditing(section)&&section.scope.explicitEquipmentAssociation" size="sm" variant="ghost" label="Quitar asociación" @click="removeCommonUnit(unit.number)" />
                </div>
                <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <template v-if="commonEditing(section)">
                    <DhInput :model-value="unit.start" type="date" @update:model-value="unit.start=$event || null" label="Inicio de días libres" />
                    <DhSelect :model-value="unit.counting || ''" label="Condición de conteo" :options="commonCountingOptions" @update:model-value="unit.counting=($event || null) as DestinationCommonUnit['counting']" />
                    <DhInput :model-value="unit.authorizedDays" type="number" :min="0" :max="365" label="Días autorizados (opcional)" @update:model-value="unit.authorizedDays=$event===''?null:Number($event)" />
                    <DhSelect :model-value="unit.conditionDocumentId || ''" label="Condición autorizada · evidencia" :options="[{value:'',label:'Por confirmar'},...(section.documents.FREE_DAYS_CONDITION||[])]" @update:model-value="unit.conditionDocumentId=String($event || '')||null" />
                    <DhInput :model-value="unit.plannedReturn" type="date" @update:model-value="unit.plannedReturn=$event || null" label="Fecha programada de devolución" />
                    <DhInput :model-value="unit.actualReturn" type="date" @update:model-value="unit.actualReturn=$event || null" label="Fecha real de devolución" />
                    <DhSelect :model-value="unit.returnLocationId || ''" label="Lugar de devolución" searchable :disabled="commonCatalogUnavailable('location')" :options="[{value:'',label:'Por confirmar'},...(commonOptions?.options.location||[])]" @update:model-value="unit.returnLocationId=String($event || '')||null" />
                    <DhSelect :model-value="unit.proofId || ''" label="Comprobante de devolución" :options="[{value:'',label:'Por confirmar'},...(section.documents.RETURN_PROOF||[])]" @update:model-value="unit.proofId=String($event || '')||null" />
                  </template>
                  <template v-else>
                    <div><p class="text-xs text-[var(--dh-text-muted)]">Inicio de días libres</p><p class="text-sm">{{ unit.start || 'Pendiente' }}</p></div>
                    <div><p class="text-xs text-[var(--dh-text-muted)]">Condición de conteo</p><p class="text-sm">{{ commonCountingOptions.find(o=>o.value===unit.counting)?.label || 'Pendiente' }}</p></div>
                    <div><p class="text-xs text-[var(--dh-text-muted)]">Devolución programada / real</p><p class="text-sm">{{ unit.plannedReturn || 'Pendiente' }} / {{ unit.actualReturn || 'Pendiente' }}</p></div>
                    <div><p class="text-xs text-[var(--dh-text-muted)]">Lugar de devolución</p><p class="break-words text-sm">{{ section.progress.labels?.['unit:'+unit.number+':location'] || unit.returnLocationId || 'Pendiente' }}</p></div>
                    <div><p class="text-xs text-[var(--dh-text-muted)]">Comprobante de devolución</p><p class="break-words text-sm">{{ section.documents.RETURN_PROOF?.find(o=>o.value===unit.proofId)?.label || 'Pendiente' }}</p></div>
                  </template>
                  <div><p class="text-xs text-[var(--dh-text-muted)]">Días libres aplicables</p><p class="text-sm font-bold">{{ commonDayStatus(section,unit).days ?? 'Pendiente' }}</p></div>
                  <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha de vencimiento</p><p class="text-sm font-bold">{{ commonDayStatus(section,unit).expiry || 'Pendiente' }}</p></div>
                  <div><p class="text-xs text-[var(--dh-text-muted)]">Días libres restantes</p><p class="text-sm font-bold">{{ commonDayStatus(section,unit).remaining ?? 'Pendiente' }}</p></div>
                </div>
              </div>
            </template>
            <p v-if="section.scope.country==='PA' && phase===14" class="mb-3 text-sm text-[var(--dh-text-muted)]">La liquidación operativa no sustituye la aprobación financiera. Los costos se referencian desde Pricing / Finanzas, sin modificar la QUO.</p>
            <p v-if="section.scope.country==='PA' && [9,10,11,12].includes(phase) && section.scope.panamaRequired?.includes(({9:'ZLC',10:'TI',11:'DMC',12:'TRANSFER'} as Record<number,string>)[phase] || '')" class="mb-3 text-xs text-[var(--dh-text-muted)]">Aplicabilidad derivada de la ruta o servicio contratado.</p>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <template v-for="field in commonFields(section,phase)" :key="field.code">
                <template v-if="commonEditing(section) && !(phase===19 && section.progress.tax)">
                  <div v-if="field.kind.endsWith('-list')" class="min-w-0 space-y-1">
                    <DhMultiSelect :label="field.label" :model-value="(commonDraft?.fields[field.code] || '').split(',').filter(Boolean)" :options="commonFieldOptions(section,field)" :disabled="commonSaveBusy || field.kind==='cost-list' && !auth.hasScope('operations.cost.read')" @update:model-value="setCommonField(field.code,$event.join(','))" />
                    <p v-if="!commonFieldOptions(section,field).length" class="text-xs text-[var(--dh-text-muted)]">{{ field.kind==='document-list' ? 'No hay documentos registrados para este requisito.' : field.kind==='cost-list' ? 'No hay costos autorizados para seleccionar.' : 'No hay opciones registradas para este servicio.' }}</p>
                  </div>
                  <DhInput v-else-if="field.kind==='decimal'" type="text" placeholder="0.00" :label="field.label" :model-value="commonDraft?.fields[field.code] || ''" :disabled="commonSaveBusy" @update:model-value="setCommonField(field.code,$event)" />
                  <div v-else-if="field.kind==='instant'" class="min-w-0 space-y-2">
                    <DhInput  :model-value="originInstantLocal(commonDraft?.fields[field.code] || '')" type="datetime-local" :label="field.label" :disabled="commonSaveBusy" @update:model-value="setCommonField(field.code, originInstantWithLocal(commonDraft?.fields[field.code] || '', $event))" />
                    <DhSelect :model-value="originInstantOffset(commonDraft?.fields[field.code] || '')" :options="originInstantOffsetOptions(commonDraft?.fields[field.code] || '')" label="Zona horaria (UTC)" :disabled="commonSaveBusy || !originInstantLocal(commonDraft?.fields[field.code] || '')" @update:model-value="setCommonField(field.code, originInstantWithOffset(commonDraft?.fields[field.code] || '', String($event ?? '')))" />
                  </div>
                  <DhInput v-else-if="field.kind==='date' || field.kind==='integer' || field.kind==='text' && !['DELIVERY_NOTES','INCIDENT_DETAILS','RECEIPT_DIFFERENCES','LOCAL_COORDINATION_NOTE','CUSTOMS_INCIDENT_REFERENCE','EXPORT_COORDINATION_NOTE','EXPORT_HANDOFF_REFERENCE'].includes(field.code)" :type="field.kind==='date'?'date':field.kind==='integer'?'number':'text'" :min="field.kind==='integer'?0:undefined" :label="field.label" :model-value="commonDraft?.fields[field.code] || ''" :disabled="commonSaveBusy" @update:model-value="setCommonField(field.code,$event)" />
                  <DhTextarea v-else-if="field.kind==='text'" :label="field.label" :rows="2" :model-value="commonDraft?.fields[field.code] || ''" :disabled="commonSaveBusy" @update:model-value="setCommonField(field.code,$event)" />
                  <div v-else-if="field.kind==='document'" class="min-w-0 space-y-1">
                    <DhSelect :label="field.label" :model-value="commonDraft?.fields[field.code] || ''" :options="commonFieldOptions(section,field)" searchable :disabled="commonSaveBusy" @update:model-value="setCommonField(field.code,String($event || ''))" />
                    <p v-if="!(section.documents[field.code] || []).length" class="text-xs text-[var(--dh-text-muted)]">No hay documentos elegibles. Guarda el avance y registra el archivo en Documentación con el área responsable.</p>
                  </div>
                  <DhSelect v-else :label="field.label" :model-value="commonDraft?.fields[field.code] || ''" :options="commonFieldOptions(section,field)" searchable :disabled="commonSaveBusy || commonCatalogUnavailable(field.kind)" @update:model-value="setCommonField(field.code,String($event || ''))" />
                </template>
                <div v-else class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words whitespace-pre-wrap text-sm font-semibold">{{ commonFieldValue(section,field) }}</p></div>
              </template>
            </div>
            <p v-if="phase===5" class="mt-3 text-xs text-[var(--dh-text-muted)]">Última actualización: {{ section.progress.savedAt && !section.progress.savedAt.startsWith('0001') ? dateLabel(section.progress.savedAt) : 'Pendiente' }}</p>
          </DhCard>
          <DhCard v-if="commonEditing(section)" data-destination-edit-footer padding="sm" class="sticky bottom-0 z-20 min-w-0 order-[1000] 2xl:col-span-2">
             <p v-if="!commonDraftCurrent" role="alert" class="text-sm">El expediente cambió. Descarta el borrador y vuelve a abrir los datos vigentes.</p>
             <p v-if="commonOptionsBusy" class="text-sm">Consultando catálogos existentes…</p>
             <p v-if="commonOptions?.unavailable.length" class="text-sm">Catálogos no disponibles: {{ commonOptions.unavailable.join(', ') }}.</p>
             <p v-if="commonSaveError" role="alert" class="text-sm">{{ commonSaveError }}</p>
             <div v-if="commonConflictFields.length" class="space-y-2 text-sm" role="status">
               <p>Cambios concurrentes en {{ commonConflictFields.join(', ') }}.</p>
               <DhButton size="sm" variant="secondary" label="Conservar mis valores en estos campos" :disabled="commonSaveBusy"
                 @click="rebaseDestinationCommon(true) && (commonSaveError = '')" />
             </div>
             <div class="flex flex-wrap items-center justify-between gap-2">
               <p class="text-xs text-[var(--dh-text-muted)]" aria-live="polite">{{ commonSaveBusy ? 'Guardando…' : 'Cambios en edición · el checklist se recalcula al guardar' }}</p>
               <div class="flex flex-wrap gap-2">
                 <DhButton variant="secondary" label="Cancelar" :disabled="commonSaveBusy" @click="cancelDestinationCommon" />
                 <DhButton :icon="Save" label="Guardar cambios" :disabled="!commonDraftPatch?.dirty || commonSaveBusy" :loading="commonSaveBusy" @click="saveDestinationCommon(false)" />
               </div>
             </div>
           </DhCard>
          </component>
          </OperationsStageTimeline>
        </template>
        <template v-for="section in authorizedDestinations" :key="section.legId">
          <section data-destination-profile :data-destination-country="section.countryCode" :aria-label="'Requisitos particulares · ' + destinationCountryName(section.countryCode)" class="order-[30] col-span-full grid min-w-0 items-start gap-3 2xl:grid-cols-2">
          <DhCard padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3" :title="'Requisitos particulares · ' + destinationCountryName(section.countryCode) + ' · ' + (section.kind === 'FINAL' ? 'Destino final' : 'Entrada / transferencia')" subtitle="Perfil vigente del tramo autorizado. Los datos comunes se gestionan en los bloques anteriores.">
            <div v-if="!destinationCommonForLeg(section.legId)" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Estado de la etapa</p><DhBadge variant="neutral">{{ statusLabel(section.stageStatus) }}</DhBadge></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Ubicación registrada</p><p class="break-words text-sm font-semibold">{{ section.locationLabel || 'Por confirmar' }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">ETD · itinerario compartido</p><p class="text-sm font-semibold">{{ formatLegCalendarDate(section.estimatedDepartureAtUtc, section.estimatedDepartureOffsetMinutes) || 'Por confirmar' }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">ETA · itinerario compartido</p><p class="text-sm font-semibold">{{ formatLegCalendarDate(section.estimatedArrivalAtUtc, section.estimatedArrivalOffsetMinutes) || 'Por confirmar' }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha real de arribo</p><p class="text-sm font-semibold">{{ dateLabel(section.actualArrivalAtUtc ?? null) }}</p></div>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <div v-if="section.transportCode === 'AIR' && (section.flight || section.airConnectionAirportName)" class="grid gap-2 sm:grid-cols-2 text-sm">
                <p v-if="section.flight">Número de vuelo · {{ section.flight }}</p>
                <p v-if="section.airConnectionAirportName">Aeropuerto de conexión · {{ section.airConnectionAirportName }}</p>
              </div>
              <OperationsLegAirline v-if="section.transportCode === 'AIR'" :key="record.id + ':' + section.legId"
                :case-id="record.id" :case-version="itineraryCurrent?.caseVersion ?? record.version"
                :leg-id="section.legId" :leg-version="section.legVersion" :stage-id="section.stageId"
                :airline="section.airline" :can-edit="section.canEditAirline"
                :disabled="record.version !== itineraryCurrent?.caseVersion || !!destinationDraft || !!commonDraft"
                @saved="load(true)" />
              <DhBadge v-if="section.configurationState === 'APPROVED_METADATA'" variant="neutral">Requisitos del perfil operativo · revisión {{ section.profileVersion }}</DhBadge>
              <DhBadge v-if="section.destinationCompleted" variant="success">Operación registrada</DhBadge>
              <DhButton v-else-if="canResolveDestinationProfiles && section.canComplete && destinationDraft?.legId !== section.legId" label="Modificar datos" :disabled="destinationDraftBusy || !!destinationDraft || !!commonDraft" @click="editDestinationDraft(section)" />
            </div>
            <p v-if="section.configurationState !== 'APPROVED_METADATA'" class="mt-2 text-sm text-[var(--dh-text-muted)]">{{ section.configurationState === 'CONFIGURATION_CONFLICT' ? 'Conflicto de configuración.' : section.configurationState === 'CONFIG_UNAVAILABLE' ? 'Configuración no disponible.' : 'Configuración operativa pendiente de aprobación.' }}</p>
          </DhCard>
          <DhCard v-for="phase in destinationFieldGroups(section.destinationCompleted ? Object.keys(section.completedFields || {}) : section.fields)" :key="section.legId + ':' + phase.key" padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3" :title="phase.title">
            <div v-if="phase.fields.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <template v-for="field in phase.fields" :key="field.code">
                <div v-if="destinationProfileShared(section.legId,field.code)" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }} · Destino común</p><p class="break-words text-sm">{{ destinationCommonForLeg(section.legId)?.progress.labels?.[field.code] || destinationCommonForLeg(section.legId)?.progress.fields[field.code] || 'Pendiente' }}</p></div>
                <DhInput v-else-if="destinationDraft && destinationDraft.legId === section.legId && destinationFieldType(field.code) === 'date'" :type="destinationFieldType(field.code)" :model-value="destinationDraft.fields[field.code] ?? ''" :label="field.label" :disabled="destinationDraftBusy || !destinationDraftCurrent" @update:model-value="destinationDraft && (destinationDraft.fields[field.code] = $event)" />
                <DhTextarea v-else-if="destinationDraft && destinationDraft.legId === section.legId" :model-value="destinationDraft.fields[field.code] ?? ''" :label="field.label" :rows="2" :disabled="destinationDraftBusy || !destinationDraftCurrent" @update:model-value="destinationDraft && (destinationDraft.fields[field.code] = $event ?? '')" />
                <div v-else class="min-w-0">
                  <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p>
                  <p class="break-words whitespace-pre-wrap text-sm font-semibold">{{ (section.destinationCompleted ? section.completedFields?.[field.code] : section.draftFields?.[field.code]) || 'Pendiente' }}</p>
                </div>
              </template>
            </div>
            <p v-else class="text-sm text-[var(--dh-text-muted)]">Sin requisitos configurados en el perfil de este tramo.</p>
          </DhCard>
          <DhCard v-if="canResolveDestinationProfiles && (destinationDraft?.legId === section.legId || (!destinationCommonForLeg(section.legId) && section.canComplete && !section.destinationCompleted))" title="Edición del perfil operativo" padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3">
            <template v-if="destinationDraft?.legId === section.legId">
              <p v-if="!destinationDraftCurrent" role="alert" class="text-sm">El expediente o el perfil cambió. Cancela y vuelve a abrir el avance para revisar la versión vigente.</p>
              <p v-if="destinationDraftError" role="alert" class="text-sm">{{ destinationDraftError }}</p>
              <div class="flex flex-wrap gap-2">
                <DhButton label="Guardar cambios" :icon="Save" :disabled="!destinationDraftCurrent || !Object.keys(destinationProfilePatch).length || destinationDraftBusy" :loading="destinationDraftBusy" @click="saveDestinationDraft" />
                <DhButton label="Cancelar" variant="secondary" :disabled="destinationDraftBusy" @click="destinationDraft = null; destinationDraftError = ''" />
              </div>
            </template>
            <template v-else>
              <DhButton :label="isPanamaEntry(section) ? 'Validar gestión local y habilitar salida terrestre' : 'Completar operación de destino'" :disabled="workflowBusy || !!destinationDraft || !!commonDraft || !destinationCanAdvance(section)" @click="openDestination(section)" />
              <p class="mt-2 text-xs text-[var(--dh-text-muted)]">La transferencia requiere el checklist completo y la evidencia vigente. Guardar avance no completa la etapa.</p>
            </template>
          </DhCard>
          </section>
        </template>
        <DhCard v-for="stage in destinationStageSections.filter(stage=>!destinationCommonRows.some(row=>row.scope.stageId===stage.stageId))" :key="stage.stageId" padding="sm" class="min-w-0 order-[20] 2xl:col-span-2 [&>header]:mb-3" :title="destinationCountryName(stage.countryCode)" subtitle="Etapa de destino autorizada.">
          <DhBadge variant="neutral">{{ statusLabel(stage.stageStatus) }}</DhBadge>
          <p class="mt-2 text-sm text-[var(--dh-text-muted)]">El detalle del itinerario y la configuración de requisitos aún no están disponibles para esta etapa.</p>
        </DhCard>
        <div v-if="canReadDestinationWorkspace" class="contents">
          <DhCard v-for="leg in hubLegs" :key="'hub-road:' + leg.id" data-panama-road-card :data-hub-owner-stage="leg.ownerStageId" :data-hub-leg-id="leg.id" :title="summaryDepartmentLabel(leg.ownerDepartment || '') + ' · ' + itineraryTitle(leg.transportCode)" padding="sm" class="min-w-0 order-[40] 2xl:col-span-2 [&>header]:mb-3" subtitle="La ejecución y el seguimiento corresponden al equipo propietario del tramo.">
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold">{{ leg.fromLabel }} → {{ leg.toLabel }}</p>
                <DhBadge :variant="leg.actualArrivalAtUtc ? 'success' : 'neutral'">{{ leg.actualArrivalAtUtc ? 'Llegada confirmada' : leg.actualDepartureAtUtc ? 'En tránsito' : 'Pendiente de salida' }}</DhBadge>
              </div>
              <div v-if="leg.consolidationReference || leg.canLinkConsolidation" class="space-y-2">
                <p class="text-sm">Consolidado del tramo: {{ leg.consolidationReference || 'Sin asociar' }}</p>
                <DhButton v-if="leg.canLinkConsolidation && !legConsolidationDraft" label="Asociar consolidado" :disabled="legConsolidationBusy" @click="openLegConsolidation(leg)" />
              </div>
              <div class="grid gap-2 sm:grid-cols-2 text-sm">
                <template v-if="leg.transportCode === 'AIR'">
                  <p v-if="leg.flight">Número de vuelo · {{ leg.flight }}</p>
                  <p v-if="leg.airConnectionAirportName">Aeropuerto de conexión · {{ leg.airConnectionAirportName }}</p>
                </template>
                <template v-else-if="leg.transportCode === 'MARITIME' && leg.sharedTransport?.modality === 'LCL'">
                  <p v-if="leg.sharedTransport.vessel">Buque · {{ leg.sharedTransport.vessel }}</p>
                  <p v-if="leg.sharedTransport.voyage">Viaje · {{ leg.sharedTransport.voyage }}</p>
                </template>
                <p>ETD: {{ formatLegCalendarDate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes) || 'Por confirmar' }}</p>
                <p>ETA: {{ formatLegCalendarDate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes) || 'Por confirmar' }}</p>
                <p>Salida real: {{ leg.actualDepartureAtUtc ? dateLabel(leg.actualDepartureAtUtc) : 'Por confirmar' }}</p>
                <p>Llegada real: {{ leg.actualArrivalAtUtc ? dateLabel(leg.actualArrivalAtUtc) : 'Por confirmar' }}</p>
              </div>
              <div class="flex flex-wrap gap-2">
                <DhButton v-if="leg.canConfirmActuals" :label="leg.actualDepartureAtUtc ? 'Confirmar llegada y transferir a destino' : 'Confirmar salida real'" :disabled="workflowBusy || !workflowActualScope || !!commonDraft || !!destinationDraft || transitFormOpen" @click="openActual(leg)" />
                <DhButton v-if="leg.canEditEstimates && !legDraft" label="Editar datos del tramo" variant="secondary" @click="editLeg(leg)" />
              </div>
              <p v-if="leg.actualConfirmationBlockCode === 'OPERATIONS_PREVIOUS_DESTINATION_REQUIRED'" class="text-sm text-[var(--dh-text-muted)]">Valida la gestión local del HUB para habilitar la salida del tramo. El equipo conserva el expediente hasta la llegada al siguiente punto.</p>
              <p v-else-if="leg.actualConfirmationBlockCode" class="text-sm text-[var(--dh-text-muted)]">{{ workflowErrorLabels[leg.actualConfirmationBlockCode] || 'El tramo todavía no permite confirmar fechas reales.' }}</p>
              <div v-if="leg.canEditEstimates && legDraft?.legId === leg.id" class="space-y-2">
                <DhInput v-model="legDraft.etd" type="date" label="ETD" :disabled="legSaving" />
                <DhInput v-model="legDraft.eta" type="date" label="ETA" :disabled="legSaving" />
                <p v-if="legStale" role="alert" class="text-sm">El expediente cambió. Recarga antes de guardar.</p>
                <div class="flex flex-wrap gap-2">
                  <DhButton variant="secondary" label="Cancelar / recargar" :disabled="legSaving" @click="cancelLegEstimates" />
                  <DhButton label="Guardar estimaciones" :disabled="!legPatch || legSaving" :loading="legSaving" @click="saveLegEstimates" />
                </div>
              </div>
              <p v-if="itineraryError || workflowError" role="alert" class="text-sm">{{ itineraryError || workflowError }}</p>
            </div>
          </DhCard>
          <DhCard v-if="panamaRoadLegs.length && (transitTrackingCurrent || panamaTrackingError)" data-panama-tracking-card title="Panamá · Seguimiento e incidencias terrestres" padding="sm" class="min-w-0 order-[40] 2xl:col-span-2 [&>header]:mb-3">
            <div v-if="transitTrackingCurrent" class="space-y-3">
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><p class="text-xs text-[var(--dh-text-muted)]">Estado operativo</p><p class="font-semibold">{{ transitTrackingCurrent.arrivalAt ? 'Llegada confirmada' : transitLatest ? transitStateLabel(transitLatest.status) : transitTrackingCurrent.departureAt ? 'En tránsito' : 'Pendiente de salida' }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Última ubicación</p><p class="font-semibold">{{ transitLatestLocation || 'Por confirmar' }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Próxima actualización</p><p class="font-semibold">{{ dateLabel(transitLatest?.nextUpdateAt) }}</p></div>
              </div>
              <DhButton v-if="transitTrackingCurrent.canEdit && !transitFormOpen" label="Registrar seguimiento o incidencia" :disabled="transitBusy || !!commonDraft || !!destinationDraft" @click="openTransitForm" />
              <div v-if="transitTrackingCurrent.canEdit && transitForm" class="space-y-3 border-t border-[var(--dh-border)] pt-3">
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <DhSelect v-model="transitForm.status" label="Estado operativo" :options="transitStatusOptions" :disabled="transitBusy || transitFormStale" />
                  <DhSelect v-model="transitForm.kind" label="Tipo de seguimiento" :options="transitEventOptions" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.location" label="Última ubicación / punto de control" :maxlength="250" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.occurred" type="datetime-local" label="Fecha y hora del seguimiento (local)" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.next" type="datetime-local" label="Próxima actualización (local)" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.reference" label="Referencia, frontera o documento" :maxlength="250" :disabled="transitBusy || transitFormStale" />
                </div>
                <DhTextarea v-model="transitForm.detail" label="Observaciones, resultado y evidencia" :rows="3" :disabled="transitBusy || transitFormStale" />
                <p v-if="transitFormStale" role="alert" class="text-sm">Cambió el seguimiento vigente. El borrador sigue disponible para revisar tus datos.</p>
                <p v-if="transitFormError" role="alert" class="text-sm">{{ transitFormError }}</p>
                <div class="sticky bottom-0 z-20 flex flex-wrap justify-end gap-2">
                  <DhButton variant="secondary" label="Cancelar" :disabled="transitBusy" @click="closeTransitForm" />
                  <DhButton label="Guardar cambios" :loading="transitBusy" :disabled="transitFormStale || !transitPayload" @click="submitTransitForm" />
                </div>
              </div>
              <div v-for="observation in transitHistory" :key="observation.requestId" class="rounded-xl bg-[var(--dh-input)] p-3">
                <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-sm font-semibold">{{ transitEventLabel(observation.kind) }} · {{ observation.location }}</p><DhBadge variant="neutral">{{ transitStateLabel(observation.status) }}</DhBadge></div>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ dateLabel(observation.occurredAt) }}</p>
                <p class="whitespace-pre-wrap break-words text-sm">{{ observation.detail }}</p>
                <p v-if="observation.reference" class="text-xs text-[var(--dh-text-muted)]">Referencia: {{ observation.reference }}</p>
              </div>
            </div>
            <p v-if="panamaTrackingError" role="alert" class="text-sm">{{ panamaTrackingError }}</p>
          </DhCard>
          <DhCard v-if="destinationMilestones.length" title="Hitos y seguimiento" padding="sm" class="min-w-0 order-[50] 2xl:col-span-2 [&>header]:mb-3">
            <div v-for="milestone in destinationMilestones" :key="milestone.id" class="mb-2 rounded-xl bg-[var(--dh-input)] p-3">
              <p class="text-sm font-bold">{{ milestone.title }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">{{ statusLabel(milestone.status) }} · {{ dateLabel(milestone.actualAtUtc || milestone.plannedAtUtc) }}</p>
            </div>
            <p v-if="!destinationMilestones.length" class="text-sm text-[var(--dh-text-muted)]">No hay hitos registrados en las etapas autorizadas.</p>
          </DhCard>
       </div>
        <p v-if="destinationNavigationError || itineraryError" role="alert" class="order-[90] 2xl:col-span-2 text-sm text-[var(--dh-text-muted)]">No se pudo consultar toda la información de destino.</p>
      </div>
      <div v-else :class="selectedTab === 'DOCUMENTACION' ? 'grid min-w-0 items-start gap-3' : selectedTab === 'TRANSITO' || originBento || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'contents' : selectedTab === 'COORDINACION_ORIGEN' ? 'grid items-start gap-4 2xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]' : 'grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]'">
        <div :class="selectedTab === 'DOCUMENTACION' ? 'grid min-w-0 items-stretch gap-3 2xl:grid-cols-2' : originBento || selectedTab === 'TRANSITO' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'contents' : 'space-y-4'">

          <DhCard v-if="selectedTab === 'COORDINACION_ORIGEN' && roadOriginProposal && roadOriginProposal.caseId === caseId" title="Propuesta OCR de Documentación" padding="sm" :class="originBento ? 'min-w-0 order-[-1] 2xl:col-span-2' : undefined">
            <p class="text-xs text-[var(--dh-text-muted)]">{{ roadOriginProposal.fileName }} · línea {{ roadOriginProposal.field.line }}</p>
            <p class="text-sm font-semibold">{{ roadOcrLabels[roadOriginProposal.field.key] }}: {{ roadOriginProposal.field.value }}</p>
            <p class="text-xs break-words">{{ roadOriginProposal.field.evidence }}</p>
            <p class="text-xs text-[var(--dh-text-muted)]">Confirma contra el archivo original. El valor se guardará mediante la edición habitual de Origen; no se cambia un campo previamente registrado.</p>
            <div class="flex flex-wrap gap-2">
              <DhButton size="sm" label="Confirmar valor en Origen" :disabled="!canApplyOriginProposal" @click="applyOriginProposal" />
              <DhButton size="sm" variant="secondary" label="Descartar propuesta" @click="roadOriginProposal = null" />
            </div>
          </DhCard>
          <DhCard v-if="selectedTab === 'COORDINACION_ORIGEN' && currentStage && roadDocumentApplicable" title="Carta de Porte · Documentación" padding="sm" :class="originBento ? 'min-w-0 order-[81] 2xl:col-span-2' : undefined">
            <p class="text-sm font-semibold">{{ sharedRoadReference?.cpNumber || 'Pendiente de preparación' }}</p>
            <p class="text-xs text-[var(--dh-text-muted)]">La numeración se prepara en Documentación; aquí se consulta sin duplicarla. La emisión oficial continúa deshabilitada.</p>
            <DhButton variant="secondary" size="sm" label="Ir a Documentación" :disabled="level('DOCUMENTACION') === 'LOCKED' || level('DOCUMENTACION') === 'NOT_APPLICABLE'" @click="selectCaseTab('DOCUMENTACION')" />
          </DhCard>
          <DhCard v-if="selectedTab === 'COORDINACION_ORIGEN' && currentStage && originTransportSnapshot" title="Transporte del calendario compartido" padding="compact" class="min-w-0 order-[83] 2xl:col-span-2">
              <p class="mb-2 text-xs text-[var(--dh-text-muted)]">{{ originTransportInherited ? 'Modificar en Itinerarios. Los cambios se sincronizan con los trámites vinculados.' : 'Referencia histórica del itinerario anterior.' }}</p>
              <dl class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETD</dt><dd>{{ originTransportSnapshot.etd || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">ETA</dt><dd>{{ originTransportSnapshot.eta || 'Pendiente' }}</dd></div>
                <div><dt class="text-xs text-[var(--dh-text-muted)]">Booking</dt><dd>{{ originTransportSnapshot.booking || 'Pendiente' }}</dd></div>
                <template v-if="originTransportSnapshot.modality === 'LCL'"><div><dt class="text-xs text-[var(--dh-text-muted)]">Buque</dt><dd>{{ originTransportSnapshot.vessel || 'Pendiente' }}</dd></div><div><dt class="text-xs text-[var(--dh-text-muted)]">Viaje</dt><dd>{{ originTransportSnapshot.voyage || 'Pendiente' }}</dd></div></template>
                <div class="sm:col-span-2"><dt class="text-xs text-[var(--dh-text-muted)]">{{ originTransportSnapshot.modality === 'LCL' ? 'Contenedor / marchamo' : 'Furgón / marchamo' }}</dt>
                  <dd v-if="!originTransportSnapshot.equipmentResolved">Pendiente de asignación</dd>
                  <template v-else><dd v-for="equipment in originTransportSnapshot.equipment" :key="equipment.id">{{ equipment.number }} · {{ equipment.seal || 'Sin marchamo' }}</dd></template>
                  <dd v-if="originTransportSnapshot.equipmentResolved && !originTransportSnapshot.equipment.length">Sin equipo registrado</dd>
                </div>
              </dl>
            </DhCard>


          <component :is="originBento ? 'div' : DhCard" v-if="selectedTab === 'COORDINACION_ORIGEN' && currentStage" v-bind="originBento ? { class: 'contents', 'data-origin-maritime-bento-fields': '' } : { title: 'Coordinación del embarque', subtitle: 'Planificación, referencias, mercancía y participantes.' }">
            <div v-if="originEditing && !generalEditing" :class="originBento ? 'contents' : 'grid min-w-0 gap-3'">
              <component :is="originBento ? DhCard : 'div'" v-bind="originBento ? { surface: 'default', title: originItineraryTitle, padding: 'sm', class: 'min-w-0 order-[60] 2xl:col-span-2 [&>header]:mb-3' } : {}">
              <div class="grid gap-3 sm:grid-cols-2" :class="!originBento ? 'lg:grid-cols-3' : ''">
                <DhInput v-model="originPlanning.etd" type="date" label="Salida estimada (ETD)" :disabled="Boolean(originSelectedItinerary?.etd) || Boolean(originTransportInherited && originTransportSnapshot?.etd)" />
                <DhInput v-model="originPlanning.eta" type="date" label="Llegada estimada (ETA)" :disabled="Boolean(originTransportInherited && originTransportSnapshot?.eta)" />
                <div><p class="text-xs text-[var(--dh-text-muted)]">Días de tránsito estimados</p><p class="text-sm font-semibold">{{ draftTransitLabel }}</p></div>
                <template v-if="originMaritimeBento">
                  <DhInput :model-value="originDetailsDraft.values.departureVessel ?? ''" @update:model-value="originDetailsDraft.values.departureVessel = $event" label="Buque" :disabled="originTransportInherited" />
                  <DhInput :model-value="originDetailsDraft.values.departureVoyage ?? ''" @update:model-value="originDetailsDraft.values.departureVoyage = $event" label="Viaje" :disabled="originTransportInherited" />
                </template>
                <div v-for="field in originAirItineraryFields" :key="field.key">
                  <DhSelect v-if="field.type === 'catalog'" :label="field.label" :model-value="originDetailsDraft.values[field.key] ?? ''"
                    :options="originSelectOptions(field)" searchable :disabled="originCatalogFieldBusy(field)"
                    @update:model-value="originDetailsDraft.values[field.key] = String($event ?? '')" />
                  <DhInput v-else :label="field.label" :model-value="originDetailsDraft.values[field.key] ?? ''"
                    @update:model-value="originDetailsDraft.values[field.key] = $event" />
                  <DhButton v-if="field.key === 'airConnectionAirport' && originDetailsDraft.values[field.key]"
                    size="sm" variant="ghost" label="Quitar aeropuerto" @click="originDetailsDraft.values[field.key] = ''" />
                  <p v-if="originCatalogFieldError(field)" role="status" class="text-xs">{{ originCatalogFieldError(field) }}</p>
                </div>
                <DhInput v-if="originHasShippingReferences && !originFclBento && !originFtlBento" v-model="originPlanning.clientPoReference" label="PO / referencia del cliente (opcional)" :maxlength="250" />
                <div v-if="originHasShippingReferences && !originFclBento && !originFtlBento" class="space-y-2">
                        <DhSelect label="Factura a corregir (opcional)" :model-value="invoiceEditFrom" :options="[{ value: '', label: 'Nueva factura' }, ...invoiceReferences.map(value => ({ value, label: value }))]" @update:model-value="chooseInvoiceReference" />
                        <DhInput v-model="invoiceEditTo" label="Número de factura" :maxlength="160" />
                      </div>
              </div>
              </component>
              <DhCard v-if="originMaritimeBento" title="Preparación · Carga lista" padding="sm" class="min-w-0 order-[10] 2xl:col-span-2 [&>header]:mb-3">
                <div class="grid gap-3 sm:grid-cols-2"><DhInput :model-value="originDetailsDraft.values.cargoReadyDate ?? ''" @update:model-value="originDetailsDraft.values.cargoReadyDate = $event" type="date" label="Carga lista (CRD)" /></div>
              </DhCard>
              <component :is="originBento ? DhCard : 'section'" v-if="originMaritimeProfile" v-bind="originBento ? { surface: 'default', title: 'Preparación y booking', padding: 'sm', class: originMaritimeBento ? 'min-w-0 order-[20] 2xl:col-span-2 space-y-2 [&>header]:mb-3' : 'min-w-0 order-[20] 2xl:col-span-1 space-y-2 [&>header]:mb-3' } : { class: 'space-y-3 border-t border-[var(--dh-border)] pt-4' }">
                <h3 v-if="!originBento" class="text-sm font-bold">Booking y Shipping Order</h3>
                <p class="text-xs text-[var(--dh-text-muted)]">Al guardar un número de booking válido, el estado cambia automáticamente a Booking listo si aún no se ha alcanzado un estado posterior. Las fechas y los documentos se validan por separado.</p>
                <div class="grid gap-3 sm:grid-cols-2" :class="!originBento ? 'lg:grid-cols-3' : ''">
                  <template v-if="originMaritimeBento">
                    <DhInput v-if="originFclBento" :model-value="originDetailsDraft.values.bookingRequestedDate ?? ''" @update:model-value="originDetailsDraft.values.bookingRequestedDate = $event" type="date" label="Solicitud de booking" />
                  </template>
                  <DhInput v-model="originPlanning.bookingNumber" label="Número de booking" :disabled="originTransportInherited" :maxlength="250" />
                  <DhInput v-model="originPlanning.bookingConfirmedDate" type="date" label="Confirmación de booking" />
                  <DhInput v-model="originPlanning.shippingOrderDate" type="date" label="Fecha de Shipping Order" />
                </div>
              </component>
              <template v-if="originMaritimeProfile || originRoadProfile || originAirProfile">
                <component :is="originBento ? DhCard : 'section'" v-for="group in visibleOriginGroups" :key="group.title" v-bind="originBento ? { surface: 'default', title: originGroupTitle(group.title), padding: 'sm', class: originMaritimeGroupClass(group.title) } : { class: 'space-y-3 border-t border-[var(--dh-border)] pt-4' }">
                  <h3 v-if="!originBento" class="text-sm font-bold">{{ group.title }}</h3>
                  <template v-if="group.title === 'Cutoffs y entrega a terminal aérea'">
                    <p v-for="incident in airCutoffIncidents" :key="incident" class="text-sm font-semibold text-amber-700" role="status">{{ incident }}</p>
                  </template>
                  <p v-if="originFclBento && group.title === 'Control de cutoffs'" class="text-xs text-[var(--dh-text-muted)]">Fechas y horas de Costa Rica. Los registros internacionales se convierten automáticamente.</p>
                  <div class="grid gap-3 sm:grid-cols-2" :class="originBento ? originLayoutGroup(group.title).fieldClass : 'lg:grid-cols-3'">
                    <template v-for="field in group.fields.filter(f => f.key !== 'tracking')" :key="field.key">
                      <div v-if="field.key === 'gcf'" class="min-w-0 space-y-2">
                        <p class="text-xs text-[var(--dh-text-muted)]">GCF confirmado</p>
                        <p class="break-words font-semibold">{{ originDetailsBase.values.gcf || 'Pendiente de asignación' }}</p>
                        <template v-if="originGcfFromConsolidation">
                          <p class="text-xs text-[var(--dh-text-muted)]">Se asigna desde el consolidado terrestre y el país de destino.</p>
                          <p v-if="originSelectedItinerary?.gcfMaster" class="text-xs text-[var(--dh-text-muted)]">Master: {{ originSelectedItinerary.gcfMaster }}</p>
                        </template>
                        <template v-else>
                          <DhSelect label="Tipo de generación GCF" :model-value="originGcfMode" :options="originGcfOptions" :disabled="originPlanningSaving" @update:model-value="originGcfMode = $event === 'MANUAL' ? 'MANUAL' : 'AUTO'" />
                          <DhInput v-if="originGcfMode === 'MANUAL'" v-model="originGcfManual" label="Referencia GCF manual" :maxlength="120" :disabled="originPlanningSaving" />
                          <DhButton v-if="originGcfMode === 'AUTO' && !originDetailsBase.values.gcf" size="sm" variant="secondary" :label="originGcfRequested ? 'Generación pendiente de guardar' : 'Solicitar generación GCF'" :disabled="originGcfRequested || originPlanningSaving" @click="originGcfRequested = true" />

                        </template>
                      </div>
                      <OperationsAirlineSelect v-else-if="field.key === 'airlineId'" v-model="originDetailsDraft.values.airlineId"
                        :saved-name="originDetailsDraft.values.airlineId === originDetailsBase.values.airlineId ? originRouteBase.airline : undefined" :disabled="originPlanningSaving" />
                      <DhSelect v-else-if="field.type === 'flag' || field.type === 'unit' || field.type === 'catalog' || field.type === 'consolidationType'" :label="field.label"
                        :model-value="originDetailsDraft.values[field.key] ?? ''" :options="originSelectOptions(field)"
                        :searchable="field.type === 'catalog'" :disabled="originCatalogFieldBusy(field)"
                        @update:model-value="field.key === 'consolidationType' ? setOriginConsolidationType(String($event)) : originDetailsDraft.values[field.key] = String($event)" />
                      <div v-else-if="!originAirProfile && originInheritedCutoff(field.key)" class="min-w-0">
                        <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }} · Itinerario</p>
                        <p class="text-sm font-semibold">{{ originFieldLabelValue(field) }}</p>
                      </div>
                      <DhInput v-else-if="originFclBento && originInstantFields.includes(field.key)" :label="field.label.replace(' (fecha, hora y zona)', '')" type="datetime-local"
                        :model-value="originCutoffLocal(originDetailsDraft.values[field.key] ?? '')"
                        @update:model-value="originDetailsDraft.values[field.key] = originCutoffValue(originDetailsDraft.values[field.key] ?? '', $event)" />
                      <div v-else-if="originInstantFields.includes(field.key)" class="min-w-0 space-y-2">
                        <DhInput :label="field.label.replace(' (fecha, hora y zona)', '')" type="datetime-local"
                          :model-value="originInstantLocal(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key))"
                          @update:model-value="originDetailsDraft.values[field.key] = originInstantWithLocal(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key), $event)" />
                        <DhSelect label="Zona horaria (UTC)" :model-value="originInstantOffset(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key))"
                          :options="originInstantOffsetOptions(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key))" :searchable="true"
                          :disabled="!originInstantLocal(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key))"
                          @update:model-value="originDetailsDraft.values[field.key] = originInstantWithOffset(originDetailsDraft.values[field.key] || originInheritedCutoff(field.key), String($event))" />
                      </div>
                      <div v-else-if="field.key === 'consolidationCutoffDate' && originPlanning.itineraryId" class="min-w-0">
                        <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }} · Itinerario</p>
                        <p class="text-sm font-semibold">{{ originFieldLabelValue(field) }}</p>
                      </div>
<div v-else-if="field.key === 'invoiceReference'" class="space-y-2">
                        <DhSelect label="Factura a corregir (opcional)" :model-value="invoiceEditFrom" :options="[{ value: '', label: 'Nueva factura' }, ...invoiceReferences.map(value => ({ value, label: value }))]" @update:model-value="chooseInvoiceReference" />
                        <DhInput v-model="invoiceEditTo" label="Número de factura" :maxlength="160" />
                      </div>
                      <DhInput v-else :model-value="originDetailsDraft.values[field.key] ?? ''" :label="field.label"
                        :type="field.type === 'number' || field.type === 'date' ? field.type : 'text'"
                        :min="field.type === 'number' ? 0 : undefined" :step="['packageCount','warehouseReceivedPackageCount'].includes(field.key) ? 1 : 'any'"
                        @update:model-value="originDetailsDraft.values[field.key] = $event" />
                       <div v-if="field.key === 'volumeUnit' && draftVolumeEquivalence && !originInlineWeight" class="text-sm font-semibold">{{ draftVolumeEquivalence }}</div>
                      <div v-if="field.key === 'consolidationType' && originDetailsDraft.values.consolidationType === 'OWN'" class="space-y-2">
                        <DhSelect searchable :model-value="originPlanning.itineraryId" :options="originConsolidationOptions" label="Consolidado / itinerario" placeholder="Buscar por nombre, número o ruta" :disabled="consolidationCatalogLoading" @update:model-value="selectOriginConsolidation" />
                        <p v-if="!originPlanning.itineraryId && originPlanning.consolidationReference" class="text-xs text-[var(--dh-text-muted)]">Referencia anterior: {{ originPlanning.consolidationReference }}. Seleccione el itinerario correspondiente.</p>
                        <p v-if="originSelectedItinerary" class="text-xs text-[var(--dh-text-muted)]">ETD y corte compartidos desde Itinerarios.</p>
                        <div v-if="consolidationCatalogError" role="alert" class="space-y-1"><p class="text-xs text-[var(--dh-text-muted)]">{{ consolidationCatalogError }} Se conserva el consolidado registrado.</p><DhButton variant="secondary" size="sm" label="Reintentar" :disabled="consolidationCatalogLoading" @click="loadConsolidationCatalog" /></div>
                      </div>
                      <p v-if="originCatalogFieldError(field)" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ originCatalogFieldError(field) }}</p>
                    </template>
                    <template v-if="originInlineWeight && originCargoGroup(group.title)">
                      <template v-if="!originFullEquipmentMeasurements">
                        <DhInput v-model="originWeightValue" label="Peso real total" type="number" :min="0" />
                        <DhSelect v-model="originWeightUnit" label="Unidad de peso" :options="weightUnitOptions" />
                      </template>
                      <div class="text-xs text-[var(--dh-text-muted)]"><p>{{ originFullEquipmentMeasurements ? 'Volumen total: ' + amountLabel(originEquipmentVolumeCbm) + ' CBM' : draftVolumeEquivalence }}</p><p>{{ amountLabel(pendingWeightKg) }} kg · {{ amountLabel(pendingWeightKg == null ? null : pendingWeightKg / 0.45359237) }} lb</p></div>
                    </template>
                    <div v-if="originLclBento && group.title === 'Consolidación LCL' && originConsolidationReferenceFacts.length" class="col-span-full grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div v-for="fact in originConsolidationReferenceFacts" :key="fact.label"><p class="text-xs text-[var(--dh-text-muted)]">{{ fact.label }}</p><p class="break-words text-sm font-semibold">{{ fact.value }}</p></div><p class="col-span-full text-xs text-[var(--dh-text-muted)]">Datos compartidos de Pricing; no sustituyen las referencias propias del IDTRA.</p></div>
                    <template v-if="originFclBento && group.title === 'Documentación y seguimiento' && originHasShippingReferences">
                      <DhInput v-model="originPlanning.clientPoReference" label="PO / referencia del cliente (opcional)" :maxlength="250" />
                      <div class="space-y-2">
                        <DhSelect label="Factura a corregir (opcional)" :model-value="invoiceEditFrom" :options="[{ value: '', label: 'Nueva factura' }, ...invoiceReferences.map(value => ({ value, label: value }))]" @update:model-value="chooseInvoiceReference" />
                        <DhInput v-model="invoiceEditTo" label="Número de factura" :maxlength="160" />
                      </div>
                    </template>
                  </div>
                </component>
                <component :is="originBento ? DhCard : 'section'" v-bind="originBento ? { surface: 'default', title: 'Participantes del embarque · CRM', padding: 'sm', class: 'min-w-0 order-[5] 2xl:col-span-2 space-y-3 [&>header]:mb-3' } : { class: 'space-y-3 border-t border-[var(--dh-border)] pt-4' }">
                  <h3 v-if="!originBento" class="text-sm font-bold">Participantes del embarque · CRM</h3>
                  <div class="grid gap-3 lg:grid-cols-3">
                    <div v-for="party in originPartyRoles" :key="party.key" class="space-y-2">
                      <PricingCrmClientSelect v-for="(id, index) in (party.key === 'shippers' ? [...originDetailsDraft.parties.shippers, ...(originDetailsDraft.parties.shippers.length < 25 ? [''] : [])] : [originDetailsDraft.parties[party.key][0] || ''])"
                        :key="id || 'new'" :model-value="id" mode="operations" :origin-party-role="party.role"
                        :label="party.key === 'shippers' && !id && index > 0 ? 'Otro shipper' : party.label" :excluded-ids="originDetailsDraft.parties[party.key]"
                        :inline-results="true" @update:model-value="setOriginParty(party.key, index, $event)" />
                    </div>
                  </div>
                </component>
              </template>
              <p v-if="originPlanningStale || originWeightStale" role="alert" class="text-sm text-[var(--dh-text-muted)]" :class="originBento ? 'order-[95] 2xl:col-span-2' : ''">El expediente cambió. Actualice antes de guardar.</p>
              <component v-if="!originHasCargoLines && !originInlineWeight && !originFullEquipmentMeasurements" :is="originBento ? DhCard : 'section'" v-bind="originBento ? { surface: 'default', title: 'Información real de mercancía', padding: 'sm', class: 'min-w-0 order-[14] 2xl:col-span-2 space-y-3 [&>header]:mb-3' } : { class: 'space-y-3 border-t border-[var(--dh-border)] pt-4' }">
                <h3 v-if="!originBento" class="text-sm font-bold">Peso real de la mercancía</h3>
                <div class="grid gap-3 sm:grid-cols-2" :class="!originBento ? 'lg:grid-cols-3' : ''">
                  <template v-if="!originFtlWeightFromEquipment">
                    <DhInput v-model="originWeightValue" label="Peso real" type="number" :min="0" />
                    <DhSelect v-model="originWeightUnit" label="Unidad" :options="weightUnitOptions" />
                  </template>
                  <p v-else class="text-sm text-[var(--dh-text-muted)]">{{ originFtlEquipmentWeightKg == null ? 'Complete el peso y la unidad de cada equipo para calcular el total.' : 'Total calculado automáticamente a partir de los equipos.' }}</p>
                  <div><p class="text-xs text-[var(--dh-text-muted)]">Equivalencia kg / lb</p><p class="font-semibold">{{ amountLabel(pendingWeightKg) }} kg · {{ amountLabel(pendingWeightKg == null ? null : pendingWeightKg / 0.45359237) }} lb</p></div>
                </div>
                <p class="text-xs text-[var(--dh-text-muted)]">Peso estimado: {{ amountLabel(estimatedWeightKg) }} kg · Diferencia actual: {{ amountLabel(draftWeightDifference) }} kg</p>
                <p v-if="originFtlWeightFromEquipment && originFtlEquipmentWeightKg == null && confirmedWeightKg != null" class="text-xs text-[var(--dh-text-muted)]">Peso registrado anteriormente: {{ amountLabel(confirmedWeightKg) }} kg</p>
              </component>
              <DhCard padding="sm" class="sticky bottom-0 z-20 order-[1000] 2xl:col-span-2">
              <p v-if="originSaveDirty && originSaveError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ originSaveError }}</p>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs text-[var(--dh-text-muted)]" aria-live="polite">{{ originPlanningSaving ? 'Guardando…' : originAutosaveFailed ? 'No guardado · revisar aviso' : (originClassificationDirty || originRouteChanged || originAssignmentChanged) ? 'Cambios de ruta o equipo pendientes de confirmar' : originPlanningDirty || weightDirty || cargoEdit || originGcfDirty ? 'Cambios sin guardar' : 'Datos guardados' }}</p>
                <div class="flex flex-wrap gap-2">
                  <DhButton variant="secondary" label="Cancelar" :disabled="originPlanningSaving || cargoBusy" @click="discardOriginEditing" />
                  <DhButton :icon="Save" label="Guardar cambios" :loading="originPlanningSaving" :disabled="!originCanSave" @click="finishOriginEditing" />
                </div>
              </div>
              </DhCard>
            </div>
            <div v-else :class="originBento ? 'contents' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'">
              <component :is="originBento ? DhCard : 'div'" v-bind="originBento ? { surface: 'default', title: originItineraryTitle, padding: 'sm', class: 'min-w-0 order-[60] 2xl:col-span-2 [&>header]:mb-3' } : { class: 'contents' }">
              <div :class="originBento ? 'grid gap-3 sm:grid-cols-2' : 'contents'">
              <div v-for="field in [
                { label: 'Salida estimada (ETD)', value: originPlanningBase.etd },
                { label: 'Llegada estimada (ETA)', value: originPlanningBase.eta },
                { label: 'Días de tránsito estimados', value: estimatedTransitLabel },
                ...originAirItineraryFields.filter(field => field.key !== 'airConnectionAirport' || originDetailsBase.values[field.key]).map(field => ({ label: field.label, value: originFieldLabelValue(field) })),
                ...(originMaritimeBento ? [{ label: 'Buque', value: originDetailsBase.values.departureVessel }, { label: 'Viaje', value: originDetailsBase.values.departureVoyage }] : []),
                ...(originHasShippingReferences && !originFclBento && !originFtlBento ? [{ label: 'PO / referencia del cliente', value: originPlanningBase.clientPoReference || 'Sin referencia' }, { label: 'Factura', value: invoiceReferenceLabel }] : []),
                ...(originConsolidationApplicable && !originLclBento && originDetailsBase.values.consolidationType !== 'EXTERNAL' ? (originLtlProfile ? [{ label: 'Número de consolidado propio', value: consolidationName || originPlanningBase.consolidationReference || String(originPlanningBase.consolidationNumber ?? '') }] : [{ label: 'Consolidado', value: consolidationName || originPlanningBase.consolidationReference }, { label: 'Número de consolidado', value: String(originPlanningBase.consolidationNumber ?? '') }]) : []),
                ...(originMaritimeProfile && !originBento ? [{ label: 'Número de booking', value: originPlanningBase.bookingNumber }, { label: 'Fecha de confirmación de booking', value: originPlanningBase.bookingConfirmedDate }, { label: 'Fecha de Shipping Order', value: originPlanningBase.shippingOrderDate }] : [])
              ]" :key="field.label" class="min-w-0">
                <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p>
                <p class="break-words text-sm font-semibold">{{ field.value || 'Por confirmar' }}</p>
              </div>
              </div>
              </component>
              <DhCard v-if="originMaritimeBento" title="Preparación · Carga lista" padding="sm" class="min-w-0 order-[10] 2xl:col-span-2 [&>header]:mb-3">
                <p class="text-xs text-[var(--dh-text-muted)]">Carga lista (CRD)</p><p class="text-sm font-semibold">{{ originDetailsBase.values.cargoReadyDate || 'Por confirmar' }}</p>
              </DhCard>
              <DhCard v-if="originMaritimeBento" :title="'Preparación y booking'" padding="sm" :class="originMaritimeBento ? 'min-w-0 order-[20] 2xl:col-span-2 [&>header]:mb-3' : 'min-w-0 order-[20] 2xl:col-span-1 [&>header]:mb-3'">
                <div class="grid gap-3 sm:grid-cols-2">
                  <div v-for="field in [...(originFclBento ? [{ label: 'Solicitud de booking', value: originDetailsBase.values.bookingRequestedDate }] : []), { label: 'Número de booking', value: originPlanningBase.bookingNumber }, { label: 'Fecha de confirmación de booking', value: originPlanningBase.bookingConfirmedDate }, { label: 'Fecha de Shipping Order', value: originPlanningBase.shippingOrderDate }]" :key="field.label" class="min-w-0">
                    <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm font-semibold">{{ field.value || 'Por confirmar' }}</p>
                  </div>
                </div>
              </DhCard>
              <component :is="originBento ? DhCard : 'section'" v-for="group in visibleOriginGroups" :key="group.title" v-bind="originBento ? { surface: 'default', title: originGroupTitle(group.title), padding: 'sm', class: originMaritimeGroupClass(group.title) } : { class: 'col-span-full space-y-2 border-t border-[var(--dh-border)] pt-3' }">
                <h3 v-if="!originBento" class="text-sm font-bold">{{ group.title }}</h3>
                  <template v-if="group.title === 'Cutoffs y entrega a terminal aérea'">
                    <p v-for="incident in airCutoffIncidents" :key="incident" class="text-sm font-semibold text-amber-700" role="status">{{ incident }}</p>
                  </template>
                <p v-if="originFclBento && group.title === 'Control de cutoffs'" class="text-xs text-[var(--dh-text-muted)]">Fechas y horas de Costa Rica.</p>
                <div class="grid gap-3 sm:grid-cols-2" :class="originBento ? originLayoutGroup(group.title).fieldClass : 'lg:grid-cols-3'"><div v-for="field in group.fields" :key="field.key" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ originFclBento && originInstantFields.includes(field.key) ? field.label.replace(' (fecha, hora y zona)', '') : field.label }}</p><p class="break-words text-sm font-semibold">{{ field.key === 'invoiceReference' ? invoiceReferenceLabel : originFieldLabelValue(field) }}</p></div>
                  <template v-if="originInlineWeight && originCargoGroup(group.title)"><div><p class="text-xs text-[var(--dh-text-muted)]">Peso real total (kg)</p><p class="font-semibold">{{ amountLabel(confirmedWeightKg) }}</p></div><div><p class="text-xs text-[var(--dh-text-muted)]">Peso estimado (kg)</p><p class="font-semibold">{{ amountLabel(estimatedWeightKg) }}</p></div><div v-if="!originMaritimeBento"><p class="text-xs text-[var(--dh-text-muted)]">Diferencia (kg)</p><p class="font-semibold">{{ amountLabel(weightDifference) }}</p></div></template>
                  <div v-if="originLclBento && group.title === 'Consolidación LCL' && originDetailsBase.values.consolidationType === 'OWN'" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Consolidado propio</p><p class="break-words text-sm font-semibold">{{ [originPlanningBase.consolidationNumber, consolidationName || originPlanningBase.consolidationReference].filter(Boolean).join(' · ') || 'Por confirmar' }}</p></div>
                  <div v-if="originLclBento && group.title === 'Consolidación LCL' && originConsolidationReferenceFacts.length" class="col-span-full grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div v-for="fact in originConsolidationReferenceFacts" :key="fact.label"><p class="text-xs text-[var(--dh-text-muted)]">{{ fact.label }}</p><p class="break-words text-sm font-semibold">{{ fact.value }}</p></div><p class="col-span-full text-xs text-[var(--dh-text-muted)]">Datos compartidos de Pricing; no sustituyen las referencias propias del IDTRA.</p></div>
                    <template v-if="originFclBento && group.title === 'Documentación y seguimiento' && originHasShippingReferences"><div><p class="text-xs text-[var(--dh-text-muted)]">PO / referencia del cliente</p><p class="font-semibold">{{ originPlanningBase.clientPoReference || 'Sin referencia' }}</p></div><div><p class="text-xs text-[var(--dh-text-muted)]">Factura</p><p class="font-semibold">{{ invoiceReferenceLabel }}</p></div></template>
                </div>
              </component>
              <component v-if="!originHasCargoLines && !originInlineWeight && !originFullEquipmentMeasurements" :is="originBento ? DhCard : 'section'" v-bind="originBento ? { surface: 'default', title: 'Información real de mercancía', padding: 'sm', class: 'min-w-0 order-[14] 2xl:col-span-2 [&>header]:mb-3' } : { class: 'col-span-full space-y-2 border-t border-[var(--dh-border)] pt-3' }">
                <h3 class="text-sm font-bold" :class="originBento ? 'sr-only' : ''">Peso de la mercancía</h3>
            <div class="grid gap-3 sm:grid-cols-3">
              <div><p class="text-xs text-[var(--dh-text-muted)]">Estimado (kg)</p><p class="font-semibold tabular-nums">{{ amountLabel(estimatedWeightKg) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Real (kg)</p><p class="font-semibold tabular-nums">{{ amountLabel(originFtlWeightFromEquipment ? originFtlEquipmentWeightKg : confirmedWeightKg) }}</p></div>
              <div><p class="text-xs text-[var(--dh-text-muted)]">Diferencia (kg)</p><p class="font-semibold tabular-nums">{{ amountLabel(originFtlWeightFromEquipment ? draftWeightDifference : weightDifference) }}</p></div>
              <p v-if="originFtlWeightFromEquipment && originFtlEquipmentWeightKg == null && confirmedWeightKg != null" class="col-span-full text-xs text-[var(--dh-text-muted)]">Peso registrado anteriormente: {{ amountLabel(confirmedWeightKg) }} kg</p>
            </div>
              </component>
              <component :is="originBento ? DhCard : 'section'" v-if="originMaritimeProfile || originRoadProfile || originAirProfile" v-bind="originBento ? { surface: 'default', title: 'Participantes del embarque · CRM', padding: 'sm', class: 'min-w-0 order-[5] 2xl:col-span-2 [&>header]:mb-3' } : { class: 'col-span-full space-y-2 border-t border-[var(--dh-border)] pt-3' }">
                <h3 v-if="!originBento" class="text-sm font-bold">Participantes del embarque · CRM</h3>
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div v-for="party in originPartyRoles" :key="party.key" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ party.label }}</p><p class="break-words text-sm font-semibold">{{ originPartyLabel(party.key) }}</p></div>
                </div>
              </component>
            </div>
          </component>
          

          <DhCard v-if="selectedTab === 'TRANSITO' && (transitTrackingCurrent?.canReviewOrigin || transitTrackingCurrent?.originReview?.reviewedAt || transitReviewOpen)" data-transit-review-card title="Revisión de los datos de Origen" class="min-w-0 order-[8] 2xl:col-span-2 [&>header]:mb-3" subtitle="Verifica los datos heredados antes de continuar con el seguimiento." padding="sm">
            <template v-if="transitTrackingCurrent?.canReviewOrigin || transitTrackingCurrent?.originReview?.reviewedAt" #actions>
              <DhBadge :variant="transitTrackingCurrent?.originReview?.isCurrent ? 'success' : 'warning'">{{ transitTrackingCurrent?.originReview?.isCurrent ? 'Origen revisado' : transitTrackingCurrent?.originReview?.reviewedAt ? 'Cambios pendientes de revisar' : 'Revisión pendiente' }}</DhBadge>
              <DhButton v-if="transitTrackingCurrent?.canReviewOrigin && !transitTrackingCurrent?.originReview?.isCurrent && !transitReviewOpen" size="sm" :disabled="transitFormOpen || transitReviewBusy" label="Revisar datos de Origen" @click="openTransitReview" />
            </template>
            <div v-if="transitTrackingCurrent?.originReview?.reviewedAt" class="mt-3 text-xs text-[var(--dh-text-muted)]">Última revisión: {{ dateLabel(transitTrackingCurrent.originReview.reviewedAt) }}<template v-if="transitTrackingCurrent.originReview.reason"> · {{ transitTrackingCurrent.originReview.reason }}</template></div>
            <DhModal :open="transitReviewOpen" title="Revisar datos de Origen" size="lg" @close="!transitReviewBusy && (transitReviewOpen = false)"><div class="space-y-3">
              <p class="text-sm">Confirma que la ruta, naviera, buque, viaje, contenedores y referencias de Origen coinciden con la información operativa. Esta revisión no modifica los datos.</p>
              <DhTextarea v-model="transitReviewReason" :label="transitTrackingCurrent?.originReview?.reviewedAt ? 'Motivo de la nueva revisión (obligatorio)' : 'Observación (opcional)'" :rows="3" :disabled="transitReviewBusy" />
              <p v-if="transitReviewVersion !== transitTrackingCurrent?.caseVersion" role="alert" class="text-sm text-[var(--dh-text-muted)]">El expediente cambió. Cancela y vuelve a revisar los datos vigentes.</p>
              <p v-if="transitReviewError" role="alert" class="text-sm">{{ transitReviewError }}</p>
              <div class="flex flex-wrap justify-end gap-2">
                <DhButton size="sm" variant="secondary" label="Cancelar" :disabled="transitReviewBusy" @click="transitReviewOpen = false" />
                <DhButton size="sm" :icon="Check" label="Confirmar revisión" :loading="transitReviewBusy" :disabled="!transitTrackingCurrent?.canReviewOrigin || transitReviewVersion !== transitTrackingCurrent.caseVersion || (!!transitTrackingCurrent?.originReview?.reviewedAt && !transitReviewReason.trim()) || transitReviewReason.trim().length > 2000" @click="submitTransitReview" />
              </div>
            </div></DhModal>
          </DhCard>

          <DhCard v-if="ownHblVisible" title="BL propio · preparación de datos" padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3" subtitle="Preparación y descarga de borradores con la plantilla marítima original. No constituye emisión oficial.">
            <div class="space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <DhButton :icon="RefreshCw" size="sm" variant="secondary" label="Actualizar datos" :loading="ownHblLoading" :disabled="ownHblLoading || ownHblSaving || ownHblDirty" @click="loadOwnHbl()" />
                <DhButton v-if="ownHblDirty" size="sm" variant="secondary" label="Descartar cambios y actualizar" :disabled="ownHblLoading || ownHblSaving" @click="loadOwnHbl(true)" />
                <DhButton :icon="Save" size="sm" label="Guardar borrador" :loading="ownHblSaving" :disabled="ownHblDisabled || !!ownHblPreviewBusy || (!ownHblDirty && !!ownHbl?.draftVersion)" @click="saveOwnHbl" />
                <DhButton size="sm" variant="secondary" label="Descargar Word" :loading="ownHblPreviewBusy === 'docx'" :disabled="!ownHblCanDownload" @click="downloadOwnHbl('docx')" />
                <DhButton size="sm" variant="secondary" label="Descargar PDF" :loading="ownHblPreviewBusy === 'pdf'" :disabled="!ownHblCanDownload" @click="downloadOwnHbl('pdf')" />
                <DhBadge variant="neutral">Sin emisión</DhBadge>
              </div>
              <p v-if="ownHblError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ ownHblError }}</p>
              <p v-if="ownHblMessage" role="status" class="text-sm">{{ ownHblMessage }}</p>
              <p v-if="ownHblStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">Los datos cambiaron o no pudieron verificarse. Actualice el borrador antes de continuar.</p>
              <template v-if="ownHbl">
                <DhCard title="Participantes · CRM" padding="sm">
                  <dl class="grid gap-3 sm:grid-cols-3">
                    <div v-for="row in ownHblPartyRows" :key="row.label" class="min-w-0">
                      <dt class="text-xs text-[var(--dh-text-muted)]">{{ row.label }}</dt>
                      <dd class="break-words text-sm font-semibold">{{ row.party?.name || 'Pendiente' }}</dd>
                      <dd class="break-words text-sm">{{ row.party?.taxId || 'Identificación pendiente' }}</dd>
                      <dd class="break-words text-sm">{{ row.party?.address || 'Dirección pendiente' }}</dd>
                    </div>
                  </dl>
                </DhCard>
                <DhCard title="Transporte y referencias" padding="sm">
                  <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div v-for="row in ownHblHeaderRows" :key="row.label" class="min-w-0">
                      <dt class="text-xs text-[var(--dh-text-muted)]">{{ row.label }}</dt>
                      <dd class="whitespace-pre-line break-words text-sm font-semibold">{{ row.value || 'Pendiente' }}</dd>
                    </div>
                  </dl>
                </DhCard>

                <DhCard v-if="ownHblForm" title="Montos y cargos del BL" padding="sm">
                  <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-sm font-semibold">Flete internacional marítimo</span>
                      <span class="text-sm tabular-nums">{{ formatHouseBillTotal(ownHbl.draft.internationalFreight, ownHbl.draft.currency || '', 'money') }}</span>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <DhCheckbox :model-value="!!ownHblForm.includeExw" label="Cargos EXW" :disabled="ownHblDisabled" @update:model-value="ownHblForm.includeExw = $event" />
                      <span v-if="ownHblForm.includeExw" class="text-sm tabular-nums">{{ houseBillChargeText(ownHbl.draft.originCharges) }}</span>
                    </div>
                    <p v-if="ownHblForm.includeExw" class="text-xs text-[var(--dh-text-muted)]">Cargos de origen de la QUO vinculada. No editables desde Documentación.</p>
                    <DhCheckbox :model-value="!!ownHblForm.includeThc" label="Cargos THC/D" :disabled="ownHblDisabled" @update:model-value="setOwnHblThc($event)" />
                    <div v-if="ownHblForm.includeThc" class="grid gap-3 sm:grid-cols-2">
                      <DhInput :model-value="ownHblForm.thcAmount ?? ''" label="Monto THC/D" type="number" :min="0" :max="1000000000" :step="0.01" :disabled="ownHblDisabled" @update:model-value="ownHblForm.thcAmount = $event == null || $event === '' ? null : Number($event)" />
                      <DhSelect :model-value="ownHblForm.thcCurrency ?? ''" label="Moneda" :options="ownHblThcCurrencyOptions" :disabled="ownHblDisabled" @update:model-value="ownHblForm.thcCurrency = String($event ?? '') || null" />
                    </div>
                    <div v-if="ownHbl.draft.panamaCostaRica" class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-sm font-semibold">Flete Internacional Terrestre PTY - CRC</span>
                      <span class="text-sm tabular-nums">{{ houseBillChargeText(ownHbl.draft.landFreight) }}</span>
                    </div>
                    <p v-if="ownHbl.draft.panamaCostaRica" class="text-xs text-[var(--dh-text-muted)]">Solo el flete terrestre de la QUO, sin bunker ni otros recargos.</p>
                  </div>
                </DhCard>
                <DhCard title="Mercancías y contenedores" padding="sm">
                  <DhDataTable :sticky-actions="false" :columns="ownHblColumns" :rows="ownHbl.draft.lines" empty-text="No hay líneas de mercancía confirmadas.">
                    <template #cell-packages="{ row }">{{ formatHouseBillTotal(row.packages) }}<span v-if="row.packageType" class="block">{{ row.packageType }}</span><span v-else-if="row.containerNumber || row.equipmentType" class="block text-[var(--dh-text-muted)]">Tipo pendiente</span></template>
                    <template #cell-description="{ row }">{{ [row.equipmentType ? `1x${row.equipmentType}` : null, row.description].filter(Boolean).join(' · ') || 'Pendiente' }}</template>
                    <template #cell-grossWeightKg="{ row }">{{ formatHouseBillTotal(row.grossWeightKg, '', 'weight') }}</template>
                    <template #cell-measurementCbm="{ row }">{{ formatHouseBillTotal(row.measurementCbm, '', 'volume') }}</template>
                  </DhDataTable>
                  <dl class="mt-3 grid gap-3 sm:grid-cols-3">
                    <div v-for="row in [{label:'Total bultos', value:formatHouseBillTotal(ownHbl.totals.packages)},{label:'Peso bruto total',value:formatHouseBillTotal(ownHbl.totals.grossWeightKg,'kg','weight')},{label:'Volumen total',value:formatHouseBillTotal(ownHbl.totals.measurementCbm,'CBM','volume')}]" :key="row.label">
                      <dt class="text-xs text-[var(--dh-text-muted)]">{{ row.label }}</dt>
                      <dd class="font-semibold tabular-nums">{{ row.value }}</dd>
                    </div>
                  </dl>
                  <p class="mt-2 text-xs text-[var(--dh-text-muted)]">Los valores pendientes deben completarse en el módulo propietario. No se distribuyen totales entre contenedores.</p>
                </DhCard>
              </template>
            </div>
          </DhCard>
          <DhCard v-if="roadDocumentVisible" title="Documentación terrestre" padding="sm" class="min-w-0 2xl:col-span-2 [&>header]:mb-3" subtitle="Carta de Porte y manifiesto · preparación por carga">
            <div class="space-y-4">
              <p v-if="roadDocumentLoading && !roadDocumentForm" class="text-sm text-[var(--dh-text-muted)]">Consultando borrador…</p>
              <p v-if="roadDocumentError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ roadDocumentError }}</p>
              <p v-if="roadDocumentMessage" role="status" class="text-sm">{{ roadDocumentMessage }}</p>
              <template v-if="roadDocumentSnapshot && roadDocumentForm">
                <p v-if="!roadDocumentSnapshot.canEdit" role="status" class="text-sm text-[var(--dh-text-muted)]">Consulta de solo lectura. Para preparar mercancías o analizar adjuntos con OCR se requiere permiso documental y una etapa operativa activa autorizada.</p>
                <div class="grid gap-2 sm:grid-cols-3">
                  <div v-for="evidence in roadEvidence" :key="evidence.label" class="flex items-center justify-between gap-2 rounded-xl border border-[var(--dh-border)] p-3">
                    <span class="text-sm">{{ evidence.label }}</span><DhBadge :variant="evidence.ok ? 'success' : 'neutral'">{{ evidence.status }}</DhBadge>
                  </div>
                </div>
                <div class="space-y-3 rounded-xl border border-[var(--dh-border)] p-3">
                  <h4 class="text-sm font-semibold">Analizar documentos (OCR)</h4>
                  <p class="text-xs text-[var(--dh-text-muted)]">Selecciona la factura comercial, Packing List u orden de carga ya adjunta al trámite. Los datos son propuestas: no se aprueban documentos ni se modifica el expediente automáticamente.</p>
                  <div class="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                    <DhSelect v-model="roadOcrSource" label="Documento de respaldo" :options="roadOcrDocuments" searchable :disabled="roadDocumentDisabled || roadOcrBusy" />
                    <DhButton label="Analizar con OCR" :icon="FileText" :loading="roadOcrBusy" :disabled="roadDocumentDisabled || !roadOcrSource || roadOcrBusy" @click="analyzeRoadOcr" />
                  </div>
                  <p v-if="!roadOcrDocuments.length" class="text-xs text-[var(--dh-text-muted)]">Adjunta primero los documentos en el registro documental de este IDTRA.</p>
                  <p v-if="roadOcrError" role="alert" class="text-sm">{{ roadOcrError }}</p>
                  <template v-if="roadOcrResult">
                    <p class="text-sm font-semibold">Revisar resultados · {{ roadOcrResult.fileName }}</p>
                    <p v-for="warning in roadOcrResult.warnings" :key="warning" class="text-xs text-[var(--dh-text-muted)]">{{ warning }}</p>
                    <DhDataTable :sticky-actions="false" :columns="roadOcrFieldColumns" :rows="roadOcrResult.fields" empty-text="No se localizaron campos inequívocos.">
                      <template #cell-key="{ row }">{{ roadOcrLabels[row.key] || row.key }}</template>
                      <template #cell-evidence="{ row }"><p class="break-words text-xs">{{ row.evidence }}</p><p class="text-xs text-[var(--dh-text-muted)]">Línea {{ row.line }}<span v-if="row.page"> · Página {{ row.page }}</span></p></template>
                      <template #cell-actions="{ row }">
                        <DhButton v-if="canApplyRoadOcrField(row)" size="sm" variant="secondary" label="Usar valor" @click="applyRoadOcrField(row)" />
                        <DhButton v-else-if="canHandoffRoadOcr(row)" size="sm" variant="secondary" label="Revisar en Origen" @click="handoffRoadOcr(row)" />
                        <span v-else class="text-xs text-[var(--dh-text-muted)]">{{ roadOcrReferenceOnly.includes(row.key) ? 'Referencia' : Object.hasOwn(roadInheritedFields, row.key) ? 'Revisar en ' + roadInheritedFields[row.key]?.source : 'Revisar / editar manualmente' }}</span>
                      </template>
                    </DhDataTable>
                    <template v-if="roadOcrResult.rows.length">
                      <DhDataTable :sticky-actions="false" :columns="roadOcrRowColumns" :rows="roadOcrResult.rows" />
                      <DhButton v-if="!roadOperationalLines" label="Usar líneas revisadas del Packing List" :disabled="!canApplyRoadOcrRows" @click="applyRoadOcrRows" />
                      <p v-if="!roadOperationalLines && roadDocumentForm.lines.length" class="text-xs text-[var(--dh-text-muted)]">No se reemplazan ni duplican líneas existentes. Revísalas manualmente en Mercancías.</p>
                    </template>
                  </template>
                </div>
                <div v-if="roadInheritedRows.length" class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="text-sm font-semibold">Datos del trámite · reutilizados automáticamente</h4>
                    <DhBadge variant="neutral">{{ roadInheritedRows.length - roadInheritedPending }} / {{ roadInheritedRows.length }} registrados</DhBadge>
                  </div>
                  <p class="text-xs text-[var(--dh-text-muted)]">Estos son los datos que usa el servidor para generar Word y PDF. Corrige los pendientes en CRM u Origen, sin volver a digitarlos.</p>
                  <DhCard v-for="group in roadInheritedGroups" :key="group.title" :title="group.title" padding="sm" class="min-w-0">
                    <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div v-for="row in group.rows" :key="row.key" class="min-w-0">
                        <dt class="text-xs text-[var(--dh-text-muted)]">{{ roadOcrLabels[row.key] }}</dt>
                        <dd v-if="row.value" class="break-words text-sm font-semibold">{{ row.value }}</dd>
                        <dd v-else><DhBadge variant="neutral">Pendiente</DhBadge></dd>
                      </div>
                    </dl>
                  </DhCard>
                </div>
                <div v-if="roadHistoricalValues.length" class="space-y-1">
                  <h4 class="text-sm font-semibold">Datos de borradores anteriores pendientes de conciliación</h4>
                  <p v-for="row in roadHistoricalValues" :key="row.key" class="text-xs text-[var(--dh-text-muted)]">{{ roadOcrLabels[row.key] }}: {{ roadDocumentForm.reviewedFields[row.key] }} · confirmar en {{ row.source }}</p>
                </div>
                <DhCard title="Lugares de carga y entrega" padding="sm">
                  <p class="text-xs text-[var(--dh-text-muted)]">Digite los lugares físicos reales. El país del trámite no sustituye una bodega, terminal o dirección de entrega.</p>
                  <div class="grid gap-3 sm:grid-cols-2">
                    <DhInput :model-value="roadDocumentForm.reviewedFields.loadingPlace ?? ''" @update:model-value="value => { if (roadDocumentForm) roadDocumentForm.reviewedFields.loadingPlace = String(value ?? '') }" label="Lugar de carga" placeholder="Bodega o lugar donde se carga" :disabled="roadDocumentDisabled" />
                    <DhInput :model-value="roadDocumentForm.reviewedFields.unloadingPlace ?? ''" @update:model-value="value => { if (roadDocumentForm) roadDocumentForm.reviewedFields.unloadingPlace = String(value ?? '') }" label="Lugar de descarga" placeholder="Bodega o terminal de descarga" :disabled="roadDocumentDisabled" />
                    <DhInput :model-value="roadDocumentForm.reviewedFields.finalDeliveryPlace ?? ''" @update:model-value="value => { if (roadDocumentForm) roadDocumentForm.reviewedFields.finalDeliveryPlace = String(value ?? '') }" label="Destino final de la mercadería" placeholder="Lugar donde queda la carga" :disabled="roadDocumentDisabled" class="sm:col-span-2" />
                  </div>
                </DhCard>
                <div v-if="roadOtherEditableKeys.length || roadDocumentForm.ocrSourceVersionIds.length" class="space-y-3">
                  <h4 class="text-sm font-semibold">Datos adicionales para el documento</h4>
                  <p class="text-xs text-[var(--dh-text-muted)]">Solo información específica de Carta de Porte o manifiesto que no está registrada en el expediente. No modifica los datos de Aperturas, Origen o CRM.</p>
                  <div v-if="roadOtherEditableKeys.length" class="grid gap-3 sm:grid-cols-2">
                    <DhInput v-for="key in roadOtherEditableKeys" :key="key" :model-value="roadDocumentForm.reviewedFields[key] || ''" :label="roadOcrLabels[key]" :disabled="roadDocumentDisabled" @update:model-value="value => { if (roadDocumentForm) roadDocumentForm.reviewedFields[key] = String(value ?? '') }" />
                  </div>
                  <div v-if="roadDocumentForm.ocrSourceVersionIds.length" class="flex flex-wrap items-center gap-2">
                    <span class="text-xs text-[var(--dh-text-muted)]">{{ roadDocumentForm.ocrSourceVersionIds.length }} versiones de respaldo asociadas</span>
                    <DhButton variant="secondary" size="sm" label="Quitar referencias OCR para revisión manual" :disabled="roadDocumentDisabled" @click="roadDocumentForm.ocrSourceVersionIds = []" />
                  </div>
                </div>
                <div class="grid gap-3 sm:grid-cols-2">
                  <DhInput :model-value="roadDocumentSnapshot.gcf || 'Por asignar en Origen'" label="GCF del trámite" disabled />
                  <p v-if="!roadDocumentSnapshot.gcf" class="text-xs text-[var(--dh-text-muted)]">Asignar desde Coordinación de Origen, sin crear otro consecutivo aquí.</p>
                  <p v-if="readable(openingData.cartaPorteReference) && readable(openingData.cartaPorteReference) !== roadDocumentNumber" class="text-xs text-[var(--dh-text-muted)]">Referencia histórica en Origen: {{ readable(openingData.cartaPorteReference) }}. Conciliar antes de emitir.</p>
                  <DhSelect v-model="roadDocumentForm.issuer" label="Emisor de Carta de Porte" :options="[{value:'Own',label:'Grupo Castro Fallas'},{value:'Panama',label:'Panamá'}]" :disabled="roadDocumentDisabled" />
                  <DhInput v-model="roadDocumentForm.externalOrManualCp" :label="roadDocumentForm.issuer === 'Own' ? 'Numeración manual (opcional)' : 'Número externo de CP'" :placeholder="roadDocumentForm.issuer === 'Own' ? 'Usar GCF del trámite' : 'Carta de Porte recibida de Panamá'" :disabled="roadDocumentDisabled" />
                  <DhInput :model-value="roadDocumentNumber || 'Por asignar'" label="Carta de Porte efectiva" disabled />
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h4 class="text-sm font-semibold">Mercancías</h4>
                  <DhButton v-if="!roadOperationalLines" :icon="Plus" label="Agregar línea" size="sm" variant="secondary" :disabled="roadDocumentDisabled || roadDocumentForm.lines.length >= 200" @click="addRoadDocumentLine" />
                </div>
                <div v-if="!roadOperationalLines && (roadCargoSource.packages || roadCargoSource.description || roadCargoSource.realWeightKg || roadCargoSource.estimatedWeightKg)" class="text-xs text-[var(--dh-text-muted)]">
                  Referencia del trámite: {{ roadCargoSource.packages || 'Bultos pendientes' }} bultos · {{ roadCargoSource.realWeightKg ? roadCargoSource.realWeightKg + ' kg reales' : roadCargoSource.estimatedWeightKg ? roadCargoSource.estimatedWeightKg + ' kg estimados' : 'Peso real pendiente' }}<span v-if="roadCargoSource.description"> · {{ roadCargoSource.description }}</span>.
                  El desglose documental se obtiene del Packing List; no se duplican ni se suman estos totales.
                </div>
                <DhDataTable :sticky-actions="false" :columns="roadDocumentColumns" :rows="roadDocumentRows" :empty-text="roadOperationalLines ? 'Registre la carga en Datos de mercancía.' : 'Agregue las mercancías de esta carga.'">
                  <template #cell-packages="{ row }"><span v-if="roadOperationalLines">{{ row.packages || 'Pendiente' }}</span><DhInput v-else v-model="row.packages" type="number" :min="1" :step="1" :disabled="roadDocumentDisabled" /></template>
                  <template #cell-description="{ row }"><span v-if="roadOperationalLines">{{ row.description || 'Pendiente' }}</span><DhTextarea v-else v-model="row.description" :rows="2" :disabled="roadDocumentDisabled" /></template>
                  <template #cell-grossWeightKg="{ row }"><span v-if="roadOperationalLines">{{ row.grossWeightKg || 'Pendiente' }}</span><DhInput v-else v-model="row.grossWeightKg" type="number" :min="0.001" :step="0.001" :disabled="roadDocumentDisabled" /></template>
                  <template #cell-actions="{ row }"><DhButton label="Quitar" size="sm" variant="secondary" :disabled="roadDocumentDisabled" @click="removeRoadDocumentLine(row.id)" /></template>
                </DhDataTable>
                <div class="grid gap-3 sm:grid-cols-2">
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Total de bultos</p><p class="text-xl font-black tabular-nums">{{ roadDocumentTotals.packages }}</p></div>
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Peso bruto total (kg)</p><p class="text-xl font-black tabular-nums">{{ roadDocumentTotals.weight?.toFixed(3) ?? 'Pendiente' }}</p></div>
                </div>
                <div class="grid gap-3 sm:grid-cols-2">
                  <div v-if="roadCommercialSuggestion" class="col-span-full space-y-2">
                    <p class="text-sm font-semibold">Referencia comercial · QUO aceptada (revisión {{ roadCommercialSuggestion.commercialRevision }})</p>
                    <p class="text-xs text-[var(--dh-text-muted)]">Subtotal de venta sin impuestos: flete {{ roadCommercialSuggestion.currency }} {{ roadCommercialSuggestion.internationalFreight.toFixed(2) }}<span v-if="roadCommercialSuggestion.insurance != null"> · seguro {{ roadCommercialSuggestion.insurance.toFixed(2) }}</span>. No se sobrescriben importes ya registrados.</p>
                    <DhButton variant="secondary" size="sm" label="Usar importes de la QUO" :disabled="!canUseRoadCommercial" @click="useRoadCommercial" />
                  </div>
                  <DhSelect v-model="roadDocumentForm.payment" label="Condición de flete" :options="[{value:'Collect',label:'Collect'},{value:'Prepaid',label:'Prepaid'}]" :disabled="roadDocumentDisabled" />
                  <DhSelect v-model="roadDocumentForm.currency" label="Moneda" :options="documentCurrencyOptions" :disabled="roadDocumentDisabled" />
                  <DhInput v-model="roadDocumentForm.internationalFreight" type="number" :min="0" :step="0.01" label="Flete internacional" :disabled="roadDocumentDisabled" />
                  <DhInput v-model="roadDocumentForm.insurance" type="number" :min="0" :step="0.01" label="Seguro (solo si aplica)" placeholder="Dejar vacío si no aplica" :disabled="roadDocumentDisabled" />
                </div>
                <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-xs text-[var(--dh-text-muted)]">Total flete y seguro</p><p class="text-lg font-black tabular-nums">{{ roadDocumentForm.currency }} {{ roadDocumentTotals.freight.toFixed(2) }}</p></div>
                <div v-if="roadDocumentSnapshot.inputBlockers.length" class="space-y-1">
                  <p class="text-sm font-semibold">Requisitos pendientes para emisión · último guardado</p>
                  <p v-for="blocker in roadDocumentSnapshot.inputBlockers" :key="blocker" class="text-xs text-[var(--dh-text-muted)]">{{ roadBlockerOwner[blocker] || 'Documentación' }} · {{ roadDocumentBlockerLabels[blocker] || blocker }}</p>
                </div>
                <div v-if="roadCargoDiscrepancies.length" role="alert" class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
                  <DhBadge variant="warning">Discrepancias por revisar</DhBadge>
                  <p class="text-sm font-semibold">Conciliación pendiente · Origen y Documentación</p>
                  <p v-for="issue in roadCargoDiscrepancies" :key="issue" class="text-sm font-medium">{{ issue }}</p>
                </div>
                <p v-if="!roadDocumentSnapshot.issuanceEnabled" class="text-xs text-[var(--dh-text-muted)]">Descarga la carta porte y el manifiesto en Word o PDF con el formato original. Los pendientes se muestran como referencia; guarda los cambios antes de descargar el borrador.</p>
                <p v-if="roadDocumentStale" role="alert" class="text-sm">El expediente cambió en el servidor. No se sobrescribirán los cambios locales.</p>
                <div class="flex flex-wrap gap-2">
                  <DhButton :icon="Save" label="Guardar borrador" :loading="roadDocumentBusy" :disabled="roadDocumentDisabled || roadDocumentLoading || !roadDocumentDirty" @click="saveRoadDocument" />
                  <DhButton v-if="roadDocumentForm.issuer === 'Own'" :icon="FileText" label="Carta porte · Word" variant="secondary" :loading="roadPreviewBusy === 'carta-porte:docx'" :disabled="roadDocumentSnapshot.draftVersion < 1 || roadDocumentDirty || roadDocumentStale || roadDocumentLoading || roadDocumentBusy || roadPreviewBusy !== null" @click="downloadRoadPreview('carta-porte')" />
                  <DhButton v-if="roadDocumentForm.issuer === 'Own'" :icon="FileText" label="Carta porte · PDF" variant="secondary" :loading="roadPreviewBusy === 'carta-porte:pdf'" :disabled="roadDocumentSnapshot.draftVersion < 1 || roadDocumentDirty || roadDocumentStale || roadDocumentLoading || roadDocumentBusy || roadPreviewBusy !== null" @click="downloadRoadPreview('carta-porte', 'pdf')" />
                  <DhButton :icon="FileText" label="Manifiesto por carga · Word" variant="secondary" :loading="roadPreviewBusy === 'manifest-cargo:docx'" :disabled="roadDocumentSnapshot.draftVersion < 1 || roadDocumentDirty || roadDocumentStale || roadDocumentLoading || roadDocumentBusy || roadPreviewBusy !== null" @click="downloadRoadPreview('manifest-cargo')" />
                  <DhButton :icon="FileText" label="Manifiesto por carga · PDF" variant="secondary" :loading="roadPreviewBusy === 'manifest-cargo:pdf'" :disabled="roadDocumentSnapshot.draftVersion < 1 || roadDocumentDirty || roadDocumentStale || roadDocumentLoading || roadDocumentBusy || roadPreviewBusy !== null" @click="downloadRoadPreview('manifest-cargo', 'pdf')" />
                  <DhButton :icon="RefreshCw" :label="roadDocumentDirty ? 'Descartar cambios y recargar' : 'Actualizar'" variant="secondary" :disabled="roadDocumentBusy || roadDocumentLoading" @click="loadRoadDocument(true)" />
                </div>
              </template>
              <DhButton v-else-if="!roadDocumentLoading" label="Reintentar consulta" variant="secondary" @click="loadRoadDocument(true)" />
            </div>
          </DhCard>
        <DhCard v-if="roadManifestScheduleId" title="Preparación de manifiestos terrestres" subtitle="Master, Master por país e hijos · información de todas las cargas vinculadas." padding="sm" class="min-w-0 2xl:col-span-2">
          <template #actions><DhButton label="Actualizar" :icon="RefreshCw" variant="secondary" :loading="manifestLoading" @click="loadManifestPreparation" /></template>
          <p v-if="manifestError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ manifestError }}</p>
          <p v-else-if="manifestLoading" class="text-sm text-[var(--dh-text-muted)]">Consultando datos completos del consolidado…</p>
          <template v-if="manifestPreparation">
            <div v-if="manifestPreparation.blockers.length" class="space-y-2">
              <p class="font-semibold text-sm">Pendientes para completar los manifiestos</p>
              <p v-for="blocker in manifestPreparation.blockers" :key="blocker" class="text-xs text-[var(--dh-text-muted)]">{{ manifestBlockerLabels[blocker] || blocker }}</p>
              <div v-for="cargo in manifestPreparation.cargos.filter(c => c.blockers.length)" :key="cargo.caseId" class="rounded-xl border border-[var(--dh-border)] p-3">
                <RouterLink :to="{name:'operations-case-detail',params:{id:cargo.caseId}}" class="font-semibold text-[var(--dh-primary)]">{{ cargo.idtra }} · {{ cargo.gcf || 'GCF pendiente' }}</RouterLink>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ cargo.blockers.map(b => manifestBlockerLabels[b] || b).join(' · ') }}</p>
              </div>
            </div>
            <DhDataTable :sticky-actions="false" v-if="caseManifestRows.length" :columns="manifestColumns" :rows="caseManifestRows" empty-text="No hay manifiestos preparados.">
              <template #cell-number="{ row }">
                <div class="flex flex-wrap items-center gap-2">
                  <span>{{ row.number }}</span>
                  <DhButton size="sm" variant="secondary" label="Word" :icon="FileText" :loading="manifestPreviewBusy === row.number + ':docx'" :disabled="!manifestPreparation.snapshotToken || !!manifestPreparation.previewBlockers?.length || manifestLoading || manifestPreviewBusy !== null" @click="downloadGroupedManifest(row)" />
                  <DhButton size="sm" variant="secondary" label="PDF" :icon="FileText" :loading="manifestPreviewBusy === row.number + ':pdf'" :disabled="!manifestPreparation.snapshotToken || !!manifestPreparation.previewBlockers?.length || manifestLoading || manifestPreviewBusy !== null" @click="downloadGroupedManifest(row, 'pdf')" />
                </div>
              </template>
              <template #cell-level="{ row }">{{ row.level === 'Master' ? 'Master' : row.level === 'Country' ? 'Master por país' : 'Hijo por carga' }}</template>
              <template #cell-country="{ row }">{{ row.country ? countryLabel(row.country, '') : 'Todos los países' }}</template>
              <template #cell-grossWeightKg="{ row }">{{ row.grossWeightKg.toFixed(3) }}</template>
            </DhDataTable>
            <p v-if="!manifestPreparation.issuanceEnabled" class="mt-3 text-xs text-[var(--dh-text-muted)]">Descarga de borradores Word y PDF con el formato original, según jerarquía GCF y acceso completo.</p>
          </template>
        </DhCard>
          <DhCard v-if="selectedTab === 'DOCUMENTACION' && itineraryCurrent?.canCompleteDocumentation" title="6. Finalización documental" padding="sm" class="min-w-0 2xl:col-span-2 order-last [&>header]:mb-3" subtitle="Requiere etapas de destino y documentos obligatorios registrados.">
            <DhButton label="Completar documentación" :disabled="workflowBusy || !departmentCanAdvance('DOCUMENTACION')" @click="openDocumentation" />
          </DhCard>
          <DhCard v-if="selectedTab === 'TRANSITO'" data-operations-tracking-card title="Estado operativo de Tránsito" padding="sm" class="min-w-0 order-[20] 2xl:col-span-2 [&>header]:mb-3">
            <template v-if="transitTrackingCurrent?.canEdit && !transitFormOpen" #actions>
              <DhButton :icon="Pencil" variant="secondary" size="sm" label="Modificar datos" :disabled="loading || transitBusy" @click="openTransitForm" />
            </template>
            <div v-if="directOriginTracking" class="mb-3 space-y-1 text-sm">
              <p class="text-[var(--dh-text-muted)]">Gestionado por el mismo equipo y operativo de Origen, sin reasignación.</p>
              <p class="font-semibold">{{ currentStage?.teamName || 'Equipo por asignar' }} · {{ responsibleName(currentStage?.assignedUserId) }}</p>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs text-[var(--dh-text-muted)]">Estado de la etapa</p>
                <p class="font-semibold">{{ statusLabel(transitHandoffStageStatus || currentStage?.status) }}</p>
              </div>
              <div v-for="leg in transitOwnedLegs" :key="leg.id">
                <p class="text-xs text-[var(--dh-text-muted)]">Tramo {{ leg.sequence }}</p>
                <DhBadge :variant="leg.actualArrivalAtUtc ? 'success' : 'primary'">{{ leg.actualArrivalAtUtc ? (leg.transportCode === 'AIR' ? 'Aterrizaje confirmado' : leg.transportCode === 'MARITIME' ? 'Arribo confirmado' : 'Llegada confirmada') : leg.actualDepartureAtUtc ? 'En tránsito' : 'Pendiente de salida real' }}</DhBadge>
              </div>
              <DhBadge variant="neutral">{{ transitTrackingCurrent?.canEdit ? 'Editable según permisos' : 'Solo lectura' }}</DhBadge>
            </div>
            <template v-if="transitTrackingCurrent">
              <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><p class="text-xs text-[var(--dh-text-muted)]">{{ directOriginTracking ? 'Estado del transporte' : 'Estado específico de Tránsito' }}</p><p class="font-semibold">{{ transitTrackingCurrent.arrivalAt ? (transitTrackingCurrent.transport === 'AIR' ? 'Aterrizaje confirmado' : transitTrackingCurrent.transport === 'MARITIME' ? 'Arribo confirmado' : 'Llegada confirmada') : transitLatest ? transitStateLabel(transitLatest.status) : transitTrackingCurrent.departureAt ? 'En tránsito' : 'Pendiente de salida' }}</p></div>
                <div v-if="!transitTrackingCurrent.hasLegs && originRouteBase.transportType === 'AIR'">
                  <p class="text-xs text-[var(--dh-text-muted)]">Aerolínea</p><p class="font-semibold">{{ originRouteBase.airline || 'Por confirmar' }}</p>
                </div>
                <div v-if="!transitTrackingCurrent.hasLegs && originAirProfile && openingData.flight">
                  <p class="text-xs text-[var(--dh-text-muted)]">Número de vuelo</p><p class="font-semibold">{{ openingData.flight }}</p>
                </div>
                <div v-if="!transitTrackingCurrent.hasLegs && originAirProfile && openingData.airConnectionAirportName">
                  <p class="text-xs text-[var(--dh-text-muted)]">Aeropuerto de conexión</p><p class="font-semibold">{{ openingData.airConnectionAirportName }}</p>
                </div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Salida real · Origen</p><p class="font-semibold">{{ dateLabel(transitTrackingCurrent.departureAt) }}</p></div>
                <div v-if="!transitTrackingCurrent.hasLegs"><p class="text-xs text-[var(--dh-text-muted)]">{{ directOriginTracking ? 'ETA revisada · equipo responsable' : 'ETA revisada · Tránsito' }}</p><p class="font-semibold">{{ transitTrackingCurrent.legacyEta ? dateLabel(transitTrackingCurrent.legacyEta) : openingField('eta', openingData) || 'Por confirmar' }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Última ubicación</p><p class="font-semibold">{{ transitLatestLocation || 'Por confirmar' }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Último seguimiento</p><p class="font-semibold">{{ dateLabel(transitLatest?.occurredAt) }}</p></div>
                <div><p class="text-xs text-[var(--dh-text-muted)]">Próxima actualización</p><p class="font-semibold">{{ dateLabel(transitLatest?.nextUpdateAt) }}</p></div>
              </div>
            </template>

            <div v-if="transitForm" data-transit-inline-editor class="space-y-3">
                 <p class="text-sm font-semibold">{{ directOriginTracking ? 'Actualizar ETA y estado del transporte' : 'Editar datos de Tránsito' }}</p>
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <DhSelect v-model="transitForm.status" label="Estado operativo" :options="transitStatusOptions" :disabled="transitBusy || transitFormStale" />
                  <DhSelect v-model="transitForm.kind" label="Tipo de seguimiento" :options="transitEventOptions" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.location"  :label="transitRoutineUpdate ? 'Última ubicación (opcional)' : 'Última ubicación / punto de control'" :maxlength="250" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.occurred" type="datetime-local" label="Fecha y hora del seguimiento (local)" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.next" type="datetime-local" label="Próxima actualización (local)" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-if="!transitTrackingCurrent?.hasLegs" v-model="transitForm.eta" type="datetime-local" label="ETA revisada (local)" :disabled="transitBusy || transitFormStale" />
                  <DhInput v-model="transitForm.reference" label="Referencia, frontera, conexión o documento" :maxlength="250" :disabled="transitBusy || transitFormStale" />
                </div>
                <DhTextarea v-model="transitForm.detail" :label="transitForm.kind === 'VEHICLE_CHANGE' ? 'Datos del nuevo conductor/equipo y motivo' : transitForm.kind === 'BORDER' ? 'Resultado del cruce e incidencias' : transitRoutineUpdate ? 'Observaciones (opcional)' : 'Observaciones, resultado y evidencia'" :rows="3" :disabled="transitBusy || transitFormStale" />
                <p class="text-xs text-[var(--dh-text-muted)]">Cada actualización se registra en el historial. Las fechas utilizan la zona horaria de tu dispositivo.</p>
                <p v-if="!transitPayload && !transitFormStale" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ !transitRoutineUpdate && !transitForm.location.trim() ? 'Indica la última ubicación o punto de control.' : !transitRoutineUpdate && !transitForm.detail.trim() ? 'Indica las observaciones o el resultado del seguimiento.' : 'Revisa los límites de texto, el estado y las fechas antes de guardar.' }}</p>
              <p v-if="transitFormStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">Cambió el seguimiento vigente. El borrador sigue disponible para revisar tus datos.</p>
              <p v-if="transitFormError" role="alert" class="text-sm">{{ transitFormError }}</p>
              <div class="sticky bottom-0 z-20 flex flex-wrap justify-end gap-2 bg-[var(--dh-card-solid,var(--dh-card))] p-2">
                <DhButton variant="secondary" label="Cancelar" :disabled="transitBusy" @click="closeTransitForm" />
                <DhButton :icon="Save" label="Guardar cambios" :loading="transitBusy" :disabled="transitFormStale || (!transitPayload)" @click="submitTransitForm" />
              </div>
            </div>
            <p v-if="transitTrackingError" role="alert" class="text-sm">{{ transitTrackingError }}</p>
          </DhCard>
          <DhCard v-if="selectedTab !== 'DOCUMENTACION' && (selectedTab !== 'COORDINACION_ORIGEN' || currentMilestones.length)"  title="Hitos y seguimiento" data-operations-milestones :class="selectedTab === 'TRANSITO' ? 'min-w-0 order-[30] 2xl:col-span-2' : originBento ? 'order-[92] 2xl:col-span-2' : undefined" subtitle="Fechas reales y planificadas registradas en Operations.">
            <template v-if="selectedTab === 'TRANSITO'">
              <div v-for="observation in transitHistory" :key="observation.requestId" class="mb-2 rounded-xl bg-[var(--dh-input)] p-3">
                <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-sm font-bold">{{ transitEventLabel(observation.kind) }} · {{ observation.location }}</p><DhBadge variant="neutral">{{ transitStateLabel(observation.status) }}</DhBadge></div>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ dateLabel(observation.occurredAt) }}</p>
                <p class="mt-1 whitespace-pre-wrap break-words text-sm">{{ observation.detail }}</p>
                <p v-if="observation.reference" class="text-xs text-[var(--dh-text-muted)]">Referencia: {{ observation.reference }}</p>
              </div>
            </template>
            <div v-for="milestone in currentMilestones" :key="milestone.id" class="mb-2 rounded-xl bg-[var(--dh-input)] p-3">
              <p class="text-sm font-bold">{{ milestone.title }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">{{ statusLabel(milestone.status) }} · {{ dateLabel(milestone.actualAtUtc || milestone.plannedAtUtc) }}</p>
            </div>
            <p v-if="!currentMilestones.length && (selectedTab !== 'TRANSITO' || !transitHistory.length)" class="text-sm text-[var(--dh-text-muted)]">Todavía no hay hitos registrados para esta etapa.</p>
          </DhCard>
          <DhCard v-if="selectedTab === 'TRANSITO'" data-transit-communications-card title="Documentación y comunicaciones" padding="sm" class="min-w-0 order-[40] 2xl:col-span-2 [&>header]:mb-3" subtitle="Consulta documentos y comunicaciones. El aviso de arribo es opcional y no impide transferir a Destino.">
            <div class="flex flex-wrap gap-2">
              <DhButton v-if="['EDITABLE','READ_ONLY'].includes(level('DOCUMENTACION'))" size="sm" variant="secondary" label="Consultar documentos" @click="selectCaseTab('DOCUMENTACION')" />
              <DhButton v-if="canOpenTransitNotice && canGenerateCaseDocuments && generationOptions.some(x => x.value === 'ARRIVAL_NOTICE')" size="sm" label="Generar aviso de arribo" @click="openTransitNotice('generate')" />
              <DhButton v-if="canOpenTransitNotice && documentTypeOptions.some(x => x.value === 'ARRIVAL_NOTICE')" size="sm" variant="secondary" label="Registrar aviso de arribo" @click="openTransitNotice('upload')" />
              <DhButton v-if="customerHistory?.canSend && level('TRANSITO') === 'EDITABLE'" size="sm" label="Notificar al cliente" @click="openCustomerNotification" />
            </div>
            <p v-if="customerError && !customerDialog" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ customerError }}</p>
            <p v-if="customerSuccess" role="status" class="text-sm">{{ customerSuccess }}</p>
            <p v-if="!customerHistory" class="text-sm text-[var(--dh-text-muted)]">Historial no disponible para este perfil.</p>
            <p v-else-if="!customerNotificationRows.length" class="text-sm text-[var(--dh-text-muted)]">No hay notificaciones de estado registradas.</p>
            <div v-for="item in customerNotificationRows" :key="item.id" class="border-b border-[var(--dh-border)] py-2">
              <p class="text-sm font-semibold">{{ item.statusLabel }}</p><p class="text-xs text-[var(--dh-text-muted)]">Solicitud: {{ dateLabel(item.createdAtUtc) }}</p>
              <div v-for="recipient in item.recipients" :key="recipient.id" class="flex flex-wrap items-center gap-2 py-1"><span class="break-all text-xs">{{ recipient.displayName || recipient.address }}</span><DhBadge :variant="recipient.delivered ? 'success' : 'neutral'">{{ recipient.status }}</DhBadge><span class="text-xs text-[var(--dh-text-muted)]">{{ recipient.date ? dateLabel(recipient.date) : 'Envío no confirmado' }}</span></div>
            </div>
          </DhCard>
          <DhCard v-if="selectedTab === 'TRANSITO' && !selectedRoutingId" data-transit-arrival-card title="Cierre de Tránsito y transferencia" class="min-w-0 order-[95] 2xl:col-span-2 [&>header]:mb-3" subtitle="Acción operativa independiente del itinerario. Confirma el arribo y entrega el trámite al equipo responsable." padding="sm">
            <div v-if="!activeRouting && !directOriginTracking" class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <DhBadge :variant="transitHandoffDone ? 'success' : 'neutral'">{{ transitHandoffDone ? 'Transferencia completada' : 'Transferencia pendiente' }}</DhBadge>
              <DhButton v-if="transitHandoffDone && hasAuthorizedDestination" :label="transitHandoffPanama ? 'Ir a gestión de Panamá' : 'Ir a Destino'" @click="selectCaseTab('DESTINO')" />
              <DhButton v-else-if="!transitHandoffDone && transitTrackingCurrent" :label="transitHandoffLabel" :disabled="!transitHandoffReady || transitBusy || transitFormOpen" @click="openTransitHandoff" />
            </div>
            <template v-if="transitTrackingCurrent">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><p class="text-xs text-[var(--dh-text-muted)]">Llegada real</p><p class="font-semibold">{{ dateLabel(transitTrackingCurrent.arrivalAt) }}</p></div>
                <div v-if="transitTrackingCurrent.departureAt && transitTrackingCurrent.arrivalAt"><p class="text-xs text-[var(--dh-text-muted)]">Tiempo de tránsito real</p><p class="font-semibold">{{ new Intl.NumberFormat('es-CR',{maximumFractionDigits:2}).format((Date.parse(transitTrackingCurrent.arrivalAt)-Date.parse(transitTrackingCurrent.departureAt))/86400000) }} días</p></div>
            </div>
              <div v-if="!transitFormOpen" class="mt-3 flex flex-wrap gap-2">
                <DhButton v-if="transitTrackingCurrent.canEdit && !transitTrackingCurrent.hasLegs && !transitTrackingCurrent.arrivalAt" :disabled="!transitTrackingCurrent.canConfirmArrival || transitBusy" :icon="Check" :label="transitArrivalLabel(transitTrackingCurrent.transport)" @click="openTransitArrival" />
                <DhButton v-for="leg in transitOwnedLegs.filter(leg => leg.canConfirmActuals && !!leg.actualDepartureAtUtc && !leg.actualArrivalAtUtc && !transitTrackingCurrent?.arrivalAt)" :key="'arrival-action-' + leg.id" variant="secondary" :disabled="workflowBusy || !workflowActualScope || (!!leg.checklistHandoffRequired && !stageCanAdvance(leg.transitStageId))" :label="transitArrivalLabel(leg.transportCode) + ' · tramo ' + leg.sequence" @click="openActual(leg)" />
              </div>
              <p v-if="transitTrackingCurrent.hasLegs && !transitTrackingCurrent.arrivalAt" class="mt-2 text-sm text-[var(--dh-text-muted)]">La transferencia final se habilita al confirmar la llegada al último destino. Las gestiones intermedias se realizan en Destino tras el arribo de cada tramo correspondiente.</p>
              <p v-if="transitTrackingCurrent.arrivalAt && !transitHandoffDone && !transitHandoffReady && !transitTrackingCurrent.canHandoff && !directOriginTracking" class="mt-2 text-sm text-[var(--dh-text-muted)]">La llegada está registrada, pero el servidor todavía no habilita la transferencia. Verifica asignación, permisos y destino. <DhButton size="sm" variant="secondary" label="Actualizar estado" @click="load(true)" /></p>
              <p v-if="transitTrackingCurrent.panamaHandoffPending" class="mt-2 text-sm text-[var(--dh-text-muted)]">Arribo a Panamá registrado; la transferencia administrativa sigue pendiente. {{ transitTrackingCurrent.canHandoff ? 'Confirma la transferencia para que Panamá continúe la operación.' : 'El equipo autorizado debe confirmar la transferencia.' }}</p>
              <p v-else-if="transitTrackingCurrent.canHandoff && !stageCanAdvance(transitTrackingCurrent.stageId)" class="mt-2 text-sm text-[var(--dh-text-muted)]">Llegada registrada. Completa los requisitos pendientes para transferir a Destino.</p>
              <p v-if="transitTrackingCurrent.canEdit && !transitTrackingCurrent.hasLegs && !transitTrackingCurrent.canConfirmArrival && !transitTrackingCurrent.arrivalAt" class="mt-2 text-sm text-[var(--dh-text-muted)]">Para confirmar la llegada se necesita la salida real de Origen y una ruta directa verificada, o un itinerario por tramos.</p>
            </template>
            <p v-else role="status" class="text-sm text-[var(--dh-text-muted)]">{{ transitTrackingError || 'No hay una versión vigente del seguimiento disponible para confirmar el arribo. Verifica la asignación y permisos de Tránsito.' }}</p>
            <div v-if="transitArrivalForm" data-transit-arrival-editor class="mt-4 space-y-3 border-t border-[var(--dh-border)] pt-3">
              <template v-if="transitArrivalForm">
                <p class="text-sm font-semibold">{{ transitArrivalLabel(transitTrackingCurrent?.transport) }}</p>
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <DhInput v-model="transitArrivalForm.actualAt" type="datetime-local" label="Fecha y hora real (local)" :disabled="transitBusy || transitFormStale" />
                  <div class="lg:col-span-2"><DhTextarea v-model="transitArrivalForm.evidence" label="Evidencia y observaciones de llegada" :rows="3" :disabled="transitBusy || transitFormStale" /></div>
                </div>
                <p class="text-xs text-[var(--dh-text-muted)]">La llegada se registra como un hecho real; la transferencia exige completar el checklist.</p>
                <p v-if="!transitArrivalValid && !transitFormStale" role="status" class="text-sm text-[var(--dh-text-muted)]">Indica una fecha real válida posterior o igual a la salida y evidencia de 10 a 2000 caracteres.</p>
              </template>
              <p v-if="transitFormStale" role="alert" class="text-sm text-[var(--dh-text-muted)]">Cambió el seguimiento vigente. El borrador sigue disponible para revisar tus datos.</p>
              <p v-if="transitFormError" role="alert" class="text-sm">{{ transitFormError }}</p>
              <div class="sticky bottom-0 z-20 flex flex-wrap justify-end gap-2 bg-[var(--dh-card-solid,var(--dh-card))] p-2">
                <DhButton variant="secondary" label="Cancelar" :disabled="transitBusy" @click="closeTransitForm" />
                <DhButton :icon="Save" label="Confirmar y guardar" :loading="transitBusy" :disabled="transitFormStale || !transitArrivalValid" @click="submitTransitForm" />
              </div>
            </div>
          </DhCard>
        </div>
        <div v-if="selectedTab !== 'DOCUMENTACION'" :class="originBento || selectedTab === 'TRANSITO' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'contents' : 'min-w-0 space-y-4'">

          <DhCard v-if="originBento" title="Validación comercial" padding="compact" class="min-w-0 order-[90]">
            <DhBadge :variant="comparison?.commercialReady === true ? 'success' : 'warning'">{{ comparison?.commercialReady === true ? 'Conciliada' : 'Pendiente de verificar' }}</DhBadge>
            <DhButton v-if="level('QUO') === 'EDITABLE' || level('QUO') === 'READ_ONLY'" class="mt-2" size="sm" variant="secondary" label="Consultar QUO" @click="selectCaseTab('QUO')" />
          </DhCard>
          <DhCard v-if="originBento && origin" :title="originMaritimeBento ? 'Confirmación de salida y zarpe' : 'Confirmación de salida'" padding="sm" class="min-w-0 order-[94] 2xl:col-span-2" subtitle="Registra la fecha real de salida, no la estimada.">
            <div v-if="origin.progress?.actualDepartureAtUtc" class="space-y-2">
              <DhBadge variant="success">{{ originMaritimeBento ? 'Zarpe confirmado' : 'Salida confirmada' }}</DhBadge>
              <p class="text-sm font-semibold">{{ originCutoffLocal(origin.progress.actualDepartureAtUtc).slice(0,10).split('-').reverse().join('/') }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">La salida fue confirmada por el operativo. El equipo responsable se determina según la ruta.</p>
            </div>
            <div v-else-if="canRecordOriginDeparture" class="space-y-3">
              <div class="grid gap-3 sm:grid-cols-2">
                <DhInput v-model="originDepartureDate" type="date" :label="'Fecha real de ' + originDepartureLabel" :disabled="originDepartureBusy" />
              </div>
              <p class="text-xs text-[var(--dh-text-muted)]">Al confirmar la fecha se registra la salida real. No se requiere adjuntar evidencia.</p>
              <p v-if="originPlanningDirty || weightDirty" class="text-xs text-[var(--dh-text-muted)]">Guarda los cambios de planificación antes de confirmar.</p>
              <p v-if="originDepartureError" role="alert" class="text-sm">{{ originDepartureError }}</p>
              <div class="flex justify-end"><DhButton :icon="originMaritimeBento ? Ship : originAirBento ? Plane : Truck" :label="originMaritimeBento ? 'Confirmar zarpe' : 'Confirmar salida'" :loading="originDepartureBusy" :disabled="!originDepartureCanSubmit" @click="confirmOriginDeparture" /></div>
            </div>
            <p v-else class="text-sm text-[var(--dh-text-muted)]">La confirmación corresponde al equipo de Origen autorizado.</p>
          </DhCard>
          <DhCard v-if="originBento && origin" title="Transferencia operativa" class="order-[99] min-w-0 2xl:col-span-2" padding="sm">
            <DhBadge :variant="origin.stage.status === 'COMPLETED' ? 'success' : 'neutral'">{{ origin.stage.status === 'COMPLETED' ? 'Origen completado' : origin.progress?.actualDepartureAtUtc ? 'Salida confirmada · transferencia pendiente' : 'Pendiente de confirmar salida' }}</DhBadge>
            <p class="mt-2 text-sm text-[var(--dh-text-muted)]">La ruta operativa determina el equipo que recibe el trámite tras validar la salida y los requisitos aplicables.{{ origin.commercialBlockingEnabled === false ? '' : ' La transferencia requiere conciliar la QUO aceptada.' }}</p>
          </DhCard>
          <DhCard v-if="selectedTab === 'COORDINACION_ORIGEN' && currentStage && carrierStatus && originCarrierApplicable(originRouteBase, originDetailsBase.values.consolidationType)" title="Integración de naviera" :class="originBento ? 'min-w-0 order-[86] 2xl:col-span-2 [&>header]:mb-3' : undefined" subtitle="Estado de disponibilidad; no sustituye la coordinación manual.">
            <div class="space-y-2" aria-live="polite">
              <DhBadge :variant="carrierStatus.variant">{{ carrierStatus.label }}</DhBadge>
              <p class="text-sm text-[var(--dh-text-muted)]">{{ carrierStatus.detail }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">Última sincronización exitosa: sin registro verificado.</p>
            </div>
          </DhCard>
          <DhCard v-if="selectedTab === 'COORDINACION_ORIGEN' && currentStage && (originProfileCurrent || originProfileError) && (!originBento || originProfileError || originProfileCurrent?.profile.isProvisional || originProfileCurrent?.profile.code === 'UNRESOLVED')" title="Perfil operativo" :class="originBento ? 'order-[91] 2xl:col-span-2 [&>header]:mb-3' : undefined" padding="sm">
            <div v-if="originProfileCurrent" class="space-y-2">
              <div class="flex flex-wrap gap-2"><DhBadge variant="neutral">{{ originProfileCurrent.profile.code === 'UNRESOLVED' ? 'Perfil pendiente' : originProfileCurrent.profile.code }}</DhBadge><DhBadge v-if="originProfileCurrent.profile.isUnitedStates" variant="neutral">Estados Unidos</DhBadge><DhBadge v-if="originProfileCurrent.profile.isProvisional" variant="neutral">Perfil provisional</DhBadge></div>
            </div>
            <p v-else class="text-sm text-[var(--dh-text-muted)]">No fue posible consultar el perfil. La planificación existente sigue disponible.</p>
          </DhCard>

          <DhCard v-if="selectedTab !== 'COORDINACION_ORIGEN'" title="Acceso y responsabilidad" :class="selectedTab === 'TRANSITO' || selectedTab === 'FINANZAS' ? 'min-w-0 order-[96] 2xl:col-span-2 [&>header]:mb-3' : undefined">
            <p class="text-sm text-[var(--dh-text-soft)]">
              {{ level(selectedTab) === 'EDITABLE' ? 'El backend ha autorizado acciones de esta etapa para tu equipo. Las modificaciones disponibles dependen del permiso específico de cada operación.' : 'Puedes consultar esta etapa, pero no modificarla con los permisos actuales.' }}
            </p>
          </DhCard>
        </div>
      </div>
          <div v-if="['APERTURAS','DOCUMENTACION','TRANSITO','DESTINO','FINANZAS'].includes(selectedTab)" class="contents">


          <DhCard v-if="selectedTab !== 'DESTINO' || canPreviewDestination || hasAuthorizedDestination" data-transit-reference-card :title="originItineraryTitle + ' · Origen'" class="min-w-0 order-[5] 2xl:col-span-2 [&>header]:mb-3" padding="sm">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="field in (roadDocumentApplicable ? [{label:'ETD',key:'etm'},{label:'ETA',key:'eta'},{label:'Referencia histórica de Carta de Porte',key:'cartaPorteReference'}] : originAirProfile ? [{label:'ETD',key:'etm'},{label:'ETA',key:'eta'},{label:'Booking',key:'bookingNumber'},{label:'MAWB',key:'mawb'},{label:'HAWB',key:'hawb'}] : !originMaritimeProfile ? [{label:'ETD',key:'etm'},{label:'ETA',key:'eta'}] : [{label:'ETD · Origen',key:'etm'},{label:'ETA · Origen',key:'eta'},{label:'Booking',key:'bookingNumber'},{label:'Buque',key:'departureVessel'},{label:'Viaje',key:'departureVoyage'},{label:'MBL',key:'mblNumber'},{label:'HBL',key:'hblNumber'}])" :key="field.key" class="min-w-0">
                <p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm font-semibold">{{ (['etm','eta'].includes(field.key) ? String(openingData[field.key] ?? '').slice(0, 10) : openingField(field.key, openingData)) || 'Por confirmar' }}</p>
              </div>
              <div v-if="(originMaritimeProfile || originLtlProfile) && (openingData.consolidationType || openingData.consolidationId || openingData.sharedItineraryId || openingData.consolidationReference || openingData.externalConsolidationReference)" class="min-w-0">
                <p class="text-xs text-[var(--dh-text-muted)]">Consolidado del expediente · Origen</p>
                <p class="break-words text-sm font-semibold">{{ openingData.consolidationType === 'EXTERNAL' ? (readable(openingData.externalConsolidationReference) || 'Por confirmar') : ([openingData.consolidationNumber, readable(openingData.consolidationReference)].filter(Boolean).join(' · ') || 'Por confirmar') }}</p>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ openingData.consolidationType === 'EXTERNAL' ? 'Externo' : openingData.consolidationType === 'OWN' || openingData.consolidationId || openingData.sharedItineraryId ? 'Propio' : 'Tipo por confirmar' }} · Referencia general, no asignada a un tramo</p>
              </div>
              <div v-if="roadDocumentApplicable" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">Carta de Porte · Documentación</p><p class="break-words text-sm font-semibold">{{ sharedRoadReference?.cpNumber || 'Pendiente de preparación' }}</p><p v-if="sharedRoadReference?.cpNumber" class="text-xs text-[var(--dh-text-muted)]">Borrador, no emitida</p></div>
            </div>
          </DhCard>
          <DhCard v-if="roadDocumentApplicable && (selectedTab !== 'DESTINO' || canPreviewDestination || hasAuthorizedDestination)" data-transit-road-card title="Conductor y aduanas previstas" class="min-w-0 order-[6] 2xl:col-span-2 [&>header]:mb-3" padding="sm">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="key in (roadDocumentApplicable ? roadOriginFields : [])" :key="key" class="min-w-0"><p class="text-xs text-[var(--dh-text-muted)]">{{ roadOcrLabels[key] }} · Origen</p><p class="break-words text-sm font-semibold">{{ (key === 'trailerPlate' && originFtlProfile ? roadTrailerReferences : readable(openingData[key])) || 'Por confirmar' }}</p></div>
            </div>
          </DhCard>

          </div>
<div id="operations-document-registry" :class="selectedTab === 'DOCUMENTACION' ? 'min-w-0 order-first 2xl:col-span-2' : 'order-[85] 2xl:col-span-2'"></div>
                  <template v-if="selectedTab === 'DESTINO'">
          <DhCard v-for="section in destinationCommonRows.filter(row=>row.canEdit && !commonEditing(row))" :key="'closure:'+commonIdentity(section)" data-destination-close-card :title="'Cierre de Destino · ' + destinationCountryName(section.scope.country)" padding="sm" class="min-w-0 order-[95] 2xl:col-span-2 [&>header]:mb-3">
            <details v-if="section.checks.some(c=>!c.complete && c.code!=='DES-12')" class="mt-2 text-sm text-[var(--dh-text-muted)]">
              <summary class="cursor-pointer">Requisitos pendientes según los datos guardados</summary>
              <ul class="mt-2 list-disc space-y-1 pl-5">
                <li v-for="check in section.checks.filter(c=>!c.complete && c.code!=='DES-12')" :key="check.code">{{ check.title }}</li>
              </ul>
            </details>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-2">
                <DhButton v-if="!section.progress.validated" label="Validar gestiones" variant="secondary" :disabled="!!commonDraft || !!destinationDraft || commonSaveBusy || destinationCommon?.caseVersion!==record.version" :loading="commonSaveBusy" @click="validateDestinationCommon(section)" />
                <DhButton v-if="!section.scope.legId && section.scope.key !== 'routing'" variant="secondary" :label="section.scope.kind==='LOCAL_EXPORT'?'Completar gestión local de exportación':'Completar Destino'" :disabled="!section.checks.every(c=>c.complete) || !stageCanAdvance(section.scope.stageId) || commonSaveBusy || !!commonDraft || !!destinationDraft || destinationCommon?.caseVersion!==record.version" @click="completeLegacyDestination(section)" />
                <DhButton v-if="section.scope.legId && authorizedDestinations.some(item=>item.legId===section.scope.legId && item.canComplete && !item.destinationCompleted) && canResolveDestinationProfiles" variant="secondary" label="Completar destino" :disabled="!!commonDraft || !!destinationDraft || workflowBusy || commonSaveBusy || !authorizedDestinations.some(item=>item.legId===section.scope.legId && destinationCanAdvance(item))" @click="openDestinationForCommon(section)" />
              </div>
            </div>
            <p v-if="commonSaveError && !commonDraft" role="alert" class="mt-2 text-sm">{{ commonSaveError }}</p>
          </DhCard>
        </template>
      <OperationsApertureValidationPanel
        v-if="selectedTab === 'APERTURAS' && hasAperturePanel" class="min-w-0 order-[5] 2xl:col-span-2"
        :case-id="record.id"
        :version="record.version"
        :approval-revision="openingApprovalRevision"
        :checklist-tasks="collaborationTasks"
        @updated="load(true)"
        @approved="onApertureApproved"
      />
          <div v-if="selectedRoutingStage" class="min-w-0 order-[94] 2xl:col-span-2">
            <DhCard v-for="stage in [selectedRoutingStage]" :key="stage.id" padding="compact" class="min-w-0" title="Etapa operativa" data-routing-stage>
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="font-bold break-words">{{ stage.sequence }}. {{ routingLabel(stage.kind) }} · {{ stage.plan.locationLabel }} ({{ stage.plan.country }})</h3>
                  <p class="text-sm text-[var(--dh-text-muted)]">{{ summaryDepartmentLabel(stage.department) }} · {{ stage.plan.transport }} {{ stage.plan.shipment || '' }}</p>
                  <p class="text-sm">Equipo: {{ stage.plan.teamName || stage.teamId || 'Pendiente de revisión' }}</p>
                  <p class="text-sm break-words">
                    Operativo: {{ stage.assigneeId ? (routing.state.names[stage.assigneeId] || stage.assigneeId) : 'Sin operativo asignado' }}
                  </p>
                  <p v-if="!stage.assigneeId && stage.assignmentPendingReason" class="text-sm break-words" role="status">
                    {{ routingAssignmentPendingMessage(stage.assignmentPendingReason) || 'Asignación pendiente.' }}
                  </p>
                  <p v-if="stage.startedAtUtc || stage.completedAtUtc" class="text-xs text-[var(--dh-text-muted)]">Inicio: {{ stage.startedAtUtc ? formatCaseLastUpdate(stage.startedAtUtc) : 'Pendiente' }} · Cierre: {{ stage.completedAtUtc ? formatCaseLastUpdate(stage.completedAtUtc) : 'Pendiente' }}</p>
                </div>
                <DhBadge :variant="operationsStageState(stage.state).variant">{{ operationsStageState(stage.state).label }}</DhBadge>
              </div>
              <p v-if="routing.state.error" role="alert" class="mt-2 text-sm">{{ routing.state.error }}</p>
              <p v-if="routing.state.execution?.requiresReview" class="mt-2 text-sm">Operations requiere revisar la ruta antes de registrar cambios.</p>
              <p v-else-if="stage.canEdit === false && ['READY', 'IN_PROGRESS'].includes(stage.state)" class="mt-2 text-sm">Tu acceso a esta etapa es de solo lectura.</p>
              <p v-if="stage.canAssign && stage.assignmentOptions === null" class="mt-2 text-sm">No se pudo verificar la autorización de los operativos.</p>
              <p v-else-if="stage.canAssign && stage.assignmentOptions?.length === 0" class="mt-2 text-sm">El equipo no tiene operativos elegibles disponibles.</p>
              <div class="mt-3 flex flex-wrap items-end gap-2">
                <div v-if="routing.canAct(stage,'ASSIGN') && routing.memberOptions(stage).length" class="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <DhSelect searchable label="Operativo disponible del equipo" :model-value="routing.state.assignee[stage.id] || ''" :options="routing.memberOptions(stage)" @update:model-value="routing.state.assignee[stage.id] = String($event || '')" />
                  <DhButton label="Asignar" size="sm" :disabled="!routing.state.assignee[stage.id]" @click="routing.command(stage,'ASSIGN')" />
                </div>
                <DhButton v-if="stage.canTransfer" :disabled="!routing.canAct(stage,'ADVANCE')" label="Transferir / finalizar etapa" :icon="Check" @click="routing.command(stage,'ADVANCE')" />
              </div>
            </DhCard>
          </div>
          <DhCard v-if="internalLogVisible" padding="compact" title="Bitácora interna" :icon="MessageSquareText" subtitle="Privado · no se envía al cliente" class="min-w-0 order-[91] 2xl:col-span-2">
            <DhSelect v-if="noteOptions.length > 1" :model-value="selectedNoteStage" :options="noteOptions" label="Etapa y equipo propietario" :disabled="collaborationBusy" @update:model-value="updateNoteTeam" />
            <div v-if="canCreateLogNote" class="mb-3 space-y-2">
              <DhTextarea :model-value="teamNote" label="Nueva anotación" :rows="8" :disabled="collaborationBusy" @update:model-value="updateNoteBody" />
              <p v-if="noteDraftError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ noteDraftError }}</p>
              <p v-else-if="teamNote.trim()" class="text-xs text-[var(--dh-text-muted)]">Borrador de esta sesión · aún no registrado.</p>
              <DhButton :icon="Plus" label="Registrar anotación" :loading="collaborationBusy" :disabled="!selectedNoteTeam || !teamNote.trim()" @click="saveTeamNote" />
            </div>
            <p v-if="collaborationError" role="alert" class="text-sm">{{ collaborationError }}</p>
            <DhCard padding="sm" title="Historial de anotaciones internas">
              <div v-for="note in orderedLogNotes" :key="note.id" class="border-b border-[var(--dh-border)] py-3">
                <p class="text-xs font-semibold">{{ note.ownerTeamName || collabTeam(note.ownerTeamId) }}{{ !note.caseStageId ? " · Histórico sin etapa" : "" }}</p>
                <p class="whitespace-pre-wrap break-words text-sm">{{ note.body }}</p>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ collabName(note.createdBy) }} · {{ dateLabel(note.createdAtUtc) }}</p>
                <div v-for="attachment in note.attachments" :key="attachment.id" class="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span class="break-all text-xs">{{ attachment.fileName }} · {{ collabName(attachment.uploadedBy) }} · {{ dateLabel(attachment.uploadedAtUtc) }}</span>
                  <DhButton size="sm" variant="secondary" label="Descargar" :disabled="!collaboration?.attachmentsEnabled" @click="downloadNoteAttachment(note,attachment)" />
                </div>
                <DhButton v-if="note.ownerTeamId && note.canAttach === true && collaboration?.writable && collaboration.attachmentsEnabled && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.collaborationCreateAttachment)" class="mt-2" variant="secondary" size="sm" label="Adjuntar documentos" @click="openAttachments(note)" />
              </div>
              <p v-if="!orderedLogNotes.length" class="text-sm text-[var(--dh-text-muted)]">Sin anotaciones internas registradas.</p>
            </DhCard>
          </DhCard>
        </OperationsStageTimeline>
      </div>
        <DhButton v-if="(['COORDINACION_ORIGEN','TRANSITO','DESTINO'].includes(selectedTab) && showDepartmentChecklist) || (selectedTab === 'FINANZAS' && showDepartmentChecklist)" class="w-full xl:hidden" size="sm" variant="secondary" :icon="ClipboardList" label="Ver checklist del equipo" @click="scrollToDepartmentChecklist" />
      </div>
      <Teleport v-if="selectedTab === 'DOCUMENTACION' || (['APERTURAS','COORDINACION_ORIGEN','TRANSITO','DESTINO','FINANZAS'].includes(selectedTab) && (protectedDocuments?.enabled || protectedDocumentsError)) || (selectedTab === 'RESUMEN' && summaryDetail === 'documentos')" :to="selectedTab === 'RESUMEN' ? '#summary-document-registry' : '#operations-document-registry'" defer>
<DhCard v-show="['DOCUMENTACION','DESTINO','RESUMEN'].includes(selectedTab) || ['APERTURAS','FINANZAS'].includes(selectedTab) || selectedTab === 'TRANSITO' || selectedTab === 'COORDINACION_ORIGEN' || originBento || protectedDocumentsError || registryHasRows || canUploadCaseDocuments || documentAction || previewFile || protectedDownloadError" data-unified-document-registry title="Documentación" padding="sm" class="min-w-0 [&>header]:mb-3">
            <template #actions>
              <DhButton v-if="protectedDocuments?.enabled" :icon="History" size="sm" variant="secondary" label="Datos documentales" @click="cargoDocumentOpen = true" />
              <DhButton v-if="canInspectGeneration" :icon="FilePlus" size="sm" variant="secondary" label="Generar documento" :disabled="documentUploadBusy || !!documentUploadPending || !!documentUploadFiles.length" @click="openDocumentAction('generate')" />
              <DhButton v-if="canUploadCaseDocuments" :icon="Upload" size="sm" :label="documentUploadPending || documentUploadFiles.length ? 'Continuar carga' : 'Subir documento'" :disabled="documentUploadBusy || documentGenerateBusy || (originBento && (originPlanningDirty || originPlanningSaving))" @click="openDocumentAction('upload')" />
            </template>
            <div class="mb-3 space-y-2">
              <p v-if="documentUploadMessage" role="status" class="text-sm">{{ documentUploadMessage }}</p>
              <div class="grid gap-2 sm:grid-cols-2">
                <DhInput v-model="documentSearch" label="Buscar documentos" placeholder="Archivo, tipo, área o usuario" />
                <DhSelect v-model="documentTypeFilter" label="Tipo" :options="documentFilterOptions" searchable />
              </div>
            </div>
            <DhModal :open="documentAction === 'upload'" title="Subir documentos al trámite" size="lg" surface="solid" @close="closeDocumentAction">
              <div class="space-y-3">
              <div v-if="!documentUploadPending" class="grid gap-3 sm:grid-cols-2">
                <DhSelect v-model="documentUploadOwner" label="Área" :options="documentOwnerOptions" searchable :disabled="documentUploadBusy || !!documentUploadPending || !!documentUploadTarget" />
                <DhSelect v-model="documentUploadType" label="Tipo predeterminado" :options="documentTypeOptions" searchable :disabled="documentUploadBusy || !!documentUploadPending || !!documentUploadTarget" />
              </div>
              <div v-if="documentUploadPending" class="space-y-2 rounded-lg border border-[var(--dh-border)] p-3 text-sm">
                <p class="break-words">{{ documentUploadPending.fileName || 'Archivo recuperado' }} · Carga completada, registro pendiente</p>
                <p>{{ operationalDepartmentLabel(documentUploadPending.documentDepartmentCode) }} · {{ documentLabel(documentUploadPending.documentTypeCode) }}</p>
                <p v-if="documentUploadPending.comment" class="whitespace-pre-wrap break-words">{{ documentUploadPending.comment }}</p>
                <DhSelect v-if="documentUploadPending.needsFamily" label="Documento maestro" :model-value="documentUploadPending.masterDocumentId || documentUploadPending.documentId || ''" :options="pendingDocumentFamilies" searchable
                  :disabled="documentUploadBusy" @update:model-value="selectPendingDocumentFamily(String($event || ''))" />
                <p v-if="!documentUploadPending.needsFamily && pendingDocumentFamily" class="break-words">
                  {{ pendingDocumentFamily.label }} · Siguiente versión prevista: V{{ pendingDocumentFamily.next }}
                </p>
                <p v-if="documentUploadPending.needsFamily && !pendingDocumentFamilies.length">No hay documentos vigentes de este tipo y área disponibles para actualizar.</p>
                <DhButton size="sm" variant="ghost" label="Descartar registro pendiente" :disabled="documentUploadBusy" @click="discardPendingDocument" />
              </div>
              <DhDropZone v-else title="Arrastre los documentos aquí" :accept="documentAccept" :multiple="!documentUploadTarget" :disabled="documentUploadBusy || !!documentUploadPending" browse-label="Seleccionar archivos" @files="queueCaseDocuments" @rejected="documentUploadError = 'Formato no admitido.'" />
              <div v-for="(file,index) in (documentUploadPending ? [] : documentUploadFiles)" :key="index" class="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] text-sm">
                <div class="min-w-0"><span class="break-all">{{ file.name }} · {{ (file.size / 1024).toFixed(0) }} KB</span><p role="status" class="text-xs text-[var(--dh-text-muted)]">{{ documentFileProgress.get(file) || 'Pendiente' }}</p></div>
                <DhSelect :model-value="documentFileType(file)" label="Tipo de documento" :options="documentTypeOptions" searchable :disabled="documentUploadBusy || !!documentUploadPending || !!documentUploadTarget" @update:model-value="documentFileTypes.set(file, String($event || ''))" />
                <DhButton variant="secondary" size="sm" label="Quitar" :disabled="documentUploadBusy || !!documentUploadPending" @click="removeQueuedDocument(file)" />
                <DhSelect v-if="!documentUploadTarget" class="sm:col-span-3" label="Operación" :options="documentOperations"
                  :model-value="documentFileOperation(file)" :disabled="documentUploadBusy || !!documentUploadPending"
                  @update:model-value="documentFileOperations.set(file, $event === 'NEW_VERSION' ? 'NEW_VERSION' : 'NEW_DOCUMENT')" />
                <DhSelect v-if="!documentUploadTarget && documentFileOperation(file) === 'NEW_VERSION'" class="sm:col-span-3" label="Documento maestro"
                  :options="documentFamilies(documentFileType(file), documentUploadOwner, documentUploadOwnerStage)" searchable
                  :model-value="documentFileFamily(file)?.value || ''" :disabled="documentUploadBusy || !!documentUploadPending"
                  @update:model-value="documentFileFamilies.set(file, String($event || ''))" />
                <p v-if="documentFileFamily(file)" class="sm:col-span-3 break-words">Siguiente versión prevista: V{{ documentFileFamily(file)?.next }}</p>
                <p v-else-if="documentFileOperation(file) === 'NEW_VERSION' && documentUploadOwner && documentFileType(file) && !documentFamilies(documentFileType(file), documentUploadOwner, documentUploadOwnerStage).length" class="sm:col-span-3">No hay documentos vigentes de este tipo y área disponibles para actualizar.</p>
                <DhTextarea class="sm:col-span-3" :model-value="documentFileComments.get(file) || ''" label="Comentario individual (opcional)" placeholder="Si está vacío, se usa el comentario general" :rows="2" :disabled="documentUploadBusy || !!documentUploadPending" @update:model-value="documentFileComments.set(file, String($event || ''))" />
                <DhSelect v-if="documentFileType(file) === 'COMMERCIAL_INVOICE' && invoiceReferences.length > 1 && documentFileOperation(file) === 'NEW_DOCUMENT'" class="sm:col-span-2" label="Factura existente (opcional)" :options="invoiceReferences.map(value => ({ value, label: value }))" :model-value="invoiceReferences.includes(documentFileNumber(file)) ? documentFileNumber(file) : ''" :disabled="documentUploadBusy || !!documentUploadPending" @update:model-value="documentFileNumbers.set(file, String($event || ''))" />
                <DhInput v-if="requiredNumberField(file)" class="sm:col-span-2" :model-value="documentFileNumber(file)"  :label="documentFileType(file) === 'COMMERCIAL_INVOICE' ? 'Número de factura *' : 'Número del documento'" :maxlength="160" :disabled="documentUploadBusy || !!documentUploadPending || !!documentFileFamily(file)?.doc.documentNumber" @update:model-value="documentFileNumbers.set(file, String($event || ''))" />
                <DhSelect v-if="documentDefinition(documentFileType(file))?.classification === 'CHILD' && documentFileOperation(file) === 'NEW_DOCUMENT' && masterDocumentOptions.length" class="sm:col-span-2" :model-value="documentFileMaster(file)" label="Master vinculado" :options="masterDocumentOptions" :disabled="documentUploadBusy || !!documentUploadPending" @update:model-value="documentFileMasters.set(file, String($event || ''))" />
              </div>
              <p v-if="documentUploadBusy || documentUploadedNames.length" role="status" class="text-sm">{{ documentUploadCompleted }} de {{ documentUploadTotal }} archivos registrados</p>
              <ul v-if="documentUploadedNames.length" class="space-y-1 text-xs text-[var(--dh-text-muted)]"><li v-for="(name, index) in documentUploadedNames" :key="index" class="break-all">{{ name }} — Registrado</li></ul>
              <DhTextarea v-if="!documentUploadPending" v-model="documentUploadComment" label="Comentario general (opcional)" placeholder="Observaciones comunes a los documentos adjuntos" :rows="3" :error="documentCommentError" :disabled="documentUploadBusy || !!documentUploadPending" />
              <p v-if="documentUploadError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ documentUploadError }}</p>
              <p v-if="documentUploadMessage" role="status" class="text-sm">{{ documentUploadMessage }}</p>

              </div>
              <template #footer>
                <DhButton :icon="Plus" :label="documentUploadPending ? 'Reintentar registro' : 'Guardar documentos'" :loading="documentUploadBusy" :disabled="documentUploadFormInvalid" @click="uploadCaseDocuments" />
              </template>
            </DhModal>
            <DhModal :open="!!documentRemovalTarget || !!openingRemovalTarget" :title="documentRemovalMode === 'version' ? 'Eliminar versión' : openingRemovalTarget ? 'Eliminar documento de Aperturas' : 'Eliminar familia documental'" size="md" priority @close="!documentRemovalBusy && (documentRemovalTarget = null, openingRemovalTarget = null)">
              <p class="text-sm">{{ documentRemovalTarget?.fileName || openingRemovalTarget?.fileName }} · {{ documentRemovalTarget ? documentLabel(documentRemovalTarget.documentTypeCode) + ' · V' + documentRemovalTarget.versionNumber : openingRemovalTarget?.label }}. {{ documentRemovalMode === 'version' ? 'Se eliminará la versión seleccionada.' : openingRemovalTarget ? 'Se retirará la referencia del trámite.' : 'Se retirarán todas las versiones de esta familia.' }} Se conservará el historial.</p>
              <DhTextarea v-model="documentRemovalReason" label="Motivo de eliminación (opcional)" :rows="3" :disabled="documentRemovalBusy" />
              <p v-if="protectedDownloadError" role="alert" class="text-sm">{{ protectedDownloadError }}</p>
              <template #footer><DhButton variant="danger" label="Confirmar eliminación" :loading="documentRemovalBusy" :disabled="documentRemovalReason.trim().length > 500" @click="removeCaseDocument" /></template>
            </DhModal>
            <DhModal :open="!!documentHistoryTarget" title="Historial de versiones" size="xl" @close="documentHistoryTarget = null">
              <p v-if="documentHistoryTarget" class="mb-2 text-sm">{{ documentLabel(documentHistoryTarget.documentTypeCode) }} · {{ documentHistoryVersions.length }} versiones disponibles</p>
              <DhDataTable :sticky-actions="false" :columns="[{key:'versionNumber',label:'Versión'},{key:'fileName',label:'Documento'},{key:'uploadedByName',label:'Subido por'},{key:'uploadedAtUtc',label:'Fecha de carga'},{key:'actions',label:'Acciones'}]" :rows="documentHistoryVersions" empty-text="Sin versiones registradas." compact>
                <template #cell-versionNumber="{ row }">V{{ row.versionNumber }}<span v-if="isLatestDocumentVersion(row)"> · Actual</span></template>
                <template #cell-fileName="{ row }"><div>{{ row.fileName }}</div><div class="text-xs text-[var(--dh-text-muted)]">{{ row.sizeInBytes == null ? 'Tamaño no registrado' : (row.sizeInBytes / 1024).toFixed(1) + ' KB' }}</div><div v-if="row.comment" class="text-xs whitespace-pre-wrap break-words">{{ row.comment }}</div></template>
                <template #cell-uploadedByName="{ row }">{{ row.uploadedByName || 'No registrado' }}</template>
                <template #cell-uploadedAtUtc="{ row }">{{ formatCaseLastUpdate(row.uploadedAtUtc) }}</template>
                <template #cell-actions="{ row }">
                  <div class="flex items-center gap-1 whitespace-nowrap">
                    <DhButton :icon="Eye" size="sm" variant="ghost" title="Visualizar" aria-label="Visualizar" @click="documentHistoryTarget = null; previewProtectedDocument(row)" />
                    <DhButton :icon="Download" size="sm" variant="ghost" title="Descargar" aria-label="Descargar" :disabled="!!protectedDownloadBusy" @click="downloadProtectedDocument(row)" />
                    <DhButton v-if="canRemoveDocumentVersion(row)" size="sm" variant="ghost" :icon="Trash2" title="Eliminar versión" aria-label="Eliminar versión" @click="openDocumentRemoval(row,'version')" />
                  </div>
                </template>
              </DhDataTable>
              <DhButton v-if="documentHistoryTarget && canLinkMaster(documentHistoryTarget)" size="sm" variant="secondary" label="Vincular Master" @click="openMasterLink(documentHistoryTarget); documentHistoryTarget = null" />
              <div v-if="documentHistory.length" class="mt-3 space-y-2">
                <p class="text-sm font-semibold">Auditoría</p>
                <div v-for="(entry,index) in documentHistory" :key="index" class="border-b border-[var(--dh-border)] py-2 text-sm">
                  <p>{{ entry.action }} · {{ entry.actorName || 'No registrado' }} · {{ formatCaseLastUpdate(entry.occurredAtUtc) }}</p>
                  <p v-if="entry.reason">{{ entry.reason }}</p>
                  <p v-if="entry.comment" class="whitespace-pre-wrap break-words">{{ entry.comment }}</p>
                </div>
              </div>
            </DhModal>
            <DhModal :open="!!masterLinkTarget" title="Vincular Master" size="md" surface="solid" @close="!documentRemovalBusy && (masterLinkTarget = null)">
              <DhCheckbox v-if="masterLinkTarget?.canRemove" :model-value="masterLinkRemove" label="Desvincular" @update:model-value="masterLinkRemove = $event; masterLinkCaseId = ''" />
              <DhSelect v-model="masterLinkCaseId" label="Trámite vinculado" :options="masterLinkCaseOptions" searchable :disabled="documentRemovalBusy" />
              <p v-if="protectedDownloadError" role="alert" class="text-sm">{{ protectedDownloadError }}</p>
              <template #footer><DhButton :label="masterLinkRemove ? 'Desvincular' : 'Vincular'" :loading="documentRemovalBusy" :disabled="!masterLinkCaseId" @click="changeMasterLink" /></template>
            </DhModal>
            <DhModal :open="cargoDocumentOpen" title="Datos documentales de carga" size="xl" @close="closeCargoDocument">
              <div class="space-y-3">
                <DhSelect v-model="cargoDocumentKind" label="Documento" :options="cargoDocumentKinds" :disabled="cargoDocumentSaving" />
                <p v-if="cargoDocumentError" role="alert" class="text-sm">{{ cargoDocumentError }}</p>
                <p v-if="cargoDocumentBusy" role="status" class="text-sm">Consultando carga documental…</p>
                <template v-if="cargoDocumentProjection">
                  <div class="flex flex-wrap items-center gap-2">
                    <DhBadge variant="neutral">{{ cargoDocumentHistorical ? 'Versión ' + cargoDocumentHistorical.version : 'Datos actuales' }}</DhBadge>
                    <DhBadge variant="warning">Preparación · Sin emisión definitiva</DhBadge>
                    <DhButton v-if="cargoDocumentHistorical" label="Ver datos actuales" size="sm" variant="secondary" @click="cargoDocumentHistorical = null; cargoDocumentHistorySequence++" />
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                    <span>Bultos: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.packages) }}</span>
                    <span>Peso bruto: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.grossKg) }} KG</span>
                    <span>Peso neto: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.netKg) }} KG</span>
                    <span>Volumen: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.volumeCbm) }} CBM</span>
                    <span>Volumétrico: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.volumetricKg) }} KG</span>
                    <span>Cobrable: {{ formatCargoDocumentAmount(cargoDocumentProjection.totals.chargeableKg) }} KG</span>
                  </div>
                  <DhDataTable :sticky-actions="false" :columns="cargoDocumentColumns" :rows="cargoDocumentRows" empty-text="No hay líneas detalladas." compact />
                  <div v-if="cargoDocumentProjection.blockers.length" class="text-sm">
                    <DhBadge variant="warning">Datos incompletos para emisión</DhBadge>
                    <ul class="mt-1 list-inside list-disc"><li v-for="blocker in cargoDocumentProjection.blockers" :key="blocker">{{ blocker }}</li></ul>
                  </div>
                  <DhButton v-if="canUploadCaseDocuments && !cargoDocumentHistorical" label="Guardar versión de datos" :icon="Save" :loading="cargoDocumentSaving" :disabled="cargoDocumentBusy || cargoDocumentSaving" @click="captureCargoDocument" />
                  </template>
                <p v-else-if="cargoDocumentData" class="text-sm">No hay datos actuales autorizados para este alcance.</p>
                <DhDataTable :sticky-actions="false" v-if="cargoDocumentData" :columns="cargoDocumentHistoryColumns" :rows="cargoDocumentData.history" empty-text="Sin versiones preparadas." compact>
                    <template #cell-scopeKey="{ row }">{{ row.scopeKey.startsWith('case:') ? 'IDTRA' : row.scopeKey.split(':')[2] || 'Consolidado' }}</template>
                    <template #cell-createdAtUtc="{ row }">{{ formatCaseLastUpdate(row.createdAtUtc) }}</template>
                    <template #cell-templateVersion="{ row }">{{ row.templateVersion ?? 'Sin plantilla' }}</template>
                    <template #cell-potentiallyOutdated="{ row }"><DhBadge :variant="row.potentiallyOutdated ? 'warning' : 'success'">{{ row.potentiallyOutdated ? 'Posiblemente desactualizada' : 'Coincide' }}</DhBadge></template>
                    <template #cell-actions="{ row }"><DhButton label="Ver" size="sm" variant="ghost" :icon="Eye" @click="viewCargoDocumentSnapshot(row.id)" /></template>
                  </DhDataTable>
              </div>
            </DhModal>
            <DhModal :open="documentAction === 'generate'" title="Generación documental" size="lg" surface="solid" @close="closeDocumentAction">
              <div v-for="item in systemGenerationCatalog" :key="item.code" class="flex items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2 text-sm">
                <span>{{ item.label }}</span><DhBadge variant="neutral">{{ generationStatus(item.code) }}</DhBadge>
              </div>
              <div v-if="canGenerateCaseDocuments" class="space-y-3">
                <DhSelect v-model="documentGenerateType" label="Documento a generar" :options="generationOptions" searchable :disabled="documentGenerateBusy" />
                <DhButton :icon="FileText" label="Generar borrador PDF" :loading="documentGenerateBusy" :disabled="!documentGenerateType" @click="generateCaseDocument" />
                <p v-if="documentGenerateError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ documentGenerateError }}</p>
                <div v-if="documentGeneratedFile" class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
                  <p class="text-sm font-semibold">{{ documentGeneratedFile.name }}</p>
                  <iframe :src="documentGeneratedUrl" :title="documentGeneratedFile.name" class="h-[55vh] w-full rounded-xl border border-[var(--dh-border)] bg-white" />
                  <div class="flex flex-wrap items-center gap-3">
                    <a :href="documentGeneratedUrl" :download="documentGeneratedFile.name" class="text-sm font-semibold text-[var(--dh-primary)] hover:underline">Descargar PDF</a>
                    <DhButton :icon="Save" v-if="documentTypeOptions.some(item => item.value === 'GENERATED_' + documentGenerateType)" label="Guardar borrador" @click="registerGeneratedDocument" />
                  </div>
                </div>
              </div>
            </DhModal>
            <p v-if="protectedDocumentsError" role="alert" class="text-sm text-[var(--dh-text-muted)]">No se pudo consultar el registro documental protegido.</p>
            <DhDataTable :sticky-actions="false" :columns="protectedDocumentColumns" :rows="pagedRegistryRows" :empty-text="documentSearch.trim() || documentTypeFilter !== 'ALL' ? 'Sin coincidencias.' : 'No hay documentos disponibles.'" compact>
              <template #cell-fileName="{ row }">
                <div class="flex min-w-0 items-center gap-2">
                  <FileText class="h-5 w-5 shrink-0 text-[var(--dh-text-muted)]" aria-hidden="true" />
                  <div class="min-w-0 max-w-64">
                    <p class="truncate font-semibold" :title="row.fileName">{{ row.fileName }}</p>
                    <p class="truncate text-xs text-[var(--dh-text-muted)]" :title="row.type">{{ row.type }}</p>
                    <details v-if="row.operational?.comment" class="mt-1 text-xs"><summary class="cursor-pointer text-[var(--dh-text-muted)]">Comentario: {{ row.operational.comment.length > 100 ? row.operational.comment.slice(0, 100) + '…' : row.operational.comment }}</summary><p class="select-text whitespace-pre-wrap break-words">{{ row.operational.comment }}</p><p class="text-[var(--dh-text-muted)]">{{ row.uploadedBy }} · {{ formatCaseLastUpdate(row.uploadedAtUtc) }}</p></details>
                  </div>
                </div>
              </template>
              <template #cell-version="{ row }">{{ row.operational && documentIsVersioned(row.operational) ? 'v' + row.operational.versionNumber : '—' }}</template>
              <template #cell-uploadedAtUtc="{ row }"><span class="whitespace-nowrap">{{ row.uploadedAtUtc ? formatCaseLastUpdate(row.uploadedAtUtc) : '—' }}</span></template>
              <template #cell-actions="{ row }">
                <div class="flex items-center gap-1 whitespace-nowrap">
                  <DhButton :icon="Eye" size="sm" variant="ghost" title="Visualizar" aria-label="Visualizar" :disabled="!row.operational && !(row.linked?.item.storageId && previewableFileName(row.fileName))" @click="row.operational ? previewProtectedDocument(row.operational) : row.linked && previewLinkedDocument(row.linked.item)" />
                  <DhButton :icon="Download" size="sm" variant="ghost" title="Descargar" aria-label="Descargar" :loading="row.operational != null && protectedDownloadBusy === row.operational.id" :disabled="!!protectedDownloadBusy || (!row.operational && !row.linked?.item.storageId)" @click="row.operational ? downloadProtectedDocument(row.operational) : row.linked && (row.linked.source === 'Apertura' ? downloadDocument(row.linked.item) : downloadQuoteDocument(row.linked.item))" />
                  <template v-if="row.operational">
                    <DhButton v-if="canReplaceDocument(row.operational)" :icon="Plus" size="sm" variant="ghost" title="Nueva versión" aria-label="Nueva versión" @click="openDocumentReplacement(row.operational)" />
                    <DhButton v-if="documentIsVersioned(row.operational)" :icon="History" size="sm" variant="ghost" title="Historial de versiones" aria-label="Historial de versiones" @click="documentHistoryTarget = row.operational" />
                    <DhButton v-if="canRemoveDocument(row.operational)" :icon="Trash2" size="sm" variant="ghost" title="Eliminar documento" aria-label="Eliminar documento" @click="openDocumentRemoval(row.operational)" />
                  </template>
                  <DhButton v-else-if="row.linked && canRemoveOpeningDocument(row.linked)" :icon="Trash2" size="sm" variant="ghost" title="Eliminar documento de Aperturas" aria-label="Eliminar documento de Aperturas" @click="documentRemovalMode = 'document'; openingRemovalTarget = { id: row.linked.item.storageId!, fileName: row.fileName, label: row.type }; documentRemovalReason = ''; protectedDownloadError = ''" />
                </div>
              </template>
            </DhDataTable>
            <div class="mt-3 space-y-2">
              <p class="text-xs text-[var(--dh-text-muted)]">Mostrando {{ pagedRegistryRows.length }} de {{ filteredRegistryRows.length }} documentos</p>
              <DhPagination v-model:page="documentPage" v-model:page-size="documentPageSize" :total="filteredRegistryRows.length" />
            </div>
            <p v-if="selectedTab === 'DOCUMENTACION' && (documentError || quoteDocumentError)" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ documentError || quoteDocumentError }}</p>
            <p v-if="protectedDownloadError" role="alert" class="mt-2 text-sm text-[var(--dh-text-muted)]">{{ protectedDownloadError }}</p>
          </DhCard>
      </Teleport>
      <!-- Single shared checklist: sticky right rail in Summary, Documentation, Transit, Destination and applicable Origin profiles. -->
      <section v-if="showDepartmentChecklist" ref="departmentChecklistAnchor" tabindex="-1"
        aria-label="Checklist del equipo" class="min-w-0 scroll-mt-24 focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]" :class="selectedTab === 'DOCUMENTACION' ? 'xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto dh-scrollbar' : selectedTab === 'RESUMEN' ? 'xl:sticky xl:top-4 xl:max-h-[calc(100dvh-5rem)] xl:overflow-y-auto dh-scrollbar' : selectedTab === 'DESTINO' || originBento || selectedTab === 'TRANSITO' || selectedTab === 'COORDINACION_ORIGEN' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto dh-scrollbar' : ''">
      <DhCard v-if="showDepartmentChecklist" :key="selectedRoutingId || checklistTeam?.id || checklistDepartment" padding="sm" class="dh-operational-surface">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <ClipboardList class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" aria-hidden="true" />
            <div class="min-w-0">
              <h2 class="text-base font-black text-[var(--dh-text)]">{{ selectedTab === 'RESUMEN' ? 'Checklist del equipo actual' : 'Checklist operativo · ' + (selectedRoutingStage?.plan.teamName || checklistTeam?.name || summaryDepartmentLabel(checklistDepartment)) }}</h2>
              <p v-if="selectedTab === 'RESUMEN'" class="text-xs text-[var(--dh-text-muted)]">Lista de verificación del equipo asignado.</p>
              <p v-if="checklistTeam || selectedRoutingStage" class="text-xs text-[var(--dh-text-muted)]">{{ selectedRoutingStage ? routingStageTabLabel(selectedRoutingStage) : summaryDepartmentLabel(checklistDepartment) }}</p>
            </div>
          </div>
          <span v-if="selectedTab !== 'RESUMEN' && collaboration && departmentChecklistProgress.total" class="text-sm font-semibold tabular-nums text-[var(--dh-text-soft)]">{{ departmentChecklistProgress.completed }} de {{ departmentChecklistProgress.total }}</span>
          <DhBadge v-else-if="departmentChecklistPlanned.length" variant="neutral">{{ selectedTab === 'DOCUMENTACION' ? 'Pendiente' : 'Etapa prevista' }}</DhBadge>
        </div>
        <div v-if="collaboration?.caseId === caseId || selectedRoutingStage || (selectedTab === 'DESTINO' && departmentChecklistPlanned.length)" class="mt-3 space-y-3">
          <DhSelect v-if="selectedTab !== 'RESUMEN' && checklistTeams.length > 1" :model-value="checklistTeam?.id || ''" label="Equipo asignado" :options="checklistTeams.map(team => ({value:team.id,label:team.name}))" @update:model-value="checklistTeamChoice = String($event)" />
          <DhButton v-if="canAddManualTask" size="sm" :icon="Plus" label="Añadir tarea" :disabled="collaborationBusy" @click="openTask()" />
          <div v-if="selectedTab === 'RESUMEN' && checklistTeam" class="dh-bg-primary-soft flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[var(--dh-primary)]"><Users class="h-4 w-4 shrink-0" />Equipo: {{ checklistTeam.name }}</div>
          <div v-if="departmentChecklistProgress.total" class="flex items-center gap-3"><div class="relative flex h-16 w-16 shrink-0 items-center justify-center" role="progressbar" aria-label="Progreso del equipo" :aria-valuenow="departmentChecklistProgress.percent ?? undefined" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 40 40" class="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="none" stroke="var(--dh-border)" stroke-width="4" /><circle cx="20" cy="20" r="16" fill="none" stroke="var(--dh-primary)" stroke-width="4" pathLength="100" stroke-linecap="round" :stroke-dasharray="Math.max(0, Math.min(100, departmentChecklistProgress.percent ?? 0)) + ' 100'" /></svg><span class="text-sm font-black tabular-nums">{{ departmentChecklistProgress.percent == null ? '—' : (departmentChecklistProgress.percent) + '%' }}</span></div><div class="min-w-0 flex-1"><p class="text-sm font-semibold">Progreso del equipo</p><p class="text-xs text-[var(--dh-text-muted)]">{{ departmentChecklistProgress.completed }} de {{ departmentChecklistProgress.total }} actividades</p><div class="mt-2 h-2 overflow-hidden rounded-full bg-[var(--dh-border)]"><div class="h-full rounded-full bg-[var(--dh-primary)]" :style="{ width: departmentChecklistProgress.percent + '%' }" /></div></div></div>
          <p v-if="!selectedRoutingStage && hasChecklistGate && selectedTab !== 'DOCUMENTACION'" role="status" class="flex items-center gap-2 text-xs font-semibold"><DhBadge :variant="checklistGateReady ? 'success' : 'warning'">{{ checklistGateReady ? (selectedTab === 'APERTURAS' ? 'Requisitos del checklist completos' : 'Checklist listo para avanzar') : 'Avance bloqueado' }}</DhBadge><span v-if="!checklistGateReady">{{ checklistGatePending ? checklistGatePending + ' requisitos pendientes' : 'Verificando requisitos' }}</span></p>
          <p v-if="openingReviewActive && !openingReviewGate" role="status" class="text-xs text-[var(--dh-text-muted)]">La evaluación del checklist de la etapa activa de Aperturas no está disponible.</p>
          <ul v-if="!selectedRoutingStage && !checklistGateReady && checklistGateReasons.length && selectedTab !== 'DOCUMENTACION'" class="list-disc pl-5 text-xs text-[var(--dh-text-muted)]" role="status"><li v-for="reason in checklistGateReasons" :key="reason">{{ reason }}</li></ul>
              <div v-for="stage in selectedRoutingStage?.transferBlockers?.length ? [selectedRoutingStage] : []" :key="stage.id" role="status">
                <DhBadge variant="warning">{{ stage.transferBlockers?.length }} requisitos pendientes</DhBadge>
              <ul class="mt-2 list-inside list-disc text-sm text-[var(--dh-text-muted)]">
                <li v-for="code in stage.transferBlockers" :key="code">{{ routingTransferReason(code, stage.checklist.find(check => check.code === code)?.title || collaborationTasks.find(task => task.id === code)?.title) }}</li>
              </ul>
              </div>
          <div :class="selectedTab === 'RESUMEN' ? 'flex flex-wrap items-center gap-1 text-xs' : 'flex flex-wrap items-center gap-1'">
            <DhButton v-for="filter in departmentChecklistFilters" :key="filter.value" size="sm"
              :variant="departmentChecklistFilter === filter.value ? 'secondary' : 'ghost'"
              :aria-pressed="departmentChecklistFilter === filter.value"
              :label="filter.label" @click="selectDepartmentChecklistFilter(filter.value)" />
          </div>
          <p v-if="departmentChecklistPlanned.length" class="flex items-start gap-2 text-xs text-[var(--dh-text-muted)]">
            <LockKeyhole class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{{ departmentChecklistPlanMessage }}
          </p>
          <div v-if="departmentChecklistGroups.length" class="min-w-0 space-y-2">
            <details v-for="group in departmentChecklistGroups" :key="group.key" :open="group.open"
              @toggle="setDepartmentChecklistOpen(group.key, $event)"
              class="group min-w-0 overflow-hidden rounded-[var(--dh-radius-xl)] border border-[var(--dh-border)]">
              <summary class="flex list-none items-center gap-3 bg-[var(--dh-input)] px-3 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)] hover:bg-[var(--dh-card-hover)] [&::-webkit-details-marker]:hidden">
                <component :is="['booking','tracking'].includes(group.key.split(':').at(-1) || '') ? Truck : ['documents','drafts','record'].includes(group.key.split(':').at(-1) || '') ? FileText : ['departure','arrival','release'].includes(group.key.split(':').at(-1) || '') ? Check : ClipboardList"
                  class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" aria-hidden="true" />
                <div class="min-w-0 flex-1 space-y-1">
                  <p class="break-words text-sm font-bold text-[var(--dh-text)]">{{ group.title }}</p>
                  <div v-if="group.progress.total" role="progressbar" :aria-label="'Progreso: ' + group.title" :aria-valuenow="group.progress.percent" aria-valuemin="0" aria-valuemax="100" class="h-1 max-w-36 overflow-hidden rounded-full bg-[var(--dh-border)]">
                    <div class="h-full rounded-full bg-[var(--dh-primary)] transition-all" :style="{ width: group.progress.percent + '%' }" />
                  </div>
                </div>
                <div class="shrink-0 text-right text-xs tabular-nums text-[var(--dh-text-muted)]">
                  <p v-if="group.progress.total">{{ group.progress.completed }}/{{ group.progress.total }}</p>
                  <p v-if="group.plannedCount">{{ group.plannedCount }} previstas</p>
                </div>
                <ChevronDown class="h-4 w-4 shrink-0 text-[var(--dh-text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div v-if="canNavigateChecklistTimeline(group.key)" class="px-3 pt-2">
                <DhButton size="sm" variant="ghost" label="Ir a la fase" @click="navigateChecklistTimeline(group.key)" />
              </div>
              <ul class="min-w-0 divide-y divide-[var(--dh-border)] border-t border-[var(--dh-border)]">
                <li v-for="row in group.pageRows" :key="row.id" class="flex min-w-0 items-start gap-2 px-1 py-2" :class="selectedTab !== 'RESUMEN' && 'px-3 py-2.5'">
                  <template v-if="row.check">
                    <DhButton v-if="checklistRoutingStage && selectedTab !== 'RESUMEN' && !row.planned && !row.check.automatic &&
                      isDirectAirDocumentCheck(checklistRoutingStage, row.check) && routing.canAct(checklistRoutingStage, 'CHECK')"
                      size="sm" variant="ghost" class="-ml-1 shrink-0 !min-h-9 !min-w-9 !rounded-full !p-1"
                      :disabled="routing.state.busy" :aria-pressed="!!row.check.completedBy" :aria-label="row.title"
                      @click="routing.command(checklistRoutingStage, 'CHECK', row.check, !row.check.completedBy)">
                      <Check v-if="row.check.completedBy" class="h-4 w-4 text-[var(--dh-primary)]" />
                      <span v-else class="h-5 w-5 rounded-full border border-[var(--dh-border-strong)]" />
                    </DhButton>
                    <span v-else class="flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden="true">
                      <Check v-if="row.check.completedBy" class="h-4 w-4 text-[var(--dh-primary)]" />
                      <LockKeyhole v-else-if="row.planned" class="h-4 w-4 text-[var(--dh-text-muted)]" />
                      <span v-else class="h-5 w-5 rounded-full border border-[var(--dh-border-strong)]" />
                    </span>
                    <div class="min-w-0 flex-1" data-routing-check>
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <p class="break-words text-sm font-semibold">{{ row.title }}</p>
                        <DhBadge :variant="row.check.completedBy ? 'success' : row.planned ? 'neutral' : 'warning'">{{ row.check.completedBy ? 'Completada' : row.planned ? 'Prevista' : 'Pendiente' }}</DhBadge>
                      </div>
                      <p class="text-xs text-[var(--dh-text-muted)]">{{ row.check.automatic || row.check.transitionOnly ? 'Automática' : 'Manual' }}<span v-if="row.check.completedAt"> · {{ formatCaseLastUpdate(row.check.completedAt) }}</span></p>
                      <ul v-if="!row.planned && row.check.missingFacts?.length" class="mt-1 whitespace-pre-wrap break-words text-xs text-[var(--dh-text-soft)]">
                        <li v-for="fact in row.check.missingFacts" :key="fact">{{ fact }}</li>
                      </ul>
                      <p v-if="row.check.evidence && !/^(OPERATIONAL_CHECKLIST:|ITINERARY_ACTUAL_ARRIVAL$|DESTINATION_WORKSPACE_VALIDATED$|TRANSFER_COMMITTED$)/.test(row.check.evidence)" class="mt-1 break-words text-xs">{{ row.check.evidence }}</p>
                      <p v-if="row.check.actualAt" class="text-xs text-[var(--dh-text-muted)]">Hecho registrado: {{ formatCaseLastUpdate(row.check.actualAt) }}</p>
                      <div v-if="selectedTab !== 'RESUMEN' && checklistRoutingStage && !row.check.completedBy && !row.planned && !row.check.automatic && row.check.code !== 'ROUTE_LOCAL_EXECUTION' && !isDirectAirDocumentCheck(checklistRoutingStage, row.check) && routing.canAct(checklistRoutingStage,'CHECK')" class="mt-2 grid gap-2">
                        <DhTextarea :model-value="routing.state.evidence[routing.checkKey(checklistRoutingStage,row.check)] || ''" label="Evidencia o referencia" :rows="2" @update:model-value="routing.state.evidence[routing.checkKey(checklistRoutingStage,row.check)] = String($event || '')" />
                        <DhInput v-if="row.check.requiresActual" :model-value="routing.state.actual[routing.checkKey(checklistRoutingStage,row.check)] || ''" type="datetime-local" label="Fecha y hora real" @update:model-value="routing.state.actual[routing.checkKey(checklistRoutingStage,row.check)] = String($event || '')" />
                        <DhButton label="Registrar actividad" size="sm" :disabled="!routing.state.evidence[routing.checkKey(checklistRoutingStage,row.check)]?.trim() || (row.check.requiresActual && !routing.state.actual[routing.checkKey(checklistRoutingStage,row.check)])" @click="routing.command(checklistRoutingStage,'CHECK',row.check)" />
                      </div>
                      <DhButton v-else-if="selectedTab !== 'RESUMEN' && checklistRoutingStage && row.check.completedBy && row.check.completedBy !== '00000000-0000-0000-0000-000000000000' && !row.check.automatic && !row.check.transitionOnly && row.check.code !== 'ROUTE_LOCAL_EXECUTION' && !isDirectAirDocumentCheck(checklistRoutingStage, row.check) && routing.canAct(checklistRoutingStage,'CHECK')"
                        label="Reabrir actividad" size="sm" variant="ghost" @click="routing.command(checklistRoutingStage,'CHECK',row.check,false)" />
                    </div>
                  </template>
                  <template v-else>
                  <DhButton v-if="row.task && !row.planned && canCompleteTask(row.task)" size="sm" variant="ghost" class="-ml-1 shrink-0 !min-h-9 !min-w-9 !rounded-full !p-1"
                    :disabled="collaborationBusy"
                    :aria-pressed="row.task.status === 'COMPLETED'"
                    :aria-label="(row.task.status === 'COMPLETED' ? 'Reabrir: ' : 'Completar: ') + row.title"
                    :title="(row.task.status === 'COMPLETED' ? 'Reabrir: ' : 'Completar: ') + row.title"
                    @click="completeTask(row.task)">
                    <span class="flex h-5 w-5 items-center justify-center rounded-full border-2" :class="row.task.status === 'COMPLETED' ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-[var(--dh-on-primary)]' : 'border-[var(--dh-border-strong)]'" aria-hidden="true">
                      <Check v-if="row.task.status === 'COMPLETED'" class="h-3.5 w-3.5" />
                    </span>
                  </DhButton>
                  <span v-else class="flex h-9 w-9 shrink-0 items-center justify-center" :title="row.planned ? 'Actividad prevista' : row.task && isAutomaticOriginTask(row.task) ? 'Se completa con los datos del expediente' : 'Solo lectura'">
                    <span class="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--dh-border)]" :class="row.task && !['CANCELLED','SKIPPED'].includes(row.task.status) && !isPendingOperationsTask(row.task) && 'dh-bg-primary-soft text-[var(--dh-primary)]'" aria-hidden="true">
                      <LockKeyhole v-if="row.planned" class="h-3 w-3 text-[var(--dh-text-muted)]" />
                      <Check v-else-if="row.task && !['CANCELLED','SKIPPED'].includes(row.task.status) && !isPendingOperationsTask(row.task)" class="h-3 w-3" />
                    </span>
                  </span>
                  <div class="min-w-0 flex-1">
                    <p class="break-words text-sm font-semibold" :title="selectedTab === 'RESUMEN' ? row.task?.details || undefined : undefined" :class="row.task && !isPendingOperationsTask(row.task) ? 'text-[var(--dh-text-soft)]' : 'text-[var(--dh-text)]'">{{ row.title }}</p>
                    <template v-if="row.task && !row.planned">
                      <p v-if="isPendingOperationsTask(row.task) && isAutomaticOriginTask(row.task) && row.task.isBlocking !== false" class="mt-0.5 text-xs text-[var(--dh-text-muted)]">Automático · datos o evidencia pendiente</p>
                      <p v-else-if="isPendingOperationsTask(row.task)" class="text-xs text-[var(--dh-text-muted)]">{{ isAutomaticOriginTask(row.task) ? 'Automática' : 'Manual' }}</p>
                      <p v-if="row.task.ruleCode === 'TRANSIT_2027_ARRIVAL_NOTICE'" class="mt-0.5 text-xs text-[var(--dh-text-muted)]">Opcional · No bloqueante</p>
                      <p v-if="selectedTab === 'APERTURAS' && row.task.canComplete === false && isPendingOperationsTask(row.task)" class="mt-0.5 text-xs text-[var(--dh-text-muted)]">{{ row.task.automaticTrigger ? 'Requiere evidencia registrada' : 'Requiere permiso de completar tareas en la etapa activa' }}</p>
                      <p v-if="!row.task.ruleCode" class="text-xs text-[var(--dh-text-muted)]">Responsable: {{ collabName(row.task.assignedUserId || null) }}<span v-if="row.task.dueAtUtc"> · Límite: {{ dateLabel(row.task.dueAtUtc) }}</span> · {{ row.task.isBlocking === false ? 'No bloqueante' : 'Bloqueante' }}</p>
                      <p v-if="(selectedTab !== 'RESUMEN' || !row.task.ruleCode || row.task.details?.startsWith('Por completar:')) && row.task.details" class="mt-1 whitespace-pre-wrap break-words text-xs text-[var(--dh-text-soft)]">{{ row.task.details }}</p>
                      <p v-if="row.task.completedAtUtc" class="mt-0.5 break-words text-xs text-[var(--dh-text-muted)]">Cumplida: {{ dateLabel(row.task.completedAtUtc) }} · {{ collabName(row.task.completedBy) }} · {{ row.task.completionSource === 'MANUAL' ? 'Manual' : row.task.completionSource === 'AUTOMATIC' ? 'Automático' : row.task.completionSource || 'Sin origen registrado' }}</p>
                    </template>
                    <p class="mt-1 text-xs text-[var(--dh-text-muted)] sm:hidden">{{ row.planned || !row.task ? 'Prevista' : statusLabel(row.task.status) }}</p>
                  </div>
                  <div class="flex max-w-[45%] shrink-0 flex-wrap items-center justify-end gap-1">
                    <DhButton v-if="row.task && canManageTask(row.task) && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.collaborationEditTask)" size="sm" variant="ghost" label="Editar" @click="openTask(row.task)" />
                    <DhButton v-if="row.task && canManageTask(row.task) && hasGranularOperationsScope(OPERATIONS_SCOPES.granular.collaborationDeleteTask)" size="sm" variant="ghost" label="Eliminar" @click="cancellationTarget = row.task" />
                    <DhBadge class="hidden sm:inline-flex" :variant="row.planned || !row.task || ['CANCELLED','SKIPPED'].includes(row.task.status) ? 'neutral' : !isPendingOperationsTask(row.task) ? 'success' : row.task.status === 'BLOCKED' ? 'danger' : 'warning'">{{ row.planned || !row.task ? 'Prevista' : statusLabel(row.task.status) }}</DhBadge>

                  </div>
                  </template>
                </li>
              </ul>
              <div v-if="group.visibleCount > 10" class="border-t border-[var(--dh-border)] px-3 py-2">
                <DhPagination :page="group.page" :page-size="group.pageSize" :total="group.visibleCount"
                  @update:page="departmentChecklistPages[group.key] = $event"
                  @update:page-size="setDepartmentChecklistPageSize(group.key, $event)" />
              </div>
            </details>
          </div>
          <p v-else class="border-t border-[var(--dh-border)] py-3 text-sm text-[var(--dh-text-muted)]">
            {{ departmentChecklistFilter === 'ALL' ? departmentChecklistPlanMessage : 'Sin actividades en este estado.' }}
          </p>
        </div>
        <p v-else class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ collaborationError || 'Checklist del equipo pendiente de consulta.' }}</p>
      </DhCard>
      </section>
      </div>
    </template>
            <DhModal :open="!!previewFile" title="Vista previa del documento" size="xl" surface="solid" priority @close="closeDocumentPreview">
              <div v-if="previewImageIndex >= 0 && previewImageRows.length > 1" class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <DhButton label="Anterior" variant="secondary" size="sm" :disabled="previewImageIndex === 0" @click="navigatePreviewImage(-1)" />
                <span class="text-sm text-[var(--dh-text-muted)]">{{ previewImageIndex + 1 }} de {{ previewImageRows.length }}</span>
                <DhButton label="Siguiente" variant="secondary" size="sm" :disabled="previewImageIndex === previewImageRows.length - 1" @click="navigatePreviewImage(1)" />
              </div>
              <StorageFileViewer v-if="previewFile" :key="previewFile.id" v-bind="previewFile" />
            </DhModal>
  </div>
</template>
