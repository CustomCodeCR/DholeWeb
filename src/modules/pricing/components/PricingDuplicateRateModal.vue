<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Copy, FileSearch2, Route } from 'lucide-vue-next'
import { DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { usePricingIdtraLookup } from '@/modules/pricing/utils/usePricingIdtraLookup'
import PricingCrmClientSelect from './PricingCrmClientSelect.vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { PricingService } from '@/core/services/pricingService'
import { useModalStore } from '@/core/stores/modalStore'
import { useToastStore } from '@/core/stores/toastStore'
import type { RateDto } from '@/core/interfaces/pricing'
import { rateDisplayName, routeLabel, toDateInput } from '@/modules/pricing/utils/pricingFormat'

const props = defineProps<{
  rate: RateDto
  onDuplicated?: () => void | Promise<void>
}>()

const router = useRouter()
const modalStore = useModalStore()
const toastStore = useToastStore()

const isMasterTariff = computed(() =>
  props.rate.rateType === 'Tariff'
  && String(props.rate.clientName ?? '').toLocaleUpperCase().includes('TARIFARIO'),
)
const duplicationMode = ref<'identical' | 'editable'>('editable')
const form = reactive({
  validFrom: toDateInput(props.rate.validFrom),
  validTo: toDateInput(props.rate.validTo),
  executiveName: props.rate.executiveName ?? '',
  submitted: false,
  saving: false,
})

const selectedClientId = ref('')
const client = ref<{ id: string; kind?: 'account' | 'lead'; displayName: string;
  executiveName: string; isCastroFallasExecutive: boolean } | null>(null)
const executiveNames = ref<string[]>([])
const executiveOptions = computed(() => [...new Set([form.executiveName, ...executiveNames.value])]
  .filter(Boolean).map(name => ({ value: name, label: name })))

if (!isMasterTariff.value) {
  void CatalogItemsService.select({ catalogGroupSlug: 'pricing-sales-executives' })
    .then(items => { executiveNames.value = items.map(item => item.label || item.value || item.code) })
    .catch(error => toastStore.backendError(error, 'No se pudo cargar el catálogo de ejecutivos.'))
}

function selectClient(selection: typeof client.value) {
  client.value = selection
  form.executiveName = selection
    ? selection.isCastroFallasExecutive ? 'Castro Fallas' : selection.executiveName
    : props.rate.executiveName ?? ''
  duplicateIdtra.clear()
}

const duplicateIdtra = usePricingIdtraLookup(() => ({
  accountId: client.value
    ? client.value.kind === 'account' ? client.value.id : null
    : props.rate.clientAccountId,
  modality: props.rate.shipmentMode,
  allowed: !isMasterTariff.value && duplicationMode.value === 'identical',
}))
const { allowed: canSelectDuplicateIdtra, search: duplicateIdtraSearch, candidates: duplicateIdtraCandidates,
  selection: duplicateIdtraSelection, chosen: duplicateIdtraChosen, busy: duplicateIdtraBusy, error: duplicateIdtraError } = duplicateIdtra
const validRange = computed(() => Boolean(form.validFrom && form.validTo && form.validTo >= form.validFrom))
const submitLabel = computed(() =>
  duplicationMode.value === 'identical'
    ? 'Generar copia idéntica'
    : isMasterTariff.value ? 'Duplicar tarifario' : 'Duplicar y revisar',
)

async function submit() {
  if (form.saving || duplicateIdtraBusy.value) return
  const chosenIdtra = duplicateIdtraChosen.value
  if (duplicateIdtraSelection.value && (!canSelectDuplicateIdtra.value || !chosenIdtra)) return
  form.submitted = true
  if (!validRange.value || (selectedClientId.value && (!client.value?.kind || client.value.id !== selectedClientId.value))) return

  try {
    form.saving = true

    const duplicatedRateId = await PricingService.duplicateRate(props.rate.id, {
      validFrom: form.validFrom,
      validTo: form.validTo,
      identicalCopy: duplicationMode.value === 'identical',
      clientName: client.value?.displayName,
      executiveName: form.executiveName || undefined,
      clientAccountId: client.value?.kind === 'account' ? client.value.id : null,
      clientLeadId: client.value?.kind === 'lead' ? client.value.id : null,
      idtraNumber: null,
    })

    if (chosenIdtra) {
      try { await duplicateIdtra.reserve(duplicatedRateId, chosenIdtra) }
      catch (linkError) {
        toastStore.backendError(linkError, 'La copia ya existe, pero el vínculo IDTRA no se confirmó. Abra la copia existente para reintentar.')
      }
    }
    toastStore.success('Tarifa duplicada', 'Se creó un borrador con las condiciones y costos de la tarifa original.')
    modalStore.close()
    await router.push({
      name: 'pricing-rate-wizard',
      params: { rateId: duplicatedRateId },
      query: { mode: duplicationMode.value === 'identical' ? 'view' : 'edit' },
    })
    await props.onDuplicated?.()
  } catch (error) {
    toastStore.backendError(error, 'No se pudo preparar la nueva tarifa.')
  } finally {
    form.saving = false
  }
}
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit">
    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <p class="mb-3 text-sm font-black text-[var(--dh-text)]">Tipo de duplicación</p>
      <div class="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          class="flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors"
          :class="duplicationMode === 'identical' ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.08)]' : 'border-[var(--dh-border)] hover:bg-[var(--dh-input)]'"
          :aria-pressed="duplicationMode === 'identical'"
          :disabled="form.saving"
          @click="duplicationMode = 'identical'"
        >
          <Copy class="mt-0.5 h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
          <span><strong class="block text-sm">Generar copia idéntica</strong><span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Conserva los rubros y precios y abre la copia en consulta.</span></span>
        </button>
        <button
          type="button"
          class="flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors"
          :class="duplicationMode === 'editable' ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.08)]' : 'border-[var(--dh-border)] hover:bg-[var(--dh-input)]'"
          :aria-pressed="duplicationMode === 'editable'"
          :disabled="form.saving"
          @click="duplicationMode = 'editable'"
        >
          <FileSearch2 class="mt-0.5 h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
          <span><strong class="block text-sm">Generar copia editable</strong><span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Abre el borrador para revisar los rubros y precios copiados.</span></span>
        </button>
      </div>
    </section>
    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="flex items-start gap-3">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.12)] text-[var(--dh-primary)]">
          <Copy class="h-5 w-5" />
        </span>
        <div class="min-w-0">
          <p class="text-base font-black text-[var(--dh-text)]">{{ duplicationMode === 'identical' ? 'Copia idéntica' : isMasterTariff ? 'Duplicar tarifario maestro' : 'Duplicar y revisar' }}</p>
          <p class="mt-1 text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">
            Se copian la ruta, el equipo, los servicios, los costos y las condiciones comerciales. La copia queda en borrador.
          </p>
        </div>
      </div>

      <div class="mt-4 rounded-2xl bg-[var(--dh-input)] p-4">
        <div class="flex items-center gap-2 text-xs font-black text-[var(--dh-primary)]">
          <Route class="h-4 w-4" /> {{ rate.quoNumber || rate.rateCode }}
        </div>
        <p class="mt-2 text-sm font-black text-[var(--dh-text)]">{{ rateDisplayName(rate) }}</p>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ routeLabel(rate) }}</p>
      </div>

    </section>

    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="mb-4 flex items-center gap-2">
        <FileSearch2 class="h-4 w-4 text-[var(--dh-primary)]" />
        <p class="text-sm font-black text-[var(--dh-text)]">Nueva vigencia</p>
      </div>
      <div v-if="!isMasterTariff" class="mb-4 grid gap-4 sm:grid-cols-2">
        <PricingCrmClientSelect
          v-model="selectedClientId"
          mode="create"
          label="Cambiar cliente de la copia"
          :disabled="form.saving"
          :inline-results="true"
          @selected="selectClient"
        />
        <DhSelect v-model="form.executiveName" label="Ejecutivo comercial" :options="executiveOptions" :disabled="form.saving" searchable />
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <DhInput
          v-model="form.validFrom"
          type="date"
          :disabled="form.saving"
          label="Válida desde"
          :error="form.submitted && !form.validFrom ? 'La fecha inicial es obligatoria.' : undefined"
        />
        <DhInput
          v-model="form.validTo"
          type="date"
          :disabled="form.saving"
          label="Válida hasta"
          :error="form.submitted && (!form.validTo || form.validTo < form.validFrom) ? 'La fecha final debe ser igual o posterior a la inicial.' : undefined"
        />
      </div>
    </section>

    <section v-if="canSelectDuplicateIdtra" class="space-y-2">
      <div class="flex flex-wrap items-end gap-2">
        <div class="min-w-0 flex-1"><DhInput v-model="duplicateIdtraSearch" label="Buscar IDTRA (opcional)" placeholder="Número de IDTRA" :disabled="form.saving || duplicateIdtraBusy" /></div>
        <DhButton type="button" variant="secondary" label="Buscar" :loading="duplicateIdtraBusy" :disabled="form.saving || duplicateIdtraBusy || !duplicateIdtraSearch.trim()" @click="duplicateIdtra.lookup" />
      </div>
      <DhSelect v-if="duplicateIdtraCandidates.length" searchable v-model="duplicateIdtraSelection" label="IDTRA existente (opcional)" :disabled="form.saving || duplicateIdtraBusy" :options="duplicateIdtraCandidates.map(row => ({ value: row.id, label: row.idtra + ' · ' + row.modalityCode }))" />
      <DhButton v-if="duplicateIdtraSelection" type="button" variant="secondary" label="Quitar selección" :disabled="form.saving || duplicateIdtraBusy" @click="duplicateIdtra.clear" />
      <p v-if="duplicateIdtraError" role="alert">{{ duplicateIdtraError }}</p>
    </section>
    <div class="flex justify-end gap-2">
      <DhButton
        type="button"
        label="Cancelar"
        variant="secondary"
        :disabled="form.saving"
        @click="modalStore.close()"
      />
      <DhButton
        type="submit"
        :label="submitLabel"
        :icon="Copy"
        :loading="form.saving"
        :disabled="duplicateIdtraBusy || form.saving"
      />
    </div>
  </form>
</template>
