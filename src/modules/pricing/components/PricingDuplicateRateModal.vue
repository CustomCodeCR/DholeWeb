<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Copy, FileSearch2, RefreshCw, Route, Ship } from 'lucide-vue-next'
import { DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { usePricingIdtraLookup } from '@/modules/pricing/utils/usePricingIdtraLookup'
import { PricingService } from '@/core/services/pricingService'
import { useModalStore } from '@/core/stores/modalStore'
import { useToastStore } from '@/core/stores/toastStore'
import type { RateDto } from '@/core/interfaces/pricing'
import { rateDisplayName, routeLabel, toDateInput } from '@/modules/pricing/utils/pricingFormat'

const props = defineProps<{
  rate: RateDto
  onDuplicated?: (rateId: string, mode: 'identical' | 'editable') => void | Promise<void>
}>()

const router = useRouter()
const modalStore = useModalStore()
const toastStore = useToastStore()

function todayInputDate() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

const isFcl = computed(() => String(props.rate.shipmentMode ?? '').trim().toLowerCase() === 'fcl')
const isMasterTariff = computed(() =>
  props.rate.rateType === 'Tariff'
  && String(props.rate.clientName ?? '').toLocaleUpperCase().includes('TARIFARIO'),
)
const today = todayInputDate()
const duplicationMode = ref<'identical' | 'editable'>('editable')
const form = reactive({
  validFrom: isMasterTariff.value ? toDateInput(props.rate.validFrom) : isFcl.value ? today : toDateInput(props.rate.validFrom),
  validTo: isMasterTariff.value ? toDateInput(props.rate.validTo) : isFcl.value ? today : toDateInput(props.rate.validTo),
  submitted: false,
  saving: false,
})

const duplicateIdtra = usePricingIdtraLookup(() => ({
  accountId: props.rate.clientAccountId, modality: props.rate.shipmentMode,
  allowed: !isMasterTariff.value && duplicationMode.value === 'identical',
}))
const { allowed: canSelectDuplicateIdtra, search: duplicateIdtraSearch, candidates: duplicateIdtraCandidates,
  selection: duplicateIdtraSelection, chosen: duplicateIdtraChosen, busy: duplicateIdtraBusy, error: duplicateIdtraError } = duplicateIdtra
const validRange = computed(() => Boolean(form.validFrom && form.validTo && form.validTo >= form.validFrom))
const submitLabel = computed(() =>
  duplicationMode.value === 'identical'
    ? 'Generar copia idéntica'
    : isMasterTariff.value ? 'Duplicar tarifario' : isFcl.value ? 'Continuar a revisar datos' : 'Duplicar y revisar',
)

async function submit() {
  if (form.saving || duplicateIdtraBusy.value) return
  const chosenIdtra = duplicateIdtraChosen.value
  if (duplicateIdtraSelection.value && (!canSelectDuplicateIdtra.value || !chosenIdtra)) return
  form.submitted = true
  if (duplicationMode.value === 'editable' && !validRange.value) return

  try {
    form.saving = true

    if (isFcl.value && duplicationMode.value === 'editable') {
      // Una duplicación FCL aprobada funciona como una nueva cotización SPOT basada en la
      // anterior. Todavía no se crea ningún RateHeader: el wizard rehidrata la tarifa fuente,
      // inicia en pantalla 3 para revisar los datos y crea la nueva tarifa únicamente al final.
      modalStore.close()
      await router.push({
        name: 'pricing',
        query: {
          duplicateReview: '1',
          duplicateFrom: props.rate.id,
          validFrom: form.validFrom,
          validTo: form.validTo,
        },
      })
      return
    }

    const duplicatedRateId = await PricingService.duplicateRate(props.rate.id, {
      validFrom: duplicationMode.value === 'identical' ? toDateInput(props.rate.validFrom) : form.validFrom,
      validTo: duplicationMode.value === 'identical' ? toDateInput(props.rate.validTo) : form.validTo,
      identicalCopy: duplicationMode.value === 'identical',
    })

    if (chosenIdtra) {
      try { await duplicateIdtra.reserve(duplicatedRateId, chosenIdtra) }
      catch (linkError) {
        toastStore.backendError(linkError, 'La copia ya existe, pero el vínculo IDTRA no se confirmó. Abra la copia existente para reintentar.')
        modalStore.close()
        await props.onDuplicated?.(duplicatedRateId, duplicationMode.value)
        await router.push({ name: 'pricing-rate-wizard', params: { rateId: duplicatedRateId }, query: { mode: 'edit' } })
        return
      }
    }
    toastStore.success(
      'Tarifa duplicada',
      duplicationMode.value === 'identical'
        ? 'Se copiaron todos los rubros y montos originales. La nueva tarifa está disponible sin pasar por revisión.'
        : 'La copia conserva la ruta y la nueva vigencia y se abrirá para revisión.',
    )
    modalStore.close()
    await props.onDuplicated?.(duplicatedRateId, duplicationMode.value)
    if (duplicationMode.value === 'identical') return
    await router.push({
      name: 'pricing-rate-wizard',
      params: { rateId: duplicatedRateId },
      query: { mode: 'edit' },
    })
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
          <span><strong class="block text-sm">Generar copia idéntica</strong><span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Mismos datos, flete, rubros, precios y vigencia. Sin edición ni recálculo.</span></span>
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
          <span><strong class="block text-sm">Generar copia editable</strong><span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Flujo actual: cambiar vigencia y revisar o actualizar los costos.</span></span>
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
            <template v-if="duplicationMode === 'identical'">
              Se conserva íntegramente la cotización: datos de carga, ruta, servicios, flete, cargos, importes, impuestos, tipo de cambio y fechas. Solo cambian el identificador, el número de QUO y el estado comercial; no se copia el IDTRA ni la aceptación.
            </template>
            <template v-else-if="isMasterTariff">
              Esta acción crea otro tarifario maestro para revisión. No aplica el tarifario a ningún cliente y no registra una aceptación. La vigencia parte de la del tarifario actual y puede ajustarse.
            </template>
            <template v-else-if="isFcl">
              Se copiarán la ruta, el equipo y los datos de carga de la tarifa anterior. La nueva tarifa todavía no se crea: se abrirá en pantalla 3 para revisar y ajustar los datos antes de continuar.
            </template>
            <template v-else>
              Se conserva la configuración general y la ruta. Puede definir una nueva vigencia antes de revisar la copia.
            </template>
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

      <div v-if="isFcl && duplicationMode === 'editable'" class="mt-4 grid gap-2 text-xs font-semibold text-[var(--dh-text-muted)]">
        <div v-if="isMasterTariff" class="flex items-start gap-2 rounded-xl border border-[rgb(var(--dh-primary-rgb)/0.24)] bg-[rgb(var(--dh-primary-rgb)/0.05)] px-3 py-2.5">
          <Copy class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <span>Duplicar tarifario crea otro maestro. Para generar una QUO de cliente use “Aplicar a cliente”.</span>
        </div>
        <div class="flex items-start gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2.5">
          <FileSearch2 class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <span>{{ isMasterTariff ? 'Se propone la misma vigencia del tarifario maestro; puede cambiarla antes de continuar.' : 'La vigencia inicia como SPOT: hoy a hoy. Puede cambiarla antes de continuar.' }}</span>
        </div>
        <div class="flex items-start gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2.5">
          <Ship class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <span>El flete marítimo anterior no se reutiliza: en pantalla 5 deberá escoger uno vigente con disponibilidad.</span>
        </div>
        <div class="flex items-start gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2.5">
          <RefreshCw class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <span>Al escoger el nuevo flete se vuelven a consultar los cargos y recargos vigentes antes de crear la tarifa.</span>
        </div>
      </div>
    </section>

    <section v-if="duplicationMode === 'editable'" class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="mb-4 flex items-center gap-2">
        <FileSearch2 class="h-4 w-4 text-[var(--dh-primary)]" />
        <p class="text-sm font-black text-[var(--dh-text)]">Nueva vigencia</p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <DhInput
          v-model="form.validFrom"
          type="date"
          label="Válida desde"
          :error="form.submitted && !form.validFrom ? 'La fecha inicial es obligatoria.' : undefined"
        />
        <DhInput
          v-model="form.validTo"
          type="date"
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
