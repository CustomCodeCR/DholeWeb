<script setup lang="ts">
import { ref } from 'vue'
import { readLoginCredentials } from '@/core/auth/loginCredentials'
import { useRouter } from 'vue-router'
import { LogIn, Mail } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DhButton, DhInput, DhPasswordInput } from '@/shared/components/atoms'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'

const { t } = useI18n()
const router = useRouter()
const toastStore = useToastStore()
const authStore = useAuthStore()
const email = ref('')
const password = ref('')
const loading = ref(false)

function resolveLandingRoute() {
  const isPrivilegedUser =
    authStore.hasRole('SuperUsuario') ||
    authStore.hasRole('SuperUser') ||
    authStore.hasRole('SuperAdmin') ||
    authStore.hasRole('Administrador') ||
    authStore.hasRole('Administrator') ||
    authStore.hasRole('Admin')

  const isPricingUser =
    authStore.hasRole('Pricing') ||
    authStore.roles.some((role) => role.trim().toLowerCase().includes('pricing'))

  if (isPricingUser && !isPrivilegedUser) return '/pricing'
  return '/home'
}

async function login(event: SubmitEvent) {
  if (loading.value) return
  const credentials = readLoginCredentials(new FormData(event.currentTarget as HTMLFormElement))
  if (!credentials) {
    toastStore.warning(t('toast.actions.loginRequired'), t('auth.missingData'))
    return
  }
  try {
    loading.value = true
    const response = await authStore.login(credentials)
    toastStore.success(t('toast.actions.signedIn'), t('toast.actions.welcome'))
    await router.push(response.mustChangePassword ? '/change-password' : resolveLandingRoute())
  } catch (error) {
    toastStore.backendError(error, t('auth.loginError'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="space-y-5" @submit.prevent="login">
    <div class="text-center">
      <h2 class="text-2xl font-black text-[var(--dh-text)]">{{ t('auth.loginTitle') }}</h2>
      <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">{{ t('auth.loginSubtitle') }}</p>
    </div>
    <DhInput v-model="email" name="email" autocomplete="username" :label="t('auth.email')" placeholder="admin@empresa.com" type="email" :icon="Mail" />
    <DhPasswordInput v-model="password" name="password" autocomplete="current-password" :label="t('auth.password')" />
    <DhButton class="w-full" type="submit" :label="t('auth.submit')" :icon="LogIn" :loading="loading" />
  </form>
</template>
