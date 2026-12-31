<script setup lang="ts">
import { useToastStore } from '@/core/stores/toastStore'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { MessageSquareText, Plus, UsersRound, RefreshCw } from 'lucide-vue-next'
import { DhButton, DhInput, DhSelect, DhMultiSelect } from '@/shared/components/atoms'
import { crmError, crmPath, crmRequest, crmUuid, type CrmRow } from '../services/crmApi'
import { crmAgreementDrafts, type CrmAgreementDraft } from '../model/crmAgreementParser'
import { useAuthStore } from '@/core/stores/authStore'
import { useCrmDraftAutosave } from '../utils/crmDraftAutosave'

const toast = useToastStore()

const props = defineProps<{
  activityId: string
  accountId?: string | null
  canManage: boolean
  parentSubject?: string
}>()

const auth = useAuthStore()
const canCompleteCommitments = computed(() => props.canManage &&
  (auth.hasScope('crm.followup.manage') || auth.hasScope('crm.task.manage')))
const commitments = ref<CrmRow[]>([])
const updatingCommitmentId = ref('')
const notes = ref<CrmRow[]>([])
const participants = ref<CrmRow[]>([])
const contacts = ref<CrmRow[]>([])
const internalDirectory = ref<Array<{ id: string; displayName: string; userName: string }>>([])
const internalQuery = ref('')
const selectedInternalIds = ref<string[]>([])
const internalLoading = ref(false)
const internalChoices = computed(() => internalDirectory.value
  .filter(user => !participants.value.some(p => String(p.userId ?? '') === user.id))
  .map(user => ({ value: user.id, label: user.displayName || user.userName || user.id })))
async function searchInternalUsers() {
  if (internalLoading.value) return
  internalLoading.value = true
  try {
    const result = await crmRequest<{ items: Array<{ id: string; displayName: string; userName: string }> }>(
      crmPath('calendar/invitees') + '?page=1&pageSize=100&search=' +
      encodeURIComponent(internalQuery.value.trim()))
    const map = new Map(internalDirectory.value.map(user => [user.id, user]))
    for (const item of result.items ?? []) map.set(item.id, item)
    internalDirectory.value = [...map.values()]
  } catch (cause) { error.value = crmError(cause) }
  finally { internalLoading.value = false }
}
async function removeInternalInvitee(participant: CrmRow) {
  if (!props.canManage || saving.value || !participant.userId) return
  saving.value = true
  error.value = ''
  try {
    await crmRequest(crmPath('activities', props.activityId,
      'participants/' + String(participant.id)), 'DELETE')
    message.value = 'Invitación retirada. Ya no se enviarán sus recordatorios.'
    toast.success(message.value)
    await load()
  } catch (cause) {
    error.value = crmError(cause)
    toast.backendError(cause, 'No se pudo retirar la invitación')
  }
  finally { saving.value = false }
}
async function inviteInternalUsers() {
  if (!props.canManage || saving.value || !selectedInternalIds.value.length) return
  saving.value = true
  error.value = ''
  let invited = 0
  try {
    for (const userId of selectedInternalIds.value) {
      await crmRequest(crmPath('activities',props.activityId,'participants'), 'POST', {
        contactId: null, userId, participantName: null, role: 'RESPONSIBLE',
      }, crmUuid())
      invited++
    }
    selectedInternalIds.value = []
    message.value = 'Usuarios invitados a esta actividad.'
    toast.success(message.value)
    await load()
  } catch (cause) {
    error.value = crmError(cause)
    if (invited) toast.backendWarning(cause, undefined, `Invitaciones registradas antes del fallo: ${invited}`)
    else toast.backendError(cause, 'No se pudieron registrar las invitaciones')
    await load()
  }
  finally { saving.value = false }
}
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const message = ref('')
const note = ref('')
const noteCommitments = ref<CrmAgreementDraft[]>([])
const noteToConvert = ref<string | null>(null)
const savedNoteDrafts = ref<CrmAgreementDraft[]>([])
function openSavedNote(entry: CrmRow) {
  const id = String(entry.id)
  if (noteToConvert.value === id) {
    noteToConvert.value = null
    return
  }
  savedNoteDrafts.value = crmAgreementDrafts(String(entry.noteText ?? ''),
    entry.createdAt ? new Date(String(entry.createdAt)) : new Date())
  noteToConvert.value = id
}
async function scheduleSavedNote() {
  if (saving.value || !noteToConvert.value || !savedNoteDrafts.value.length) return
  if (savedNoteDrafts.value.some(x => !x.title.trim() || !x.dueLocal ||
      !Number.isFinite(new Date(x.dueLocal).getTime()) ||
      new Date(x.dueLocal).getTime() <= Date.now())) {
    error.value = 'Para convertir el acuerdo, confirmá una fecha futura válida.'
    return
  }
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    const commitments = savedNoteDrafts.value.map(x => ({
      subject: x.title.trim(), dueAt: new Date(x.dueLocal).toISOString()
    }))
    await crmRequest(
      crmPath('activities', props.activityId, 'notes/' + noteToConvert.value + '/commitments'),
      'POST', {commitments}, crmUuid())
    message.value = 'Compromiso(s) agregados al calendario del cliente y vendedor.'
    toast.success(message.value)
    noteToConvert.value = null
    await load()
  } catch (cause) {
    error.value = crmError(cause)
    toast.backendError(cause, 'No se pudieron agendar los compromisos de la nota')
  } finally {saving.value = false}
}
watch(note, (text) => {
  // Ordinary observations must remain saveable without a deadline.
  // Only explicitly dated sentences or named agreements become calendar drafts.
  const parsed=crmAgreementDrafts(text).filter(item =>
    Boolean(item.dueLocal) || /^\s*(acuerdos?|compromisos?)\b/i.test(item.source))
  noteCommitments.value=parsed.map(item => {
    const old=noteCommitments.value.find(x=>x.source===item.source)
    return old ? {...item,title:old.title,dueLocal:old.dueLocal,
      hasExplicitTime:old.hasExplicitTime} : item
  })
})
const noteHasDueErrors = computed(() => noteCommitments.value.some(item =>
  !item.title.trim() || !item.dueLocal ||
  !Number.isFinite(new Date(item.dueLocal).getTime()) ||
  new Date(item.dueLocal).getTime() <= Date.now()))
const showParticipantForm = ref(false)
const participantName = ref('')
const selectedContactIds = ref<string[]>([])
const role = ref('ATTENDEE')
const noteAutosave = useCrmDraftAutosave({
  scope: () => 'activity-note:' + props.activityId,
  capture: () => ({ text: note.value, commitments: noteCommitments.value }),
  apply: (snapshot) => {
    note.value = snapshot.text
    noteCommitments.value = snapshot.commitments ?? []
  },
})
const participantAutosave = useCrmDraftAutosave({
  scope: () => 'activity-participants:' + props.activityId,
  enabled: () => showParticipantForm.value,
  capture: () => ({ name: participantName.value, contacts: selectedContactIds.value, role: role.value }),
  apply: (snapshot) => {
    participantName.value = snapshot.name
    selectedContactIds.value = snapshot.contacts ?? []
    role.value = snapshot.role
  },
})
watch(showParticipantForm, opened => {
  if (opened) participantAutosave.begin()
  else participantAutosave.stop()
})
let generation = 0

const linkedContactIds = computed(() =>
  new Set(participants.value.map(participant => String(participant.contactId ?? '')).filter(Boolean)))
const contactChoices = computed(() => contacts.value
  .map(contact => ({
    value: String(contact.contactId ?? contact.id),
    label: String(contact.name ?? contact.fullName ?? contact.displayName ?? 'Contacto'),
  }))
  .filter(option => option.value && option.value !== 'undefined' &&
    !linkedContactIds.value.has(option.value)))
const labelForContact = (id: unknown) =>
  contacts.value.find(x => String(x.contactId ?? x.id) === String(id))?.name ?? 'Contacto de la cuenta'
const roleLabel = (value: unknown) =>
  ({ORGANIZER:'Organizador',RESPONSIBLE:'Responsable',ATTENDEE:'Asistente',GUEST:'Invitado'} as Record<string,string>)[String(value)] ?? String(value ?? 'Participante')
// The CRM API resolves only invitees of this authorized activity through Auth.
const participantLabel = (row: CrmRow) => {
  if (row.userId) {
    const id = String(row.userId)
    const known = internalDirectory.value.find(x => x.id === id)
    return String(row.internalUserName || known?.displayName || known?.userName ||
      'Usuario interno (' + id.slice(0, 8) + ')')
  }
  return String(row.contactId ? labelForContact(row.contactId) : row.participantName || 'Participante')
}
const initials = (name: string) => name.trim().split(/\s+/).slice(0,2).map(x => x.slice(0,1)).join('').toLocaleUpperCase('es')
const formattedDate = (value: unknown) => {
  const time = value ? new Date(String(value)) : null
  return time && Number.isFinite(time.getTime())
    ? new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' }).format(time)
    : ''
}

async function load() {
  if (!props.activityId) return
  const request = ++generation
  loading.value = true
  error.value = ''
  const calls = [
    crmRequest<CrmRow[]>(crmPath('activities',props.activityId,'notes')),
    crmRequest<CrmRow[]>(crmPath('activities',props.activityId,'participants')),
    props.accountId
      ? crmRequest<CrmRow[]>(crmPath('accounts',props.accountId,'contacts'))
      : Promise.resolve([] as CrmRow[]),
    crmRequest<CrmRow[]>(crmPath('activities',props.activityId,'commitments')),
  ]
  const results = await Promise.allSettled(calls)
  if (request !== generation) return
  if (results[0]?.status === 'fulfilled') notes.value = results[0].value
  if (results[1]?.status === 'fulfilled') participants.value = results[1].value
  if (results[2]?.status === 'fulfilled') contacts.value = results[2].value.map(row => row.contact ? row.contact as CrmRow : row)
  if (results[3]?.status === 'fulfilled') commitments.value = results[3].value
  if (results.some(x => x.status === 'rejected'))
    error.value = 'No se pudo consultar toda la información. Revisá tus permisos y actualizá.'
  loading.value = false
}

async function addParticipant() {
  if (saving.value || !props.canManage || !props.activityId) return
  error.value = ''
  message.value = ''
  const byContact = Boolean(props.accountId)
  const ids = [...new Set(selectedContactIds.value)]
    .filter(id => !linkedContactIds.value.has(id))
  if (byContact ? !ids.length : !participantName.value.trim()) {
    error.value = 'Seleccioná contactos de la cuenta o ingresá el nombre del participante.'
    return
  }
  if (byContact && ids.some(id => !contactChoices.value.some(option => option.value === id))) {
    error.value = 'Los contactos seleccionados deben pertenecer a esta cuenta.'
    return
  }
  saving.value = true
  let added = 0
  try {
    // The existing CRM endpoint creates one participant per request.
    // Persist each selected contact without duplicating an existing participant.
    for (const id of (byContact ? ids : [null])) {
      await crmRequest<CrmRow>(crmPath('activities',props.activityId,'participants'), 'POST', {
        contactId: byContact ? id : null,
        userId: null,
        participantName: byContact ? null : participantName.value.trim(),
        role: role.value
      }, crmUuid())
      added++
    }
    participantAutosave.commit()
    selectedContactIds.value = []
    participantName.value = ''
    role.value = 'ATTENDEE'
    showParticipantForm.value = false
    await load()
    message.value = added === 1 ? 'Participante agregado a la actividad.' :
      added + ' participantes agregados a la actividad.'
    toast.success(message.value)
  } catch (cause) {
    if (added) toast.backendWarning(cause, undefined, `Participantes agregados antes del fallo: ${added}`)
    else toast.backendError(cause, 'No se pudieron agregar los participantes')
    // Preserve successful writes and reflect partial completion to avoid retries
    // that would create duplicate participants.
    if (added) await load()
    error.value = crmError(cause) +
      (added ? ' Se agregaron ' + added + ' participantes antes del error.' : '')
    selectedContactIds.value = selectedContactIds.value
      .filter(id => !linkedContactIds.value.has(id))
  } finally { saving.value = false }
}
async function toggleCommitment(item: CrmRow) {
  if (!canCompleteCommitments.value || updatingCommitmentId.value) return
  updatingCommitmentId.value = String(item.id)
  error.value = ''
  message.value = ''
  try {
    const completed = item.status === 'Completed'
    await crmRequest(crmPath('followups', String(item.id), completed ? 'reopen' : 'complete'), 'POST',
      completed
        ? { expectedVersion: item.rowVersion, reason: 'Reapertura del compromiso desde la actividad principal' }
        : { expectedVersion: item.rowVersion, outcome: 'Compromiso cumplido', nextFollowupAt: null },
      crmUuid())
    message.value = completed ? 'Compromiso reabierto.' : 'Compromiso completado.'
    toast.success(message.value)
    await load()
  } catch (cause) {
    error.value = crmError(cause)
    toast.backendError(cause, item.status === 'Completed' ? 'No se pudo reabrir el compromiso' : 'No se pudo completar el compromiso')
  }
  finally { updatingCommitmentId.value = '' }
}
async function addNote() {
  if (saving.value || !props.canManage || !note.value.trim()) return
  if (noteHasDueErrors.value) {
    error.value = 'Confirmá una fecha futura para cada acuerdo antes de guardar.'
    return
  }
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    const items=noteCommitments.value.map(item=>({
      subject:item.title.trim(),dueAt:new Date(item.dueLocal).toISOString(),
    }))
    const saved=await crmRequest<CrmRow & {createdCommitments?: CrmRow[]}>(
      crmPath('activities',props.activityId,'notes'),'POST',{
        noteText: note.value.trim(),agreementCommitments:items,
      },crmUuid())
    if (saved?.id) notes.value=[...notes.value,saved]
    noteAutosave.commit()
    note.value=''
    noteCommitments.value=[]
    noteAutosave.begin()
    message.value=items.length
      ? 'Observación guardada y '+items.length+' compromiso(s) agregado(s) al calendario del cliente y vendedor.'
      : 'Observación agregada.'
    toast.success(message.value)
    await load()
  } catch(cause) {
    error.value = crmError(cause)
    toast.backendError(cause, 'No se pudo guardar la observación de la actividad')
  } finally { saving.value = false }
}
watch(() => [props.activityId, props.accountId], () => {
  noteAutosave.stop(); participantAutosave.stop()
  note.value = ''; noteCommitments.value = []
  participants.value = []
  participantName.value = ''; selectedContactIds.value = []; selectedInternalIds.value = []; role.value = 'ATTENDEE'
  noteAutosave.begin()
  void load()
}, { immediate: true })

// Keep invitee names/memberships current after SignalR notifications and reconnects.
function refreshSharedActivity(event: Event) {
  const detail = (event as CustomEvent<{ endpoint?: string; entityType?: string }>).detail
  const endpoint = String(detail?.endpoint ?? '').toLowerCase()
  const type = String(detail?.entityType ?? '').toLowerCase()
  if (event.type === 'dhole:notification:realtime-connected' ||
      (event.type === 'dhole:notification:received' && ['activity', 'followup'].includes(type)) ||
      (event.type === 'dhole:data:changed' && /\/api\/crm\/activities/.test(endpoint)))
    void load()
}
onMounted(() => {
  window.addEventListener('dhole:data:changed', refreshSharedActivity)
  window.addEventListener('dhole:notification:received', refreshSharedActivity)
  window.addEventListener('dhole:notification:realtime-connected', refreshSharedActivity)
})
onUnmounted(() => {
  window.removeEventListener('dhole:data:changed', refreshSharedActivity)
  window.removeEventListener('dhole:notification:received', refreshSharedActivity)
  window.removeEventListener('dhole:notification:realtime-connected', refreshSharedActivity)
})
</script>

<template>
  <section class="space-y-3" data-crm-activity-collaboration>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-bold">Personas y observaciones</h2>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Registrá quién participará y conservá el historial de la gestión.</p>
      </div>
      <DhButton :icon="RefreshCw" label="Actualizar" variant="secondary" size="sm" :loading="loading" @click="load" />
    </div>
    <p v-if="error" role="alert" class="rounded-xl border border-red-500/30 p-3 text-sm text-red-500">{{ error }}</p>
    <p v-if="message" role="status" class="text-sm text-[var(--dh-primary)]">{{ message }}</p>
    <p v-if="noteAutosave.status.value !== 'idle' || participantAutosave.status.value !== 'idle'" role="status" class="text-xs text-[var(--dh-text-muted)]">Borrador de observaciones o participantes guardado. Podés retomarlo después.</p>
    <div class="grid gap-4 lg:grid-cols-2">
      <article class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <UsersRound class="h-5 w-5 text-[var(--dh-primary)]" />
            <h3 class="font-bold">Participantes</h3>
            <span class="rounded-full bg-[var(--dh-shell)] px-2 py-0.5 text-xs">{{ participants.length }}</span>
          </div>
          <DhButton v-if="canManage" :icon="Plus" :label="showParticipantForm ? 'Cerrar' : 'Añadir'"
            size="sm" variant="secondary" @click="showParticipantForm=!showParticipantForm" />
        </div>
        <form v-if="showParticipantForm && canManage" class="mt-4 space-y-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4"
          @submit.prevent="addParticipant">
          <DhMultiSelect v-if="accountId && contacts.length"
            v-model="selectedContactIds" label="Contactos de la cuenta"
            :options="contactChoices" placeholder="Seleccionar participantes"
            search-placeholder="Buscar contacto..."
            empty-text="Todos los contactos de la cuenta ya están vinculados." />
          <p v-else-if="accountId" class="text-xs text-amber-600">Agregá contactos a esta cuenta para seleccionarlos.</p>
          <DhInput v-else v-model="participantName" label="Nombre del participante" placeholder="Nombre y apellidos" />
          <DhSelect v-model="role" label="Participación"
            :options="[{value:'ORGANIZER',label:'Organizador'},{value:'RESPONSIBLE',label:'Responsable'},{value:'ATTENDEE',label:'Asistente'},{value:'GUEST',label:'Invitado'}]" />
          <div class="flex justify-end gap-2">
            <DhButton label="Cancelar" variant="secondary" size="sm" @click="showParticipantForm=false" />
            <DhButton :label="accountId ? 'Guardar participantes' : 'Guardar participante'" size="sm" type="submit" :loading="saving" />
          </div>
        </form>
        <form v-if="canManage && (auth.hasScope('crm.activity.create') || auth.hasScope('crm.followup.manage'))"
          class="mt-3 space-y-2 rounded-xl border border-[var(--dh-border)] p-3"
          @submit.prevent="inviteInternalUsers">
          <p class="text-sm font-semibold">Invitar usuarios del sistema</p>
          <p class="text-xs text-[var(--dh-text-muted)]">Las asistentes invitadas tendrán esta actividad en su agenda y recibirán sus recordatorios.</p>
          <div class="flex gap-2">
            <input v-model.trim="internalQuery" class="crm-input min-w-0 flex-1" placeholder="Nombre de la asistente o compañero"
              @keyup.enter.prevent="searchInternalUsers" />
            <DhButton label="Buscar" size="sm" variant="secondary" :loading="internalLoading"
              @click="searchInternalUsers" />
          </div>
          <DhMultiSelect v-model="selectedInternalIds" label="Usuarios internos" :options="internalChoices"
            placeholder="Seleccionar usuarios" search-placeholder="Buscar usuarios..."
            empty-text="Buscá usuarios activos de Auth." />
          <DhButton label="Enviar invitaciones" size="sm" type="submit"
            :disabled="!selectedInternalIds.length" :loading="saving" />
        </form>
        <p v-if="!participants.length && !loading" class="mt-5 rounded-xl border border-dashed border-[var(--dh-border)] px-4 py-7 text-center text-sm text-[var(--dh-text-muted)]">
          No hay participantes todavía. Usá «Añadir» para registrar al primero.
        </p>
        <ul v-else class="mt-3 space-y-2">
          <li v-for="person in participants" :key="person.id"
            class="flex items-center gap-3 rounded-xl border border-[var(--dh-border)] px-3 py-3">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dh-primary)]/10 text-xs font-bold text-[var(--dh-primary)]">
              {{ initials(participantLabel(person)) }}
            </span>
            <span class="min-w-0 flex-1">
              <strong class="block truncate text-sm">{{ participantLabel(person) }}</strong>
              <span class="text-xs text-[var(--dh-text-muted)]">
                {{ person.userId ? 'Invitado interno' : person.contactId ? 'Contacto externo' : 'Participante externo' }}
                · {{ person.userId ? 'Invitado' : roleLabel(person.role) }}
              </span>
            </span>
            <DhButton v-if="canManage && person.userId" label="Retirar invitación"
              size="sm" variant="secondary" :disabled="saving"
              @click="removeInternalInvitee(person)" />
          </li>
        </ul>
      </article>
      <article class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
        <div class="flex items-center gap-2">
          <MessageSquareText class="h-5 w-5 text-[var(--dh-primary)]" />
          <h3 class="font-bold">Observaciones</h3>
          <span class="rounded-full bg-[var(--dh-shell)] px-2 py-0.5 text-xs">{{ notes.length }}</span>
        </div>
        <form v-if="canManage" class="mt-4 space-y-3" @submit.prevent="addNote">
          <label class="block space-y-2 text-sm font-semibold">Minuta y observaciones
            <textarea v-model="note" rows="10" maxlength="20000"
              class="w-full min-h-52 resize-y rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3 text-sm text-[var(--dh-text)]"
              placeholder="Redactá la minuta de la reunión, acuerdos y notas de seguimiento." />
          </label>
          <div v-if="noteCommitments.length" class="space-y-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-3">
            <p class="text-sm font-bold">Registrar acuerdos como compromisos</p>
            <p class="text-xs text-[var(--dh-text-muted)]">
              Cada acuerdo se agregará al calendario del cliente y del vendedor. Revisá la fecha y hora:
              09:00 es una sugerencia cuando el cliente no indicó una hora.
            </p>
            <div v-for="(item,index) in noteCommitments" :key="index" class="space-y-2 rounded-lg border border-[var(--dh-border)] p-2">
              <label class="block text-xs font-semibold">Acuerdo {{ index+1 }}
                <input v-model.trim="item.title" maxlength="250" required
                  class="mt-1 w-full rounded-lg border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 text-sm text-[var(--dh-text)]" />
              </label>
              <label class="block text-xs font-semibold">Fecha límite
                <input v-model="item.dueLocal" type="datetime-local" required
                  class="mt-1 w-full rounded-lg border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 text-sm text-[var(--dh-text)]" />
              </label>
              <p v-if="!item.dueLocal" class="text-xs text-amber-600">No se detectó fecha. Elegí la fecha del compromiso.</p>
            </div>
          </div>
          <div class="flex justify-end">
            <DhButton :label="noteCommitments.length ? 'Guardar acuerdos en calendario' : 'Guardar observación'"
              type="submit" size="sm" :loading="saving"
              :disabled="!note.trim() || noteHasDueErrors" />
          </div>
        </form>
        <p v-if="!notes.length && !loading" class="mt-4 rounded-xl border border-dashed border-[var(--dh-border)] px-4 py-7 text-center text-sm text-[var(--dh-text-muted)]">No hay observaciones registradas.</p>
        <ol v-else class="mt-4 space-y-3">
          <li v-for="entry in notes" :key="entry.id" class="border-l-2 border-[var(--dh-primary)]/40 py-1 pl-3">
            <p class="whitespace-pre-wrap break-words text-sm">{{ entry.noteText ?? entry.text ?? 'Observación' }}</p>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ formattedDate(entry.createdAt) }}</p>
            <button v-if="canManage && !String(entry.noteText ?? '').startsWith('[Historial de edición]') && crmAgreementDrafts(String(entry.noteText ?? '')).some(x => x.dueLocal)"
              type="button" class="mt-2 text-xs font-semibold text-[var(--dh-primary)] underline"
              @click="openSavedNote(entry)">
              {{ noteToConvert===entry.id ? 'Cerrar conversión' : 'Registrar acuerdos anteriores en calendario' }}
            </button>
            <form v-if="noteToConvert===entry.id"
              class="mt-3 space-y-2 rounded-lg border border-[var(--dh-border)] bg-[var(--dh-shell)] p-3"
              @submit.prevent="scheduleSavedNote">
              <p class="text-xs text-[var(--dh-text-muted)]">Confirmá las fechas de los acuerdos anteriores para crear sus compromisos.</p>
              <div v-for="(item,index) in savedNoteDrafts" :key="index" class="space-y-2">
                <input v-model.trim="item.title" maxlength="250" required aria-label="Acuerdo anterior"
                  class="w-full rounded-lg border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 text-sm text-[var(--dh-text)]" />
                <input v-model="item.dueLocal" type="datetime-local" required aria-label="Fecha límite del acuerdo anterior"
                  class="w-full rounded-lg border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 text-sm text-[var(--dh-text)]" />
              </div>
              <DhButton type="submit" label="Agregar al calendario" size="sm" :loading="saving" />
            </form>
          </li>
        </ol>
      </article>
    </div>
    <article class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
      <h3 class="text-base font-bold">Compromisos derivados de esta actividad</h3>
      <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Actividad principal: {{ parentSubject || activityId }}.</p>
      <p v-if="!commitments.length" class="mt-3 text-sm text-[var(--dh-text-muted)]">No hay compromisos vinculados todavía.</p>
      <ul v-else class="mt-3 space-y-2">
        <li v-for="item in commitments" :key="item.id" class="flex items-start gap-3 rounded-xl border border-[var(--dh-border)] p-3">
          <input type="checkbox" class="mt-1 h-4 w-4 accent-[var(--dh-primary)]"
            :aria-label="'Marcar compromiso '+item.subject" :checked="item.status === 'Completed'"
            :disabled="!canCompleteCommitments || !!updatingCommitmentId || item.status === 'Cancelled'"
            @change="toggleCommitment(item)" />
          <div class="min-w-0 flex-1">
            <RouterLink :to="'/crm/followups/'+encodeURIComponent(String(item.id))" class="text-sm font-bold hover:text-[var(--dh-primary)]">{{ item.subject }}</RouterLink>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
              {{ formattedDate(item.dueAt) }} · {{ item.status === 'Completed' ? 'Completado' : item.status === 'Overdue' ? 'Vencido' : item.status === 'Cancelled' ? 'Cancelado' : 'Pendiente' }}
            </p>
          </div>
        </li>
      </ul>
    </article>
  </section>
</template>
