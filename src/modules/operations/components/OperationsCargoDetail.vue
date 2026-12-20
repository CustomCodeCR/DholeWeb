<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Box, Copy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhModal } from '@/shared/components/organisms'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import { ApiError } from '@/core/api/apiErrorHandler'
import { operationsApi } from '../services/operationsApi'
import {
  cargoComplete,
  fullCargo,
  previewCargo,
  previewCargoSnapshot,
  type CargoEdit,
  type CargoEquipmentFields,
  reorderCargoLine,
  upsertCargoLine,
  type CargoCalculatedLine,
  type CargoLine,
  type CargoMeasurement,
  type CargoSnapshot,
} from '../utils/cargoDetail'

const props = defineProps<{
  caseId: string
  version: number
  refreshKey?: number
  mode: 'summary' | 'edit' | 'read'
  aperture?: boolean
  blocked?: boolean
  draft?: CargoSnapshot
  equipmentLabels?: readonly string[] | null
  managed?: boolean
  applied?: CargoSnapshot | null
  appliedEdit?: CargoEdit | null
  stage?: string
  equipmentCatalog?: { value: string; label: string }[]
}>()
const emit = defineEmits<{
  saved: [version: number]
  busy: [busy: boolean]
  draftSaved: [lines: CargoLine[]]
  apply: [edit: CargoEdit, snapshot: CargoSnapshot]
}>()
const snapshot = ref<CargoSnapshot | null>(null)
const loading = ref(false),
  saving = ref(false),
  error = ref(''),
  notice = ref('')
const modalBase = ref<CargoSnapshot | null>(null)
const pendingConfirmation = ref(false)
const modalTeamBase = ref<string | null>(null)
const displayedSnapshot = computed(() =>
  props.managed && modalBase.value ? modalBase.value : snapshot.value,
)
const expanded = ref(false),
  teamId = ref<string | null>(null)
const editor = ref<CargoLine | null>(null),
  removeId = ref<string | null>(null)
const editorError = ref(''),
  stale = ref(false)
const catalog = ref<CatalogItemSelectDto[]>([]),
  catalogError = ref('')
const cabysQuery = ref(''),
  cabysBusy = ref(false),
  cabysError = ref('')
const cabysOptions = ref<{ label: string; value: string }[]>([])
const cabysSelectOptions = computed(() => {
  const options = [...cabysOptions.value]
  if (editor.value?.cabysCode && !options.some((o) => o.value === editor.value?.cabysCode))
    options.unshift({
      value: editor.value.cabysCode,
      label: editor.value.cabysCode + ' · ' + (editor.value.cabysDescription || ''),
    })
  return options
})
const formQuantity = ref(''),
  dim = ref({ length: '', width: '', height: '', unit: 'CM' })
type MeasureField = 'gross' | 'net' | 'volume'
const measureFields = computed<MeasureField[]>(() => ['gross', 'net', 'volume'])
const measureNames: Record<MeasureField, string> = {
  gross: 'Peso bruto',
  net: 'Peso neto',
  volume: 'Volumen',
}
const formMeasures = ref<Record<MeasureField, { value: string; unit: string; isTotal: boolean }>>({
  gross: { value: '', unit: 'KG', isTotal: true },
  net: { value: '', unit: 'KG', isTotal: true },
  volume: { value: '', unit: 'CBM', isTotal: true },
})
const opts = (values: string[]) => values.map((value) => ({ value, label: value }))
const isFull = computed(() => fullCargo(snapshot.value?.modality || ''))
const isAir = computed(() => snapshot.value?.modality === 'AIR')
const supported = computed(() =>
  ['FCL', 'FTL', 'LCL', 'LTL', 'AIR'].includes(snapshot.value?.modality || ''),
)
const canEdit = computed(
  () =>
    !!snapshot.value?.canEdit &&
    (props.mode === 'edit' || (!props.managed && props.mode === 'summary')) &&
    supported.value,
)
const canConfirm = computed(
  () => !props.aperture && props.mode === 'edit' && !!snapshot.value?.canConfirm && !props.blocked,
)
const activeEquipmentId = ref<string | null>(null)
const equipmentDraft = ref<CargoEquipmentFields | null>(null)
const equipmentChanges = ref(false)
const removingEquipment = ref(false)
const reassignTo = ref('')
const deleteEquipmentCargo = ref(false)
const equipmentEditable = computed(
  () => props.managed && props.stage === 'COORDINACION_ORIGEN' && canEdit.value && isFull.value,
)
const equipmentTableColumns = [
  { key: 'type', label: 'Equipo' },
  { key: 'number', label: 'Contenedor / unidad' },
  { key: 'seal', label: 'Marchamo' },
  { key: 'imo', label: 'IMO' },
  { key: 'overweight', label: 'Sobrepeso' },
  { key: 'packages', label: 'Bultos' },
  { key: 'gross', label: 'KG' },
  { key: 'volume', label: 'CBM' },
  { key: 'actions', label: 'Acciones' },
]
const equipmentRows = computed(() =>
  (displayedSnapshot.value?.equipment || []).map((e) => ({ ...e.equipment, totals: e.totals })),
)
const flagOptions = [
  { value: '', label: 'Pendiente' },
  { value: 'true', label: 'Sí' },
  { value: 'false', label: 'No' },
]
const flagText = (flag: boolean | null | undefined) =>
  flag == null ? 'Pendiente' : flag ? 'Sí' : 'No'
const equipmentValid = computed(
  () =>
    !equipmentDraft.value ||
    !equipmentEditable.value ||
    ((!!equipmentDraft.value.catalogId ||
      !!equipmentDraft.value.type ||
      modalBase.value?.equipment.some((e) => e.equipment.id === equipmentDraft.value?.id)) &&
      !snapshot.value?.equipment.some(
        (e) =>
          e.equipment.id !== equipmentDraft.value?.id &&
          !!equipmentDraft.value?.number?.trim() &&
          e.equipment.number?.trim().toUpperCase() ===
            equipmentDraft.value.number.trim().toUpperCase(),
      )),
)
const hasTeam = computed(() => (snapshot.value?.teams?.length ?? 0) < 2 || !!teamId.value)
const canOpenEditor = computed(
  () => canEdit.value && !props.blocked && !saving.value && !loading.value && !stale.value,
)
const canMutate = computed(() => canOpenEditor.value && hasTeam.value)
const allLines = computed(() => snapshot.value?.lines.map((r) => r.line) || [])
const groups = computed(() =>
  isFull.value
    ? (snapshot.value?.equipment || []).map((e) => ({
        id: e.equipment.id,
        title:
          'Equipo ' +
          (e.equipment.position + 1) +
          (props.equipmentLabels?.[e.equipment.position]
            ? ' · ' + props.equipmentLabels[e.equipment.position]
            : '') +
          (e.equipment.number ? ' · ' + e.equipment.number : ''),
        totals: e.totals,
        rows: snapshot
          .value!.lines.filter((r) => r.line.equipmentId === e.equipment.id)
          .map((r) => ({ ...r, id: r.line.id })),
      }))
    : [
        {
          id: null,
          title: 'Mercancías',
          totals: snapshot.value?.totals,
          rows: (snapshot.value?.lines || []).map((r) => ({ ...r, id: r.line.id })),
        },
      ],
)
const modalGroups = computed(() => {
  const list =
    props.managed && isFull.value
      ? groups.value.filter((g) => g.id === activeEquipmentId.value)
      : groups.value
  if (!props.managed || !editor.value) return list
  const row = { ...previewCargo(editor.value), id: editor.value.id }
  return list.map((group) =>
    group.id !== editor.value?.equipmentId
      ? group
      : {
          ...group,
          rows: group.rows.some((r) => r.id === row.id)
            ? group.rows.map((r) => (r.id === row.id ? row : r))
            : [...group.rows, row],
        },
  )
})
const equipmentOptions = computed(() =>
  groups.value.filter((g) => g.id).map((g) => ({ value: g.id!, label: g.title })),
)
type TableRow = CargoCalculatedLine & { id: string }
const columns = computed<DhTableColumn<TableRow>[]>(() => [
  { key: 'goods', label: 'Mercancía / CABYS' },
  { key: 'packages', label: 'Bultos' },
  ...(!isFull.value ? [{ key: 'dimensions', label: 'Dimensiones unitarias' }] : []),
  { key: 'gross', label: 'Peso bruto total' },
  { key: 'net', label: 'Peso neto total' },
  { key: 'volume', label: 'Volumen total' },
  ...(!isFull.value ? [{ key: 'stackable', label: 'Estibable' }] : []),
  ...(canEdit.value ? [{ key: 'actions', label: 'Acciones' }] : []),
])
const packageOptions = computed(() => {
  const options = catalog.value
    .filter((x) => x.isActive)
    .map((x) => ({ label: x.label, value: x.id }))
  if (editor.value?.packageTypeId && !options.some((x) => x.value === editor.value!.packageTypeId))
    options.push({
      value: editor.value.packageTypeId,
      label: editor.value.packageName || 'Tipo histórico',
    })
  return [{ label: 'Sin definir', value: '' }, ...options]
})
const format = (value: unknown) => {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)))
    return '—'
  return Intl.NumberFormat('es-CR', { maximumFractionDigits: 6 }).format(Number(value))
}
const errorText = (cause: unknown) =>
  cause instanceof ApiError && cause.status === 409
    ? 'El expediente cambió. Recargue los datos antes de volver a guardar.'
    : cause instanceof Error
      ? cause.message
      : 'No fue posible completar la acción.'
let refreshPending = false
let generation = 0,
  searchGeneration = 0,
  timer: ReturnType<typeof setTimeout> | undefined
async function load() {
  if (props.managed && (expanded.value || props.applied)) {
    if (props.applied && !expanded.value) snapshot.value = props.applied
    if (snapshot.value && props.version !== snapshot.value.version) stale.value = true
    return
  }
  if (props.draft) {
    snapshot.value = props.draft
    stale.value = false
    return
  }
  if (!props.caseId) return
  if (saving.value || loading.value) {
    refreshPending = true
    return
  }
  const current = ++generation,
    id = props.caseId
  loading.value = true
  error.value = ''
  try {
    const data = await operationsApi.cargoDetail(id, props.stage)
    if (current !== generation || id !== props.caseId) return
    if (snapshot.value && data.version < snapshot.value.version) return
    if (editor.value || removeId.value) {
      if (snapshot.value && (data.version !== snapshot.value.version || !data.canEdit))
        stale.value = true
      if (!data.canEdit && snapshot.value)
        snapshot.value = { ...snapshot.value, canEdit: false, canConfirm: false }
      return
    }
    snapshot.value = data
    stale.value = false
    if (!data.teams?.some((x) => x.id === teamId.value))
      teamId.value = data.teams?.length === 1 ? data.teams[0]!.id : null
  } catch (cause) {
    if (current === generation) {
      error.value = errorText(cause)
      if (cause instanceof ApiError && [401, 403, 404].includes(cause.status ?? 0)) {
        snapshot.value = null
        editor.value = null
        removeId.value = null
      } else if (snapshot.value) stale.value = true
    }
  } finally {
    if (current === generation) {
      loading.value = false
      if (refreshPending) {
        refreshPending = false
        void load()
      }
    }
  }
}
watch(
  () => props.caseId,
  () => {
    ++generation
    loading.value = false
    saving.value = false
    refreshPending = false
    stale.value = false
    closeEditor()
    removeId.value = null
    snapshot.value = null
    teamId.value = null
    expanded.value = false
    notice.value = ''
    void load()
  },
  { immediate: true },
)
watch(
  () => props.applied,
  (applied) => {
    if (applied && !expanded.value) snapshot.value = applied
    else if (!applied && !expanded.value) void load()
  },
)
watch(
  () => props.draft,
  (draft) => {
    if (draft) snapshot.value = draft
  },
)
watch(
  () => props.version,
  (version) => {
    if (snapshot.value?.version !== version) void load()
  },
)
watch(
  () => props.refreshKey,
  () => void load(),
)
watch(
  () => props.mode,
  () => {
    closeDetails()
    void load()
  },
)
watch([editor, removeId, saving, expanded], () => {
  emit(
    'busy',
    !!editor.value || !!removeId.value || saving.value || (!!props.managed && expanded.value),
  )
  if (!editor.value && !removeId.value && !saving.value && stale.value && !loading.value)
    void load()
})
onBeforeUnmount(() => {
  ++generation
  ++searchGeneration
  clearTimeout(timer)
  emit('busy', false)
})

function openDetails(equipmentId: string | null = null, add = false) {
  activeEquipmentId.value = equipmentId
  equipmentDraft.value = null
  equipmentChanges.value = !!props.appliedEdit?.equipment
  removingEquipment.value = false
  reassignTo.value = ''
  deleteEquipmentCargo.value = false
  if (props.managed && snapshot.value) {
    modalBase.value = JSON.parse(JSON.stringify(snapshot.value))
    modalTeamBase.value = teamId.value
    pendingConfirmation.value = props.appliedEdit?.confirm ?? false
    teamId.value = props.appliedEdit?.teamId ?? teamId.value
  }
  if (props.managed && isFull.value && snapshot.value) {
    if (add && equipmentEditable.value) {
      const id = crypto.randomUUID()
      equipmentDraft.value = {
        id,
        position: snapshot.value.equipment.length,
        number: null,
        catalogId: null,
        type: null,
        seal: null,
        loadedDate: null,
        vehiclePlate: null,
        imo: null,
        overweight: null,
      }
      activeEquipmentId.value = id
      const empty = previewCargoSnapshot(
        {
          ...snapshot.value,
          equipment: [
            ...snapshot.value.equipment,
            { equipment: equipmentDraft.value, totals: {} as never },
          ],
        },
        allLines.value,
      )
      snapshot.value = empty
      pendingConfirmation.value = false
      equipmentChanges.value = true
    } else {
      const e = snapshot.value.equipment.find((e) => e.equipment.id === equipmentId)
      if (e) equipmentDraft.value = { ...e.equipment }
    }
  }
  expanded.value = true
}
function removeActiveEquipment() {
  if (
    !equipmentEditable.value ||
    !snapshot.value ||
    !activeEquipmentId.value ||
    snapshot.value.equipment.length <= 1
  )
    return
  const id = activeEquipmentId.value
  const associated = allLines.value.some((line) => line.equipmentId === id)
  if (
    associated &&
    !deleteEquipmentCargo.value &&
    !snapshot.value.equipment.some(
      (e) => e.equipment.id === reassignTo.value && e.equipment.id !== id,
    )
  )
    return
  const lines = allLines.value.flatMap((line) =>
    line.equipmentId !== id
      ? [line]
      : deleteEquipmentCargo.value
        ? []
        : [{ ...line, equipmentId: reassignTo.value }],
  )
  snapshot.value = previewCargoSnapshot(
    {
      ...snapshot.value,
      equipment: snapshot.value.equipment
        .filter((e) => e.equipment.id !== id)
        .map((e, position) => ({ ...e, equipment: { ...e.equipment, position } })),
    },
    lines,
  )
  equipmentChanges.value = true
  snapshot.value = { ...snapshot.value, confirmedAtUtc: null, confirmedBy: null }
  pendingConfirmation.value = false
  equipmentDraft.value = null
  activeEquipmentId.value = null
  applyDetails()
}
function closeDetails() {
  closeEditor()
  removeId.value = null
  if (props.managed && modalBase.value) {
    snapshot.value = modalBase.value
    teamId.value = modalTeamBase.value
  }
  modalBase.value = null
  pendingConfirmation.value = false
  expanded.value = false
  activeEquipmentId.value = null
  equipmentDraft.value = null
}
async function applyDetails() {
  if (editor.value) {
    await submitEditor()
    if (editor.value) return
  }
  if (!snapshot.value || !modalBase.value || !canMutate.value || editor.value || removeId.value)
    return
  if (!equipmentValid.value) return
  if (equipmentEditable.value && equipmentDraft.value) {
    const edited = equipmentDraft.value
    const previous = snapshot.value.equipment.find((e) => e.equipment.id === edited.id)?.equipment
    equipmentChanges.value ||= JSON.stringify(edited) !== JSON.stringify(previous)
    const type =
      props.equipmentCatalog?.find((e) => e.value === edited.catalogId)?.label || edited.type
    snapshot.value = {
      ...snapshot.value,
      equipment: snapshot.value.equipment.map((e) =>
        e.equipment.id === edited.id ? { ...e, equipment: { ...edited, type } } : e,
      ),
    }
    if (equipmentChanges.value) {
      snapshot.value = { ...snapshot.value, confirmedAtUtc: null, confirmedBy: null }
    }
  }
  const next = snapshot.value
  emit(
    'apply',
    {
      expectedVersion: next.version,
      teamId: teamId.value,
      lines: allLines.value,
      confirm: pendingConfirmation.value,
      ...(equipmentEditable.value && equipmentChanges.value
        ? {
            equipment: next.equipment.map(({ equipment: e }) => ({
              id: e.id,
              catalogId: e.catalogId ?? null,
              number: e.number,
              seal: e.seal ?? null,
              loadedDate: e.loadedDate ?? null,
              vehiclePlate: e.vehiclePlate ?? null,
              imo: e.imo ?? null,
              overweight: e.overweight ?? null,
            })),
          }
        : {}),
    },
    next,
  )
  modalBase.value = null
  pendingConfirmation.value = false
  expanded.value = false
  activeEquipmentId.value = null
  equipmentDraft.value = null
}
async function save(lines: CargoLine[], confirm = false) {
  if (!snapshot.value || !canMutate.value || stale.value) return false
  if (props.managed) {
    if (!expanded.value || lines.length > 2000) return false
    if (confirm) {
      pendingConfirmation.value = true
      return true
    }
    pendingConfirmation.value = false
    snapshot.value = previewCargoSnapshot(snapshot.value, lines)
    return true
  }
  if (props.draft) {
    if (lines.length > 2000) {
      editorError.value = 'Máximo 2000 líneas.'
      return false
    }
    emit('draftSaved', lines)
    notice.value = 'Detalle guardado en el borrador de apertura.'
    return true
  }
  const id = props.caseId,
    current = ++generation
  saving.value = true
  error.value = ''
  editorError.value = ''
  notice.value = ''
  try {
    const result = await operationsApi.saveCargoDetail(id, {
      expectedVersion: snapshot.value.version,
      teamId: teamId.value,
      lines,
      confirm,
    })
    if (current !== generation || id !== props.caseId) return false
    snapshot.value = result
    notice.value = confirm ? 'Datos de la carga confirmados.' : 'Cambios guardados.'
    emit('saved', result.version)
    return true
  } catch (cause) {
    if (current === generation) {
      if (cause instanceof ApiError && cause.status === 409) stale.value = true
      const detail = errorText(cause)
      if (editor.value) editorError.value = detail
      else error.value = detail
    }
    return false
  } finally {
    if (current === generation) {
      saving.value = false
      if (refreshPending) {
        refreshPending = false
        // Let submitEditor close its successful modal before reconciling.
        void Promise.resolve().then(() => load())
      }
    }
  }
}
function seedMeasure(m: CargoMeasurement | null, unit: string, quantity: number) {
  return {
    value: m == null ? '' : String(m.isTotal ? m.value : m.value * quantity),
    unit: m?.unit || unit,
    isTotal: true,
  }
}
function openEditor(line: CargoLine | null, equipmentId: string | null, duplicate = false) {
  if (!canOpenEditor.value) return
  if (!expanded.value) openDetails()
  editor.value = line
    ? { ...line, id: duplicate ? crypto.randomUUID() : line.id }
    : {
        id: crypto.randomUUID(),
        equipmentId,
        cabysCode: null,
        cabysDescription: null,
        commercialDescription: null,
        packageTypeId: null,
        packageCode: null,
        packageName: null,
        quantity: 1,
        gross: null,
        net: null,
        volume: null,
        size: null,
        stackable: null,
      }
  const e = editor.value
  formQuantity.value = String(e.quantity)
  formMeasures.value = {
    gross: seedMeasure(e.gross, 'KG', e.quantity),
    net: seedMeasure(e.net, 'KG', e.quantity),
    volume: seedMeasure(e.volume, 'CBM', e.quantity),
  }
  dim.value = e.size
    ? {
        length: String(e.size.length),
        width: String(e.size.width),
        height: String(e.size.height),
        unit: e.size.unit,
      }
    : { length: '', width: '', height: '', unit: 'CM' }
  editorError.value = ''
  void nextTick(() => {
    if (typeof document !== 'undefined')
      Array.from(
        document.querySelectorAll<HTMLTextAreaElement>('[data-cargo-line-editor] textarea'),
      )
        .find((el) => el.getClientRects().length > 0)
        ?.focus()
  })
  cabysQuery.value = ''
  cabysOptions.value = []
  cabysError.value = ''
  catalogError.value = ''
  const id = e.id
  void CatalogItemsService.select({ catalogGroupSlug: 'cargo-package-types' })
    .then((items) => {
      if (editor.value?.id === id) catalog.value = items
    })
    .catch((cause) => {
      if (editor.value?.id === id) catalogError.value = errorText(cause)
    })
}
function clearCabys() {
  if (editor.value) {
    editor.value.cabysCode = null
    editor.value.cabysDescription = null
  }
}
function closeEditor() {
  if (saving.value) return
  editor.value = null
  ++searchGeneration
  clearTimeout(timer)
  cabysBusy.value = false
  editorError.value = ''
  if (stale.value) void load()
}
function changeCabys(value: string) {
  if (!editor.value) return
  if (!value) {
    clearCabys()
    return
  }
  const selected = cabysSelectOptions.value.find((x) => x.value === value)
  if (!selected) return
  editor.value.cabysCode = value
  editor.value.cabysDescription = selected.label.slice(value.length + 3)
  if (!editor.value.commercialDescription?.trim())
    editor.value.commercialDescription = editor.value.cabysDescription
}
watch(cabysQuery, (query) => {
  clearTimeout(timer)
  const key = ++searchGeneration
  cabysOptions.value = []
  cabysError.value = ''
  cabysBusy.value = false
  if (query.trim().length < 3 || !editor.value) return
  timer = setTimeout(async () => {
    cabysBusy.value = true
    try {
      const result = await operationsApi.cargoCabys(query.trim())
      if (key === searchGeneration && editor.value)
        cabysOptions.value = (result.cabys || []).map((item) => ({
          value: String(item.codigo),
          label: String(item.codigo) + ' · ' + item.descripcion,
        }))
    } catch (cause) {
      if (key === searchGeneration) cabysError.value = errorText(cause)
    } finally {
      if (key === searchGeneration) cabysBusy.value = false
    }
  }, 300)
})
function selectPackage(value: string) {
  if (!editor.value) return
  const selected = catalog.value.find((x) => x.id === value)
  if (!value) {
    editor.value.packageTypeId = null
    editor.value.packageName = null
    editor.value.packageCode = null
  } else if (selected) {
    editor.value.packageTypeId = selected.id
    editor.value.packageName = selected.label
    editor.value.packageCode = selected.code
  }
}
function buildLine(): CargoLine | null {
  if (!editor.value) return null
  const quantity = Number(formQuantity.value)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1e6) return null
  const get = (key: MeasureField): CargoMeasurement | null => {
    const m = formMeasures.value[key]
    if (!m.value.trim()) return null
    return { value: Number(m.value), unit: m.unit, isTotal: true }
  }
  const gross = get('gross'),
    net = get('net'),
    volume =
      isFull.value || ![dim.value.length, dim.value.width, dim.value.height].some((v) => v.trim())
        ? get('volume')
        : null
  if (
    [gross, net, volume].some(
      (m) => m && (!Number.isFinite(m.value) || m.value < 0 || m.value > 1e12),
    )
  )
    return null
  const d = dim.value,
    hasDimensions = [d.length, d.width, d.height].some((v) => v.trim())
  const size =
    !isFull.value && hasDimensions
      ? { length: Number(d.length), width: Number(d.width), height: Number(d.height), unit: d.unit }
      : null
  if (
    size &&
    ![size.length, size.width, size.height].every((v) => Number.isFinite(v) && v > 0 && v <= 1e6)
  )
    return null
  const line = {
    ...editor.value,
    quantity,
    gross,
    net,
    volume,
    size,
    stackable: isFull.value ? null : editor.value.stackable,
    equipmentId: isFull.value
      ? props.managed
        ? activeEquipmentId.value
        : editor.value.equipmentId
      : null,
  }
  if (isFull.value && !equipmentOptions.value.some((e) => e.value === line.equipmentId)) return null
  const p = previewCargo(line)
  if (p.netKg != null && p.grossKg != null && p.netKg > p.grossKg) return null
  return line
}
const preview = computed(() => {
  const line = buildLine()
  return line ? previewCargo(line) : null
})
const airPreview = computed(() => {
  if (!isAir.value || !preview.value || !snapshot.value) return null
  const rows = upsertCargoLine(allLines.value, preview.value.line).map(previewCargo)
  const gross = rows.every((row) => row.grossKg != null)
    ? rows.reduce((sum, row) => sum + row.grossKg!, 0)
    : null
  const volume = rows.every((row) => row.volumeCbm != null)
    ? rows.reduce((sum, row) => sum + row.volumeCbm!, 0)
    : null
  const volumetric = volume == null ? null : (volume * 1e6) / snapshot.value.airFactor
  return {
    volumetric,
    chargeable: gross != null && volumetric != null ? Math.max(gross, volumetric) : null,
  }
})
async function addLine(equipmentId: string | null) {
  if (editor.value) {
    await submitEditor()
    if (editor.value) return
  }
  openEditor(null, equipmentId)
}
async function submitEditor() {
  const line = buildLine()
  if (!line) {
    editorError.value =
      'Revise cantidad, dimensiones, equipo y pesos. El neto no puede superar el bruto.'
    return
  }
  if (await save(upsertCargoLine(allLines.value, line))) closeEditor()
}
async function removeLine() {
  if (removeId.value && (await save(allLines.value.filter((x) => x.id !== removeId.value))))
    removeId.value = null
}
function reorder(id: string, direction: -1 | 1) {
  void save(reorderCargoLine(allLines.value, id, direction))
}
function canReorder(id: string, direction: -1 | 1) {
  const index = allLines.value.findIndex((row) => row.id === id),
    line = allLines.value[index]
  return (
    !!line &&
    allLines.value.some(
      (other, i) =>
        other.equipmentId === line.equipmentId && (direction < 0 ? i < index : i > index),
    )
  )
}
</script>

<template>
  <DhCard
    title="Datos de la carga"
    :icon="Box"
    padding="sm"
    class="mb-3 min-w-0"
    data-operations-cargo-detail
  >
    <template v-if="!managed || mode === 'read'" #actions>
      <DhButton
        variant="ghost"
        size="sm"
        :icon="RefreshCw"
        title="Actualizar datos de carga"
        aria-label="Actualizar datos de carga"
        :disabled="saving || !!editor || !!removeId"
        :loading="loading"
        @click="load"
      />
    </template>
    <p v-if="error" role="alert" class="mb-2 text-sm text-red-500">{{ error }}</p>
    <p v-if="notice" role="status" class="mb-2 text-sm text-[var(--dh-text-soft)]">{{ notice }}</p>
    <p v-if="stale" role="alert" class="text-sm text-[var(--dh-text-muted)]">
      Hay una versión posterior del expediente. Cierre la edición y actualice para evitar
      sobrescribir datos.
    </p>
    <p v-if="!snapshot && loading" role="status" class="text-sm text-[var(--dh-text-muted)]">
      Cargando mercancías…
    </p>
    <template v-if="snapshot && displayedSnapshot">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <DhBadge v-if="draft" variant="neutral">Borrador de apertura</DhBadge>
        <DhBadge v-else :variant="displayedSnapshot.confirmedAtUtc ? 'success' : 'warning'">{{
          displayedSnapshot.confirmedAtUtc ? 'Carga confirmada' : 'Carga sin confirmar'
        }}</DhBadge>
        <span v-if="displayedSnapshot.confirmedAtUtc" class="text-xs text-[var(--dh-text-muted)]">{{
          new Date(displayedSnapshot.confirmedAtUtc).toLocaleString('es-CR', {
            timeZone: 'America/Costa_Rica',
          })
        }}</span>
        <DhBadge v-if="displayedSnapshot.totalsSource === 'LEGACY'" variant="neutral"
          >Totales históricos</DhBadge
        >
        <span v-if="isFull" class="text-xs text-[var(--dh-text-muted)]"
          >{{ displayedSnapshot.equipment.length }} equipos</span
        >
      </div>
      <dl class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt class="text-xs text-[var(--dh-text-muted)]">Bultos</dt>
          <dd class="font-bold">
            {{
              format(
                displayedSnapshot.totals?.packages ?? displayedSnapshot.legacyTotals.packageCount,
              )
            }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-[var(--dh-text-muted)]">Peso bruto</dt>
          <dd class="font-bold">
            {{
              format(
                displayedSnapshot.totalsSource === 'LEGACY'
                  ? displayedSnapshot.legacyTotals.grossKg
                  : displayedSnapshot.totals?.grossKg,
              )
            }}
            kg
          </dd>
          <dd v-if="displayedSnapshot.totals" class="text-xs">
            {{ format(displayedSnapshot.totals.grossLb) }} lb
          </dd>
        </div>
        <div>
          <dt class="text-xs text-[var(--dh-text-muted)]">Peso neto</dt>
          <dd class="font-bold">{{ format(displayedSnapshot.totals?.netKg) }} kg</dd>
          <dd v-if="displayedSnapshot.totals" class="text-xs">
            {{ format(displayedSnapshot.totals.netLb) }} lb
          </dd>
        </div>
        <div>
          <dt class="text-xs text-[var(--dh-text-muted)]">Volumen</dt>
          <dd class="font-bold">
            {{
              format(
                displayedSnapshot.totalsSource === 'LEGACY'
                  ? displayedSnapshot.legacyTotals.volumeCbm
                  : displayedSnapshot.totals?.volumeCbm,
              )
            }}
            CBM
          </dd>
          <dd v-if="displayedSnapshot.totals" class="text-xs">
            {{ format(displayedSnapshot.totals.volumeCft) }} CFT
          </dd>
        </div>
        <div v-if="isAir">
          <dt class="text-xs text-[var(--dh-text-muted)]">Peso volumétrico</dt>
          <dd class="font-bold">{{ format(displayedSnapshot.totals?.volumetricKg) }} kg</dd>
        </div>
        <div v-if="isAir">
          <dt class="text-xs text-[var(--dh-text-muted)]">Peso cobrable</dt>
          <dd class="font-bold">{{ format(displayedSnapshot.totals?.chargeableKg) }} kg</dd>
          <dd class="text-xs">Factor {{ format(displayedSnapshot.airFactor) }}</dd>
        </div>
      </dl>
      <p
        v-if="displayedSnapshot.totalsSource === 'LEGACY'"
        class="mt-2 text-xs text-[var(--dh-text-muted)]"
      >
        Todavía no hay líneas detalladas. Los valores históricos se conservan sin inventar
        mercancías.
      </p>
      <p v-if="displayedSnapshot.totals && !isFull" class="text-xs">
        Estibables: {{ format(displayedSnapshot.totals.stackable) }} · No estibables:
        {{ format(displayedSnapshot.totals.nonStackable) }}
      </p>
      <p v-if="displayedSnapshot.totals" class="mt-2 text-xs text-[var(--dh-text-muted)]">
        <span
          v-for="(count, code) in displayedSnapshot.totals.packagesByType"
          :key="code"
          class="mr-3"
          >{{ code }}: {{ format(count) }}</span
        >
      </p>
      <div v-if="isFull && managed" class="mt-3 space-y-2">
        <DhButton
          v-if="equipmentEditable"
          label="Agregar equipo"
          :icon="Plus"
          size="sm"
          variant="secondary"
          :disabled="!canOpenEditor"
          @click="openDetails(null, true)"
        />
        <DhDataTable compact :columns="equipmentTableColumns" :rows="equipmentRows">
          <template #cell-type="{ row }">{{
            row.type || equipmentLabels?.[row.position] || 'Equipo'
          }}</template>
          <template #cell-imo="{ row }">{{ flagText(row.imo) }}</template>
          <template #cell-overweight="{ row }">{{ flagText(row.overweight) }}</template>
          <template #cell-packages="{ row }">{{ format(row.totals.packages) }}</template>
          <template #cell-gross="{ row }">{{ format(row.totals.grossKg) }}</template>
          <template #cell-volume="{ row }">{{ format(row.totals.volumeCbm) }}</template>
          <template #cell-actions="{ row }"
            ><DhButton
              size="sm"
              variant="secondary"
              :label="canEdit ? 'Editar equipo' : 'Consultar equipo'"
              @click="openDetails(row.id)"
          /></template>
        </DhDataTable>
      </div>
      <div
        class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dh-border)] pt-3"
      >
        <span class="text-xs text-[var(--dh-text-muted)]"
          >{{ displayedSnapshot.lines.length }}
          {{ displayedSnapshot.lines.length === 1 ? 'mercancía' : 'mercancías'
          }}<template v-if="isFull"> · {{ groups.length }} equipos</template></span
        >
        <div class="flex flex-wrap gap-2">
          <DhButton
            v-if="!managed || !isFull"
            variant="secondary"
            size="sm"
            :label="
              canEdit ? 'Gestionar mercancías' : managed ? 'Consultar mercancías' : 'Ver detalle'
            "
            @click="openDetails()"
          />
          <DhButton
            v-if="canEdit && !managed"
            size="sm"
            :icon="Plus"
            label="Agregar mercancía"
            :disabled="!canOpenEditor || !!editor || (isFull && !groups.length)"
            @click="openEditor(null, groups.length === 1 ? groups[0]!.id : null)"
          />
        </div>
      </div>
      <p
        v-if="mode === 'edit' && !displayedSnapshot.canEdit"
        class="mt-2 text-xs text-[var(--dh-text-muted)]"
      >
        Solo lectura: el expediente no permite editar mercancías con los permisos actuales.
      </p>
      <p v-if="canEdit && blocked" class="mt-2 text-xs text-[var(--dh-text-muted)]">
        Finalice la edición de los datos operativos antes de modificar las mercancías.
      </p>
      <DhModal
        :open="expanded"
        :title="
          managed && isFull
            ? equipmentEditable
              ? 'Equipo y mercancías'
              : 'Detalle del equipo'
            : 'Detalle de mercancías'
        "
        size="xl"
        @close="closeDetails"
      >
        <p
          v-if="error || editorError || stale"
          role="alert"
          class="mb-2 text-sm text-[var(--dh-text-muted)]"
        >
          {{ error || editorError || 'El expediente cambió. Actualice los datos.' }}
        </p>
        <div v-if="equipmentDraft && managed && isFull" class="grid gap-3 sm:grid-cols-3 mb-3">
          <template v-if="equipmentEditable">
            <DhSelect
              :model-value="equipmentDraft.catalogId ?? null"
              @update:model-value="equipmentDraft.catalogId = String($event ?? '') || null"
              label="Tipo y tamaño de equipo"
              :options="equipmentCatalog || []"
              searchable
            />
            <DhInput
              v-model="equipmentDraft.number"
              :label="snapshot.modality === 'FTL' ? 'Número de unidad' : 'Contenedor'"
            />
            <DhInput
              :model-value="equipmentDraft.seal ?? null"
              @update:model-value="equipmentDraft.seal = String($event ?? '') || null"
              label="Marchamo"
            />
            <DhInput
              :model-value="equipmentDraft.loadedDate ?? null"
              @update:model-value="equipmentDraft.loadedDate = String($event ?? '') || null"
              label="Fecha real de cargue"
              type="date"
            />
            <DhInput
              v-if="snapshot.modality === 'FTL'"
              :model-value="equipmentDraft.vehiclePlate ?? null"
              @update:model-value="equipmentDraft.vehiclePlate = String($event ?? '') || null"
              label="Placa"
            />
            <DhSelect
              :model-value="equipmentDraft.imo == null ? '' : String(equipmentDraft.imo)"
              :options="flagOptions"
              label="IMO"
              @update:model-value="
                equipmentDraft.imo = $event === '' || $event == null ? null : $event === 'true'
              "
            />
            <DhSelect
              :model-value="
                equipmentDraft.overweight == null ? '' : String(equipmentDraft.overweight)
              "
              :options="flagOptions"
              label="Sobrepeso"
              @update:model-value="
                equipmentDraft.overweight =
                  $event === '' || $event == null ? null : $event === 'true'
              "
            />
          </template>
          <template v-else
            ><p>
              {{ equipmentDraft.type || 'Equipo' }} · {{ equipmentDraft.number || 'Pendiente' }}
            </p>
            <p>Marchamo: {{ equipmentDraft.seal || 'Pendiente' }}</p>
            <p>
              IMO: {{ flagText(equipmentDraft.imo) }} · Sobrepeso:
              {{ flagText(equipmentDraft.overweight) }}
            </p></template
          >
          <dl
            v-if="
              equipmentDraft.historical &&
              Object.keys(equipmentDraft.historical).length &&
              !snapshot.confirmedAtUtc
            "
            class="sm:col-span-3 flex flex-wrap gap-3 text-xs text-[var(--dh-text-muted)]"
          >
            <dt class="font-semibold">Referencia histórica (no se suma)</dt>
            <dd>{{ equipmentDraft.historical.packageCount ?? '—' }} bultos</dd>
            <dd>
              {{ equipmentDraft.historical.weightValue ?? '—' }}
              {{ equipmentDraft.historical.weightUnit ?? '' }}
            </dd>
            <dd>
              {{ equipmentDraft.historical.volumeValue ?? '—' }}
              {{ equipmentDraft.historical.volumeUnit ?? '' }}
            </dd>
            <dd>{{ equipmentDraft.historical.cargoDescription ?? '' }}</dd>
          </dl>
          <div v-if="equipmentEditable && snapshot.equipment.length > 1" class="sm:col-span-3">
            <DhButton
              variant="secondary"
              size="sm"
              label="Retirar equipo"
              :disabled="!!editor"
              @click="removingEquipment = !removingEquipment"
            />
            <div v-if="removingEquipment" class="grid gap-2 sm:grid-cols-2 mt-2">
              <p class="sm:col-span-2">
                Se retirará el equipo del borrador. Reasigne o confirme la eliminación de sus
                mercancías.
              </p>
              <DhSelect
                v-model="reassignTo"
                label="Reasignar a equipo"
                :options="equipmentOptions.filter((e) => e.value !== activeEquipmentId)"
              />
              <DhSelect
                :model-value="String(deleteEquipmentCargo)"
                label="Eliminar las mercancías asociadas"
                :options="[
                  { value: 'false', label: 'No' },
                  { value: 'true', label: 'Sí' },
                ]"
                @update:model-value="deleteEquipmentCargo = $event === 'true'"
              />
              <DhButton
                label="Confirmar retiro"
                :disabled="
                  !canMutate ||
                  (allLines.some((l) => l.equipmentId === activeEquipmentId) &&
                    !deleteEquipmentCargo &&
                    !reassignTo)
                "
                @click="removeActiveEquipment"
              />
            </div>
          </div>
        </div>
        <div v-if="canEdit && !isFull" class="mb-3 flex justify-end">
          <DhButton
            size="sm"
            :icon="Plus"
            label="Agregar mercancía"
            :disabled="!canOpenEditor"
            @click="addLine(null)"
          />
        </div>
        <div v-if="canEdit && snapshot.teams?.length > 1" class="mt-3 max-w-md">
          <DhSelect
            :model-value="teamId"
            :options="snapshot.teams.map((t) => ({ label: t.name, value: t.id }))"
            searchable
            label="Equipo responsable de la modificación"
            @update:model-value="teamId = String($event) || null"
          />
        </div>
        <p v-if="isFull && !groups.length" class="mt-3 text-sm text-[var(--dh-text-muted)]">
          Registre los equipos del trámite antes de asignar mercancías.
        </p>
        <p v-if="!supported" class="mt-3 text-sm text-[var(--dh-text-muted)]">
          Este expediente no tiene modalidad de carga determinada.
        </p>
        <details
          v-for="group in modalGroups"
          :key="group.id || 'consolidated'"
          :open="group.rows.length > 0 || groups.length === 1"
          class="mt-3 min-w-0 rounded-[var(--dh-radius-xl)] border border-[var(--dh-border)]"
        >
          <summary class="cursor-pointer px-3 py-3 text-sm font-semibold text-[var(--dh-text)]">
            {{ group.title }}
            <span class="ml-2 text-xs font-normal text-[var(--dh-text-muted)]"
              >{{ group.rows.length }} líneas · {{ format(group.totals?.packages) }} bultos</span
            >
          </summary>
          <div class="space-y-3 px-3 pb-3">
            <div
              v-if="isFull && group.totals"
              class="flex flex-wrap gap-3 text-xs text-[var(--dh-text-muted)]"
            >
              <span>{{ format(group.totals.packages) }} bultos</span
              ><span
                >Bruto {{ format(group.totals.grossKg) }} kg /
                {{ format(group.totals.grossLb) }} lb</span
              >
              <span
                >Neto {{ format(group.totals.netKg) }} kg /
                {{ format(group.totals.netLb) }} lb</span
              ><span
                >{{ format(group.totals.volumeCbm) }} CBM /
                {{ format(group.totals.volumeCft) }} CFT</span
              >
            </div>
            <DhButton
              v-if="canEdit"
              size="sm"
              :icon="Plus"
              label="Agregar mercancía"
              :disabled="!canOpenEditor"
              @click="addLine(group.id)"
            />
            <p v-if="!group.rows.length" class="text-sm text-[var(--dh-text-muted)]">
              Sin mercancías registradas.
            </p>
            <DhDataTable
              v-else
              compact
              :columns="columns"
              :rows="group.rows"
              empty-text="Sin líneas de mercancías"
            >
              <template #cell-goods="{ row }"
                ><div
                  v-if="managed && editor?.id === row.id"
                  class="min-w-44 space-y-2"
                  data-cargo-line-editor
                >
                  <DhSelect
                    :model-value="editor.cabysCode"
                    :options="cabysSelectOptions"
                    searchable
                    remote-search
                    :loading="cabysBusy"
                    label="CABYS (opcional)"
                    search-placeholder="Código o descripción"
                    :error="cabysError"
                    @search="cabysQuery = $event"
                    @update:model-value="changeCabys(String($event))"
                  />
                  <DhTextarea
                    v-model="editor.commercialDescription"
                    label="Descripción comercial"
                    :rows="2"
                  />
                </div>
                <div v-else class="max-w-60 whitespace-normal break-words">
                  {{ row.line.commercialDescription || 'Sin descripción' }}
                  <p v-if="row.line.cabysCode" class="mt-1 text-xs text-[var(--dh-text-muted)]">
                    {{ row.line.cabysCode }} · {{ row.line.cabysDescription }}
                  </p>
                </div></template
              >
              <template #cell-packages="{ row }">
                <div v-if="managed && editor?.id === row.id" class="min-w-32 space-y-2">
                  <DhSelect
                    :model-value="editor.packageTypeId"
                    :options="packageOptions"
                    searchable
                    label="Tipo de bulto"
                    @update:model-value="selectPackage(String($event))"
                  /><DhInput
                    v-model="formQuantity"
                    type="number"
                    min="1"
                    label="Cantidad de bultos"
                  />
                </div>
                <span v-else
                  >{{ format(row.line.quantity) }} · {{ row.line.packageName || 'Sin tipo' }}</span
                >
              </template>
              <template #cell-dimensions="{ row }">
                <div v-if="managed && editor?.id === row.id" class="min-w-32 space-y-1">
                  <DhInput v-model="dim.length" label="Largo" type="number" min="0" step="any" />
                  <DhInput v-model="dim.width" label="Ancho" type="number" min="0" step="any" />
                  <DhInput v-model="dim.height" label="Alto" type="number" min="0" step="any" />
                  <DhSelect
                    v-model="dim.unit"
                    label="Unidad"
                    :options="opts(['CM', 'M', 'MM', 'IN', 'FT'])"
                  />
                </div>
                <span v-else>{{
                  row.line.size
                    ? [row.line.size.length, row.line.size.width, row.line.size.height]
                        .map(format)
                        .join(' × ') +
                      ' ' +
                      row.line.size.unit
                    : '—'
                }}</span>
              </template>
              <template #cell-gross="{ row }"
                ><div v-if="managed && editor?.id === row.id" class="min-w-28 space-y-1">
                  <DhInput
                    v-model="formMeasures.gross.value"
                    label="Peso bruto total"
                    type="number"
                    min="0"
                    step="any"
                  />
                  <DhSelect
                    v-model="formMeasures.gross.unit"
                    label="Unidad"
                    :options="opts(['KG', 'LB'])"
                  />
                </div>
                <span v-else
                  >{{
                    format(managed && editor?.id === row.id ? preview?.grossKg : row.grossKg)
                  }}
                  KG</span
                ></template
              >
              <template #cell-net="{ row }"
                ><div v-if="managed && editor?.id === row.id" class="min-w-28 space-y-1">
                  <DhInput
                    v-model="formMeasures.net.value"
                    label="Peso neto total"
                    type="number"
                    min="0"
                    step="any"
                  />
                  <DhSelect
                    v-model="formMeasures.net.unit"
                    label="Unidad"
                    :options="opts(['KG', 'LB'])"
                  />
                </div>
                <span v-else
                  >{{
                    format(managed && editor?.id === row.id ? preview?.netKg : row.netKg)
                  }}
                  KG</span
                ></template
              >
              <template #cell-volume="{ row }"
                ><div
                  v-if="
                    managed &&
                    editor?.id === row.id &&
                    (isFull || ![dim.length, dim.width, dim.height].some((v) => v.trim()))
                  "
                  class="min-w-28 space-y-1"
                >
                  <DhInput
                    v-model="formMeasures.volume.value"
                    label="Volumen total"
                    type="number"
                    min="0"
                    step="any"
                  />
                  <DhSelect
                    v-model="formMeasures.volume.unit"
                    label="Unidad"
                    :options="opts(['CBM', 'CFT'])"
                  />
                </div>
                <span v-else
                  >{{
                    format(managed && editor?.id === row.id ? preview?.volumeCbm : row.volumeCbm)
                  }}
                  CBM</span
                ></template
              >
              <template #cell-stackable="{ row }"
                ><DhSelect
                  v-if="managed && editor?.id === row.id"
                  :model-value="editor.stackable == null ? '' : String(editor.stackable)"
                  :options="flagOptions"
                  label="Estibable"
                  @update:model-value="editor.stackable = $event === '' ? null : $event === 'true'"
                /><span v-else>{{ flagText(row.line.stackable) }}</span></template
              >
              <template #cell-actions="{ row }">
                <div v-if="managed && editor?.id === row.id" class="space-y-1">
                  <DhButton
                    size="sm"
                    label="Aplicar línea"
                    :disabled="!preview || !canMutate || stale"
                    @click="submitEditor"
                  /><DhButton
                    size="sm"
                    variant="secondary"
                    label="Cancelar línea"
                    @click="closeEditor"
                  />
                </div>
                <div v-else class="flex flex-wrap gap-1">
                  <DhButton
                    size="sm"
                    variant="ghost"
                    :icon="Pencil"
                    title="Editar / trasladar"
                    aria-label="Editar o trasladar mercancía"
                    :disabled="!canOpenEditor || !!editor"
                    @click="openEditor(row.line, row.line.equipmentId)"
                  />
                  <DhButton
                    size="sm"
                    variant="ghost"
                    :icon="Copy"
                    title="Duplicar"
                    aria-label="Duplicar mercancía"
                    :disabled="!canOpenEditor || !!editor"
                    @click="openEditor(row.line, row.line.equipmentId, true)"
                  />
                  <DhButton
                    size="sm"
                    variant="ghost"
                    :icon="ArrowUp"
                    title="Subir"
                    aria-label="Subir mercancía"
                    :disabled="!canMutate || stale || !canReorder(row.id, -1)"
                    @click="reorder(row.id, -1)"
                  />
                  <DhButton
                    size="sm"
                    variant="ghost"
                    :icon="ArrowDown"
                    title="Bajar"
                    aria-label="Bajar mercancía"
                    :disabled="!canMutate || stale || !canReorder(row.id, 1)"
                    @click="reorder(row.id, 1)"
                  />
                  <DhButton
                    size="sm"
                    variant="ghost"
                    :icon="Trash2"
                    title="Eliminar"
                    aria-label="Eliminar mercancía"
                    :disabled="!canMutate || stale"
                    @click="
                      managed
                        ? save(allLines.filter((line) => line.id !== row.id))
                        : (removeId = row.id)
                    "
                  />
                </div>
              </template>
            </DhDataTable>
          </div>
        </details>
        <form
          v-if="editor && !managed"
          class="grid min-w-0 gap-3 rounded-xl border border-[var(--dh-border)] p-3"
          @submit.prevent="submitEditor"
        >
          <p v-if="editorError || stale" role="alert" class="text-sm text-red-500">
            {{ editorError || 'La versión cambió. Cierre y actualice el expediente.' }}
          </p>
          <DhSelect
            v-if="isFull && !managed"
            :model-value="editor.equipmentId"
            :options="equipmentOptions"
            label="Equipo de transporte"
            @update:model-value="editor.equipmentId = String($event)"
          />
          <DhSelect
            v-if="!managed && snapshot?.teams && snapshot.teams.length > 1"
            :model-value="teamId"
            :options="snapshot.teams.map((t) => ({ label: t.name, value: t.id }))"
            searchable
            label="Equipo responsable de la modificación"
            @update:model-value="teamId = String($event || '') || null"
          />
          <DhSelect
            :model-value="editor.cabysCode"
            :options="cabysSelectOptions"
            searchable
            remote-search
            :loading="cabysBusy"
            label="CABYS (opcional)"
            search-placeholder="Código, descripción o palabra clave"
            :error="cabysError"
            @search="cabysQuery = $event"
            @update:model-value="changeCabys(String($event))"
          />
          <div v-if="editor.cabysCode" class="flex flex-wrap items-center gap-2 text-sm">
            <span>{{ editor.cabysCode }} · {{ editor.cabysDescription }}</span
            ><DhButton size="sm" variant="ghost" label="Quitar CABYS" @click="clearCabys" />
          </div>
          <DhTextarea
            v-model="editor.commercialDescription"
            label="Descripción comercial"
            :rows="2"
          />
          <div class="grid gap-3 sm:grid-cols-2">
            <DhSelect
              :model-value="editor.packageTypeId"
              :options="packageOptions"
              searchable
              label="Tipo de bulto"
              @update:model-value="selectPackage(String($event))"
            /><DhInput
              v-model="formQuantity"
              label="Cantidad de bultos"
              type="number"
              min="1"
              step="1"
            />
          </div>
          <p v-if="catalogError" role="alert" class="text-sm text-red-500">{{ catalogError }}</p>
          <div
            v-for="field in measureFields.filter(
              (f) =>
                f !== 'volume' ||
                isFull ||
                ![dim.length, dim.width, dim.height].some((v) => v.trim()),
            )"
            :key="field"
            class="grid gap-2 sm:grid-cols-2"
          >
            <DhInput
              v-model="formMeasures[field].value"
              :label="measureNames[field] + ' total'"
              type="number"
              min="0"
              step="any"
            />
            <DhSelect
              v-model="formMeasures[field].unit"
              label="Unidad"
              :options="opts(field === 'volume' ? ['CBM', 'CFT'] : ['KG', 'LB'])"
              @update:model-value="formMeasures[field].unit = String($event)"
            />
          </div>
          <template v-if="!isFull">
            <div class="grid gap-2 sm:grid-cols-4">
              <DhInput
                v-model="dim.length"
                label="Largo unitario"
                type="number"
                min="0"
                step="any"
              /><DhInput
                v-model="dim.width"
                label="Ancho unitario"
                type="number"
                min="0"
                step="any"
              /><DhInput
                v-model="dim.height"
                label="Alto unitario"
                type="number"
                min="0"
                step="any"
              /><DhSelect
                v-model="dim.unit"
                label="Unidad de dimensión"
                :options="opts(['CM', 'M', 'MM', 'IN', 'FT'])"
                @update:model-value="dim.unit = String($event)"
              />
            </div>
            <DhSelect
              :model-value="editor.stackable == null ? 'unknown' : String(editor.stackable)"
              label="Estibable"
              :options="[
                { value: 'unknown', label: 'Sin definir' },
                { value: 'true', label: 'Sí' },
                { value: 'false', label: 'No' },
              ]"
              @update:model-value="
                editor.stackable = $event === 'unknown' ? null : $event === 'true'
              "
            />
          </template>
          <div
            v-if="preview"
            class="rounded-[var(--dh-radius-xl)] border border-[var(--dh-border)] bg-[var(--dh-input)] p-3 text-sm"
          >
            <p class="mb-1 font-semibold">Totales de la línea</p>
            <p>
              Bruto: {{ format(preview.grossKg) + ' ' + 'kg' }} ·
              {{ format(preview.grossLb) + ' ' + 'lb' }}
            </p>
            <p>
              Neto: {{ format(preview.netKg) + ' ' + 'kg' }} ·
              {{ format(preview.netLb) + ' ' + 'lb' }}
            </p>
            <p>
              Volumen: {{ format(preview.volumeCbm) + ' ' + 'CBM' }} ·
              {{ format(preview.volumeCft) + ' ' + 'CFT' }}
            </p>
            <p v-if="airPreview">
              Total aéreo estimado: volumétrico {{ format(airPreview.volumetric) }} kg · cobrable
              {{ format(airPreview.chargeable) }} kg
            </p>
          </div>
          <div class="flex flex-wrap justify-end gap-2">
            <DhButton
              variant="secondary"
              label="Cancelar"
              :disabled="saving"
              @click="closeEditor"
            /><DhButton
              type="submit"
              :label="managed ? 'Aplicar línea' : 'Guardar mercancía'"
              :disabled="!preview || !canMutate || stale"
              :loading="saving"
            />
          </div>
        </form>
        <DhButton
          v-if="canConfirm && canEdit && !snapshot.confirmedAtUtc"
          class="mt-3"
          :label="
            pendingConfirmation
              ? 'Confirmación pendiente de guardar'
              : 'Confirmar datos de la carga'
          "
          :disabled="!canMutate || stale || !cargoComplete(snapshot)"
          :loading="saving"
          @click="save(allLines, true)"
        />
        <template v-if="managed && canEdit" #footer>
          <div class="flex justify-end gap-2">
            <DhButton variant="secondary" label="Cancelar" @click="closeDetails" />
            <DhButton
              label="Aplicar cambios"
              :disabled="!canMutate || (!!editor && !preview) || !!removeId || !equipmentValid"
              @click="applyDetails"
            />
          </div>
        </template>
      </DhModal>
    </template>

    <DhModal
      :open="!!removeId"
      priority
      title="Eliminar mercancía"
      @close="!saving && (removeId = null)"
    >
      <p v-if="error || stale" role="alert" class="text-sm text-red-500">
        {{ error || 'La versión cambió. Cierre y actualice.' }}
      </p>
      <p class="text-sm">¿Eliminar esta línea del expediente? Se recalcularán los totales.</p>
      <div class="mt-4 flex flex-wrap justify-end gap-2">
        <DhButton
          label="Cancelar"
          variant="secondary"
          :disabled="saving"
          @click="removeId = null"
        /><DhButton
          label="Eliminar"
          variant="danger"
          :disabled="!canMutate || stale"
          :loading="saving"
          @click="removeLine"
        />
      </div>
    </DhModal>
  </DhCard>
</template>
