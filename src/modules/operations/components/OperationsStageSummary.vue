<script setup lang="ts">
import { DhBadge } from '@/shared/components/atoms'
import { DhCard } from '@/shared/components/molecules'

interface StageSummary { id: string; label: string; team: string | null; status: string; started: string | null; completed: string | null }
interface LegSummary { id: string; sequence: number; from: string; to: string; status: string; transport?: string; reference?: string | null; etd?: string | null; eta?: string | null; atd: string | null; ata: string | null }
defineProps<{ stages: StageSummary[]; legs: LegSummary[] }>()
</script>
<template>
  <DhCard title="Resumen por etapas y tramos" padding="compact">
    <p v-if="!stages.length && !legs.length" class="text-sm text-[var(--dh-text-muted)]">Sin etapas o tramos registrados.</p>
    <div class="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
      <DhCard v-for="stage in stages" :key="stage.id" :title="stage.label" padding="compact" class="min-w-0">
        <DhBadge variant="neutral">{{ stage.status }}</DhBadge>
        <dl class="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          <div class="sm:col-span-2"><dt class="text-xs text-[var(--dh-text-muted)]">Equipo</dt><dd>{{ stage.team || 'Por asignar' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Inicio de etapa</dt><dd>{{ stage.started || 'Por definir' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Fin de etapa</dt><dd>{{ stage.completed || 'Por definir' }}</dd></div>
        </dl>
      </DhCard>
      <DhCard v-for="leg in [...legs].sort((a,b) => a.sequence - b.sequence)" :key="leg.id" :title="'Tramo ' + leg.sequence" padding="compact" class="min-w-0">
        <DhBadge variant="neutral">{{ leg.status }}</DhBadge>
        <p class="mt-2 break-words text-sm font-semibold">{{ leg.from }} → {{ leg.to }}</p>
        <p v-if="leg.transport || leg.reference" class="break-words text-xs text-[var(--dh-text-muted)]">{{ [leg.transport, leg.reference].filter(Boolean).join(' · ') }}</p>
        <dl class="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div><dt class="text-xs text-[var(--dh-text-muted)]">ETD</dt><dd>{{ leg.etd || 'Por definir' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">ETA</dt><dd>{{ leg.eta || 'Por definir' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Salida real</dt><dd>{{ leg.atd || 'Por definir' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Llegada real</dt><dd>{{ leg.ata || 'Por definir' }}</dd></div>
        </dl>
      </DhCard>
    </div>
  </DhCard>
</template>
