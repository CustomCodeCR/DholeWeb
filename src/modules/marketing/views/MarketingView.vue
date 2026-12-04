<script setup lang="ts">
import { Mail } from 'lucide-vue-next'
import { DhPageHeader } from '@/shared/components/organisms'
import { useLocale } from '@/core/stores/locale'
import MarketingEmailSignaturesWorkspace from '@/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue'

const locale = useLocale()
const tr = (es: string, en: string) => locale.locale === 'en' ? en : es
</script>

<template>
  <section class="space-y-5">
    <DhPageHeader :title="tr('Firmas de correo', 'Email signatures')" :subtitle="tr('Administra y genera las firmas corporativas de los colaboradores.', 'Manage and generate employee corporate signatures.')" :icon="Mail" />
    <MarketingEmailSignaturesWorkspace />
  </section>
</template>
