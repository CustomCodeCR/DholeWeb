<script setup lang="ts">
import DhDataTable from '@/shared/components/molecules/DhDataTable.vue'
import { computed, onMounted, ref } from 'vue'
import { Edit3, Plus, RefreshCcw, Truck } from 'lucide-vue-next'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhPageHeader } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { useDrawerStore } from '@/core/stores/drawerStore'
import { useToastStore } from '@/core/stores/toastStore'
import { PRICING_SCOPES } from '@/core/auth/scopes'
import { FtlTariffService, type FtlTariffDto } from '@/core/services/ftlTariffService'
import PricingFtlTariffFormDrawer from '@/modules/pricing/components/PricingFtlTariffFormDrawer.vue'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'

const authStore = useAuthStore()
const drawerStore = useDrawerStore()
const toastStore = useToastStore()
const catalogs = usePricingCatalogs()

const rows = ref<FtlTariffDto[]>([])
const loading = ref(false)
const search = ref('')

const canCreate = computed(() =>
  authStore.hasScope(PRICING_SCOPES.costs.create)
  || authStore.hasRole('Administrador')
  || authStore.hasRole('Admin')
  || authStore.hasRole('Administrator'),
)

const canUpdate = computed(() =>
  authStore.hasScope(PRICING_SCOPES.costs.update)
  || authStore.hasRole('Administrador')
  || authStore.hasRole('Admin')
  || authStore.hasRole('Administrator'),
)

function normalize(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function money(row: FtlTariffDto) {
  const currency = String(row.currencyCode || row.currencyName || 'USD').trim()
  return `${currency} ${Number(row.priceAmount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function routeNames(row: FtlTariffDto, role: 'origin' | 'destination') {
  const ids = role === 'origin' ? row.applicableOriginIds : row.applicableDestinationIds
  const legacyId = role === 'origin' ? row.originId : row.destinationId
  const legacyName = role === 'origin' ? row.originName : row.destinationName
  const items = role === 'origin' ? catalogs.polPorts.value : catalogs.poePorts.value

  if (!ids?.length) return [legacyName]

  const names = ids.map((id) => {
    const item = items.find((candidate) => candidate.id === id)
    if (item) return item.name
    if (legacyId === id) return legacyName
    return id
  })

  return [...new Set(names.filter(Boolean))]
}

function routeLabel(row: FtlTariffDto) {
  return `${routeNames(row, 'origin').join(', ')} → ${routeNames(row, 'destination').join(', ')}`
}

function equipmentLabels(row: FtlTariffDto) {
  const values = row.applicableEquipmentClasses?.length
    ? row.applicableEquipmentClasses
    : row.equipmentClass ? [row.equipmentClass] : []

  return values.map((value) => {
    const target = normalize(value)
    const item = catalogs.landEquipmentSizes.value.find((candidate) =>
      [candidate.code, candidate.value, candidate.slug, candidate.id].some((key) => normalize(key) === target),
    )
    return item?.name || value
  }).join(', ')
}

const filteredRows = computed(() => {
  const q = normalize(search.value)
  if (!q) return rows.value
  return rows.value.filter((row) =>
    [
      routeLabel(row),
      row.originName,
      row.destinationName,
      row.originCode,
      row.destinationCode,
      equipmentLabels(row),
      row.source,
      row.notes,
    ].some((value) => normalize(value).includes(q)),
  )
})

async function load() {
  loading.value = true
  try {
    await catalogs.loadAll()
    rows.value = await FtlTariffService.browse('Ftl', 'General')
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar el tarifario FTL.')
  } finally {
    loading.value = false
  }
}

function openForm(tariff?: FtlTariffDto) {
  if (tariff ? !canUpdate.value : !canCreate.value) return
  drawerStore.open({
    title: tariff ? 'Editar tarifa FTL' : 'Nueva tarifa FTL',
    component: PricingFtlTariffFormDrawer,
    size: 'lg',
    props: {
      tariff,
      lockedMode: 'Ftl',
      onSaved: load,
    },
  })
}

function date(value: string | null) {
  if (!value) return '—'
  return String(value).slice(0, 10)
}

onMounted(load)
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader
      title="Tarifas terrestres FTL"
      subtitle="Movimientos terrestres completos. LTL ahora se administra desde Consolidados propios → LTL."
      :icon="Truck"
    >
      <template #actions>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <DhButton label="Actualizar" :icon="RefreshCcw" variant="secondary" :loading="loading" @click="load" />
          <DhButton v-if="canCreate" label="Nueva tarifa FTL" :icon="Plus" @click="openForm()" />
        </div>
      </template>
    </DhPageHeader>

    <section class="dh-glass dh-liquid rounded-[32px] p-5">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-primary)]">FTL · completos</p>
          <h2 class="mt-1 text-xl font-black text-[var(--dh-text)]">Tarifario por ruta y equipo</h2>
          <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">
            {{ filteredRows.length }} tarifas FTL. Origen y destino provienen de los catálogos terrestres editables.
          </p>
        </div>
        <div class="w-full lg:max-w-md">
          <input
            v-model="search"
            type="search"
            placeholder="Buscar ruta, equipo o proveedor..."
            class="w-full rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3 text-sm font-semibold text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          />
        </div>
      </div>

      <div v-if="loading" class="py-16 text-center text-sm font-bold text-[var(--dh-text-muted)]">
        Cargando tarifas FTL...
      </div>

      <div v-else-if="filteredRows.length" class="mt-5">
        <div data-ftl-mobile-cards class="grid gap-3 lg:hidden">
          <article
            v-for="row in filteredRows"
            :key="`mobile:${row.id}`"
            class="min-w-0 rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 shadow-[var(--dh-shadow-sm)]"
          >
            <div class="flex min-w-0 items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Ruta</p>
                <p class="mt-1 text-sm font-black leading-5 text-[var(--dh-text)]">{{ routeLabel(row) }}</p>
                <p
                  v-if="(row.applicableOriginIds?.length || 0) > 1 || (row.applicableDestinationIds?.length || 0) > 1"
                  class="mt-1 text-[11px] font-bold text-[var(--dh-text-muted)]"
                >
                  {{ row.applicableOriginIds?.length || 1 }} POL · {{ row.applicableDestinationIds?.length || 1 }} POE
                </p>
              </div>
              <DhBadge class="shrink-0" :variant="row.isActive ? 'success' : 'neutral'">
                {{ row.isActive ? 'Activa' : 'Inactiva' }}
              </DhBadge>
            </div>

            <div class="mt-3 grid grid-cols-2 gap-2">
              <div class="min-w-0 rounded-xl bg-black/[0.035] p-2.5 dark:bg-white/[0.04]">
                <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Equipos</p>
                <p class="mt-1 text-xs font-bold leading-5 text-[var(--dh-text)]">{{ equipmentLabels(row) || row.equipmentLabel || '—' }}</p>
              </div>
              <div class="min-w-0 rounded-xl bg-black/[0.035] p-2.5 text-right dark:bg-white/[0.04]">
                <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Tarifa</p>
                <p class="mt-1 text-base font-black text-[var(--dh-text)]">{{ money(row) }}</p>
              </div>
            </div>

            <div class="mt-2 grid grid-cols-2 gap-2">
              <div class="min-w-0 rounded-xl border border-[var(--dh-border)] p-2.5">
                <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Tránsito</p>
                <p class="mt-1 text-sm font-black">{{ row.transitDays == null ? '—' : row.transitDays + ' días' }}</p>
              </div>
              <div class="min-w-0 rounded-xl border border-[var(--dh-border)] p-2.5">
                <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Vigencia</p>
                <p class="mt-1 text-xs font-bold leading-5 text-[var(--dh-text)]">{{ date(row.validFrom) }} → {{ date(row.validTo) }}</p>
              </div>
            </div>

            <div v-if="row.source || canUpdate" class="mt-3 flex items-center gap-2 border-t border-[var(--dh-border)] pt-2.5">
              <p v-if="row.source" class="min-w-0 flex-1 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ row.source }}</p>
              <DhButton
                v-if="canUpdate"
                label="Editar"
                :icon="Edit3"
                variant="secondary"
                size="sm"
                class="shrink-0"
                @click="openForm(row)"
              />
            </div>
          </article>
        </div>

        <div class="hidden overflow-x-auto dh-scrollbar lg:block">
          <DhDataTable compact :rows="filteredRows"
            :columns="[
              { key: 'field0', label: 'Ruta', group: 'Servicio' },
              { key: 'field1', label: 'Equipos aplicables', group: 'Servicio' },
              { key: 'field2', label: 'Tarifa', group: 'Oferta', align: 'right' },
              { key: 'field3', label: 'Tránsito', group: 'Oferta', align: 'center' },
              { key: 'field4', label: 'Vigencia', group: 'Oferta' },
              { key: 'field5', label: 'Estado', align: 'center' },
              { key: 'actions', label: 'Acciones' }
            ]" :row-key="(row, rowIndex) => row.id" :row-clickable="false">
            <template #cell-field0="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)]">
                <p class="font-black text-[var(--dh-text)]">{{ routeLabel(row) }}</p>
                <p
                  v-if="(row.applicableOriginIds?.length || 0) > 1 || (row.applicableDestinationIds?.length || 0) > 1"
                  class="mt-1 text-[11px] font-bold text-[var(--dh-text-muted)]"
                >
                  {{ row.applicableOriginIds?.length || 1 }} POL · {{ row.applicableDestinationIds?.length || 1 }} POE
                </p>
                <p v-if="row.source" class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ row.source }}</p>
              </div></template>
            <template #cell-field1="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] font-bold">{{ equipmentLabels(row) || row.equipmentLabel }}</div></template>
            <template #cell-field2="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] text-right text-base font-black">{{ money(row) }}</div></template>
            <template #cell-field3="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] text-center font-bold">{{ row.transitDays == null ? '—' : row.transitDays + ' días' }}</div></template>
            <template #cell-field4="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] text-xs font-bold text-[var(--dh-text-muted)]">{{ date(row.validFrom) }} → {{ date(row.validTo) }}</div></template>
            <template #cell-field5="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] text-center">
                <DhBadge :variant="row.isActive ? 'success' : 'neutral'">{{ row.isActive ? 'Activa' : 'Inactiva' }}</DhBadge>
              </div></template>
            <template #cell-actions="{ row: row, index: rowIndex }"><div class="border-b border-[var(--dh-border)] text-right">
                <DhButton v-if="canUpdate" label="Editar" :icon="Edit3" variant="secondary" size="sm" @click="openForm(row)" />
              </div></template>
          </DhDataTable>
        </div>
      </div>

      <div v-else class="mt-5 rounded-[24px] border border-dashed border-[var(--dh-border)] px-5 py-14 text-center">
        <p class="font-black text-[var(--dh-text)]">No hay tarifas FTL activas para mostrar.</p>
        <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">Cree una tarifa completa y seleccione uno o varios equipos aplicables.</p>
      </div>
    </section>
  </section>
</template>
