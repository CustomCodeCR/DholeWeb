<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { KeyRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DhBadge } from '@/shared/components/atoms'
import { DhCrudToolbar, DhDataTable, DhPagination, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { ScopesService } from '@/core/services/scopesService'
import type { ScopeSelectDto } from '@/core/interfaces/scopes'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { toastText } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { useViewShortcuts } from '@/core/composables/useViewShortcuts'

const { t } = useI18n()
const route = useRoute()

const authStore = useAuthStore()
const canView = computed(() => authStore.hasScope(AUTH_SCOPES.scopes.view))
const loading = ref(false)
const loadError = ref('')
const search = ref(typeof route.query.search === 'string' ? route.query.search : '')
const page = ref(1)
const pageSize = ref(25)
const scopes = ref<ScopeSelectDto[]>([])

const columns: DhTableColumn<ScopeSelectDto>[] = [
  { key: 'code', label: t('common.code') },
  { key: 'name', label: t('common.name') },
]

const filteredScopes = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return scopes.value
  return scopes.value.filter((x) => `${x.code} ${x.name}`.toLowerCase().includes(q))
})

async function loadScopes() {
  loadError.value = ''
  if (!canView.value) { scopes.value = []; return }
  try {
    loading.value = true
    const result = await ScopesService.select()
    scopes.value = canView.value ? result : []
  } catch (error) {
    if (canView.value) loadError.value = normalizeToastError(error, toastText('actions.scopesLoadFailed')).message
  } finally {
    loading.value = false
  }
}

watch(() => route.query.search, (value) => {
  search.value = typeof value === 'string' ? value : ''
})

useViewShortcuts({ save: loadScopes, refresh: loadScopes })

watch(canView, () => { void loadScopes() })
onMounted(loadScopes)
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader :title="t('scopes.title')" :subtitle="t('scopes.subtitle')" :icon="KeyRound" />

    <section class="dh-glass dh-liquid rounded-[32px] p-5">
      <DhCrudToolbar
        v-model:search="search"
        :title="t('scopes.title')"
        :show-create="false"
        @refresh="loadScopes"
        @filter="loadScopes"
        @search="loadScopes"
      />

      <div class="mt-5">
        <p v-if="loadError" role="alert" class="mb-3 text-sm text-[var(--dh-text-muted)]">{{ loadError }}</p>
        <DhDataTable :columns="columns" :rows="filteredScopes" :loading="loading" :empty-text="t('scopes.empty')">
          <template #cell-code="{ value }"><DhBadge :label="String(value)" variant="primary" /></template>
        </DhDataTable>
      </div>

      <div class="mt-5"><DhPagination v-model:page="page" v-model:page-size="pageSize" :total="filteredScopes.length" /></div>
    </section>
  </section>
</template>
