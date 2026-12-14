import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
const service=readFileSync(new URL('../src/core/services/monitoringService.ts',import.meta.url),'utf8')
const view=readFileSync(new URL('../src/modules/monitoring/views/ServicesMonitoringView.vue',import.meta.url),'utf8')
test('worker inventory and safe observer fallback',()=>{
  assert.match(service,/const workerKeys = \['auth', 'crm', 'operations', 'analytics'/)
  assert.match(service,/\/api\/monitoring\/status/)
  assert.match(service,/gatewayResult\.status !== 'online' \? unknownResult/)
  assert.match(service,/if \(observedOnly\(service\.key\)\) return unknownResult/)
})
test('DH view groups components, distinguishes process health and cleans up timer',()=>{
  assert.match(view,/DhTabs v-model="ecosystem"/)
  assert.match(view,/DhTabs v-model="kind"/)
  assert.match(view,/monitoring\.processRunning/)
  assert.match(view,/window\.clearInterval/)
  assert.match(view,/seen = new Set/)
})

test('Pangolin replaces Fennec and public sites have a direct fallback',()=>{
  assert.match(service,/key: 'pangolin-web'/)
  assert.doesNotMatch(service,/fennec-web/)
  assert.match(service,/buildGatewayHealthUrl\('web'\)/)
  assert.match(service,/buildGatewayHealthUrl\('pangolin-web'\)/)
  assert.match(service,/checkedAt: '', reason/)
})

test('Integrations API and worker are included in the shared Dhole monitor',()=>{
  assert.match(service,/key: 'integrations'/)
  assert.match(service,/buildGatewayHealthUrl\('integrations'\)/)
  assert.match(service,/'content', 'integrations'\] as const/)
  assert.match(service,/monitorKind\(key\) === 'worker' && key !== 'courier-workers'/)
})

test('monitor uses trusted same-origin Gateway and distinguishes rejected probes',()=>{
  assert.match(service,/resolveGatewayBaseUrl\(import\.meta\.env\.VITE_API_URL/)
  assert.match(service,/\[400, 401, 403, 429, 431\]/)
  assert.match(service,/status: unverified \|\| notConfigured \? 'unknown'/)
  const nginx=readFileSync(new URL('../nginx.conf',import.meta.url),'utf8')
  assert.match(nginx,/large_client_header_buffers 4 128k;/)
})

test('production-only public sites are explicitly labelled without changing worker evidence',()=>{
  assert.match(view,/row\.key === 'galago-web' \|\| row\.key === 'pangolin-web'/)
  assert.match(view,/monitoring\.publicProduction/)
  assert.match(view,/row\.verification === 'process'/)
})

test('worker functional evidence is not confused with a live process',()=>{
  assert.match(view,/monitoring\.workerDisabled/)
  assert.match(view,/row\.verification === 'health'/)
  assert.match(view,/row\.evidence\.map/)
  assert.match(view,/monitoring\.workerProbes/)
  assert.match(view,/monitoring\.processRunning/)
})
