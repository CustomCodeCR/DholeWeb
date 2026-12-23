<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { unresolvedIdtraSearch, pricingIdtraMode } from '@/modules/pricing/utils/pricingIdtraSearchPolicy'
import { CircleCheck, FileCheck2 } from 'lucide-vue-next'
import { DhButton, DhInput, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { PricingService } from '@/core/services/pricingService'
import type { RateDto } from '@/core/interfaces/pricing'
import { operationsApi } from '@/modules/operations/services/operationsApi'
import { useAuthStore } from '@/core/stores/authStore'
import { historicalIdtra } from '@/modules/pricing/utils/rateOperationsIdtras'
import { reservePricingIdtra } from '@/modules/pricing/utils/usePricingIdtraLookup'
import { useModalStore } from '@/core/stores/modalStore'
import { useToastStore } from '@/core/stores/toastStore'

const props = defineProps<{
  rate: RateDto
  onSaved?: () => void | Promise<void>
}>()

const modalStore = useModalStore()
const toastStore = useToastStore()
const form = reactive({
  otherReferences: props.rate.otherReferences?.trim() ?? '',
  observations: '',
  saving: false,
})

const auth = useAuthStore()
const existingIdtra = computed(() => historicalIdtra(props.rate.operationalIdtraOverride ? props.rate.operationalIdtraNumber : props.rate.idtraNumber))
const search = ref('')
const candidates = ref<Array<{ id: string; idtra: string; modalityCode: string; version: number }>>([])
const selection = ref('')
const reserved = ref('')
const reservedCaseId = ref<string>()
const searchUnresolved = computed(() => unresolvedIdtraSearch(search.value, selection.value, ''))
watch(search, () => { candidates.value = []; selection.value = ''; linkError.value = '' }, { flush: 'sync' })
function clearSearch() { search.value = ''; candidates.value = []; selection.value = ''; linkError.value = '' }
const linking = ref(false)
const linkError = ref('')
const canLink = computed(() => ['Pricing', 'SuperAdmin', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role))
  && auth.hasScope('pricing.idtra.search') && auth.hasScope('pricing.idtra.link')
  && auth.hasScope('operations.pricing.quote.link'))

async function searchIdtra() {
  if (!canLink.value || linking.value || !props.rate.clientAccountId || !search.value.trim()) return
  linking.value = true; linkError.value = ''; selection.value = ''; candidates.value = []
  try {
    candidates.value = await operationsApi.pricingIdtraCandidates(props.rate.clientAccountId, pricingIdtraMode(props.rate), search.value.trim(), props.rate.id)
    if (!candidates.value.length) linkError.value = 'No se encontraron expedientes compatibles.'
  } catch { linkError.value = 'No se pudieron consultar los IDTRA autorizados.' }
  finally { linking.value = false }
}
async function reserveIdtra() {
  const target = candidates.value.find(row => row.id === selection.value)
  if (!target || !canLink.value || linking.value) throw new Error('Seleccione un expediente compatible.')
  linking.value = true; linkError.value = ''
  try {
    await reservePricingIdtra(props.rate.id, target, reserved.value || existingIdtra.value)
    reserved.value = target.idtra
    reservedCaseId.value = target.id
    clearSearch()
  } catch (error) { linkError.value = 'No se pudo reservar el IDTRA. Reintente la selección o borre la selección.'; throw error }
  finally { linking.value = false }
}

async function submit() {
  if (form.saving || linking.value || searchUnresolved.value) return
  if (form.observations.trim().length > 2000) {
    toastStore.warning('Observaciones demasiado extensas', 'Máximo 2000 caracteres para apertura de trámite.')
    return
  }
  if (form.otherReferences.length > 2000) {
    toastStore.warning('Referencias inválidas', 'Máximo 2000 caracteres para otras referencias.')
    return
  }
  if (
    props.rate.rateType === 'Tariff'
    && String(props.rate.clientName ?? '').toLocaleUpperCase().includes('TARIFARIO')
  ) {
    toastStore.warning(
      'El tarifario maestro no se acepta',
      'Use “Aplicar a cliente” para crear una QUO del cliente. La aceptación se registra después sobre esa nueva QUO.',
    )
    return
  }

  try {
    form.saving = true
    if (selection.value) await reserveIdtra()
    await PricingService.setRateStatus(props.rate.id, {
      status: 'AcceptedByClient',
      otherReferences: form.otherReferences.trim(),
      observations: form.observations.trim() || null,
      expectedOperationalIdtraCaseId: reservedCaseId.value,
    })
    toastStore.success('Tarifa aceptada por el cliente', reserved.value || existingIdtra.value ? 'Se reutilizará el IDTRA existente.' : 'Operations generará automáticamente la apertura.')
    modalStore.close()
    await props.onSaved?.()
  } catch (error) {
    toastStore.backendError(error, 'No se pudo aceptar la tarifa.')
  } finally {
    form.saving = false
  }
}
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit">
    <div class="rounded-[24px] border border-emerald-500/25 bg-emerald-500/10 p-4">
      <div class="flex items-start gap-3">
        <span class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
          <CircleCheck class="h-5 w-5" />
        </span>
        <div class="min-w-0">
          <p class="text-sm font-black text-[var(--dh-text)]">Confirmar aceptación del cliente</p>
          <p class="mt-1 text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">
            Esta acción corresponde a una QUO específica del cliente. Si no existe un IDTRA vinculado, Operations generará la apertura automáticamente.
          </p>
        </div>
      </div>
    </div>

    <div class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
      <div class="mb-4 flex items-center gap-2 text-xs font-black text-[var(--dh-primary)]">
        <FileCheck2 class="h-4 w-4" />
        {{ rate.quoNumber || rate.rateCode }}
      </div>
      <p v-if="existingIdtra || reserved" class="text-sm font-semibold">IDTRA actual: {{ reserved || existingIdtra }}</p>
      <div v-if="canLink" class="space-y-2">
        <div class="flex flex-wrap items-end gap-2">
          <div class="min-w-0 flex-1"><DhInput v-model="search" label="Buscar IDTRA (opcional)" placeholder="Número de IDTRA" :disabled="form.saving || linking" /></div>
          <DhButton type="button" label="Buscar" variant="secondary" :loading="linking" :disabled="form.saving || linking || !search.trim()" @click="searchIdtra" />
        </div>
        <DhSelect v-if="candidates.length" searchable v-model="selection" label="IDTRA existente (opcional)" :disabled="form.saving || linking" :options="candidates.map(row => ({ value: row.id, label: row.idtra + ' · ' + row.modalityCode }))" />
        <DhButton v-if="search.trim()" type="button" label="Cancelar búsqueda" variant="secondary" :disabled="form.saving || linking" @click="clearSearch" />
        <DhButton v-if="selection" type="button" label="Quitar selección" variant="secondary" :disabled="form.saving || linking" @click="selection = ''; linkError = ''" />
        <p v-if="linkError" role="alert" class="text-xs font-semibold">{{ linkError }}</p>
      </div>
      <div class="mt-4">
        <DhTextarea
          v-model="form.otherReferences"
          label="Otras referencias internas (opcional)"
          placeholder="BL, HBL, contenedor, PO u otras referencias"
          :rows="2"
        />
        <p class="mt-2 text-xs text-[var(--dh-text-muted)]">Estas referencias no se sincronizan con Dynamics.</p>
      </div>
      <div class="mt-4">
        <DhTextarea v-model="form.observations" label="Observaciones para apertura de trámite (opcional)" :rows="4" maxlength="2000" placeholder="Instrucciones del cliente o condiciones especiales para aperturas" />
        <p class="mt-2 text-xs text-[var(--dh-text-muted)]">Se incluirán en el correo de apertura de trámite cuando corresponda.</p>
      </div>
    </div>

    <div class="flex justify-end gap-2">
      <DhButton
        type="button"
        label="Cancelar"
        variant="secondary"
        :disabled="form.saving || linking"
        @click="modalStore.close()"
      />
      <DhButton
        type="submit"
        label="Aceptar tarifa"
        :loading="form.saving"
        :disabled="form.saving || linking || searchUnresolved"
      />
    </div>
  </form>
</template>
