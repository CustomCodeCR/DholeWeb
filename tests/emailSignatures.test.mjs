import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const root = new URL('../src/modules/marketing/signatures/', import.meta.url)
const renderer = fs.readFileSync(new URL('signatureRenderer.ts', root), 'utf8')
const artwork = fs.readFileSync(new URL('signatureArtwork.ts', root), 'utf8')
const images = fs.readFileSync(new URL('signatureImages.ts', root), 'utf8')
test('preserves source vector lettering and original artwork', () => {
  assert.match(renderer, /fitted\(a, 600, 108\)/)
  assert.match(renderer, /fitted\(b, 535, 108\)/)
  assert.match(renderer, /signatureResolutions = \[4096, 2048, 1600\]/)
  assert.match(artwork, /"Ñ":/)
  assert.match(images, /data:image\/webp;base64,/)
  assert.ok(images.length > 850000)
})
test('omits missing contact groups and centers remaining data', () => {
  assert.match(renderer, /if \(phones.length\)/)
  assert.match(renderer, /if \(email\)/)
  assert.match(renderer, /526 - total \/ 2/)
})

test('only the signature workspace is mounted in the retired marketing view', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/views/MarketingView.vue', import.meta.url), 'utf8')
  assert.match(view, /<MarketingEmailSignaturesWorkspace/)
  assert.doesNotMatch(view, /MarketingVisualEditor|MarketingContentWorkspace|MarketingResourceTab/)
  const routes = fs.readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')
  assert.match(routes, /path: 'email-signatures'/)
})

test('does not present failed signature queries as an empty directory', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('HTTP 404'))
  assert.ok(view.includes('v-if="!listError"'))
  assert.ok(view.includes("signatureError(error, revision.value ? 'update' : 'create')"))
})

test('signature UI uses the dedicated CRUD permissions, never retired CMS scopes', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  const router = fs.readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')
  const sidebar = fs.readFileSync(new URL('../src/core/composables/useSidebarItems.ts', import.meta.url), 'utf8')
  for (const action of ['view','create','edit','delete']) assert.ok(view.includes('content.signatures.' + action))
  assert.ok(router.includes("requiredScope: 'content.signatures.view'"))
  assert.ok(sidebar.includes("requiredScope: 'content.signatures.view'"))
  assert.doesNotMatch(view, /cms\./)
})

test('rendered DH sidebar groups signatures under Marketing with the dedicated read scope', () => {
  const layout = fs.readFileSync(new URL('../src/shared/components/layouts/MainLayout.vue', import.meta.url), 'utf8')
  const sidebar = fs.readFileSync(new URL('../src/core/composables/useSidebarItems.ts', import.meta.url), 'utf8')
  const scopes = fs.readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
  assert.match(scopes, /SIGNATURE_SCOPES = \{\s*view: 'content\.signatures\.view'/)
  assert.match(layout, /const marketingChildren = computed<SidebarItem\[\]>\(\(\) => \{\s*if \(!canView\(SIGNATURE_SCOPES\.view\)\) return \[\]\s*return \[\{ label: t\('sidebar\.emailSignatures'\), path: '\/email-signatures', icon: Mail \}\]/)
  assert.match(layout, /if \(marketingChildren\.value\.length > 0\) \{\s*items\.push\(\{ label: t\('sidebar\.marketing'\), icon: Megaphone, children: marketingChildren\.value \}\)/)
  assert.doesNotMatch(layout, /VIEW_SCOPES\.marketing/)
  assert.match(sidebar, /labelKey: 'sidebar\.marketing',[\s\S]*?name: 'marketing-root',[\s\S]*?children: \[[\s\S]*?labelKey: 'sidebar\.emailSignatures',[\s\S]*?requiredScope: 'content\.signatures\.view'/)
  for (const locale of ['es', 'en']) {
    const messages = JSON.parse(fs.readFileSync(new URL(`../src/core/i18n/${locale}.json`, import.meta.url), 'utf8'))
    assert.ok(messages.sidebar.marketing)
    assert.ok(messages.sidebar.emailSignatures)
  }
})


test('exports vector lettering directly at twice the former pixel dimensions and wraps long job titles', () => {
  assert.match(renderer, /export function signatureJobLines/)
  assert.ok(renderer.includes('lines.length > maxLines'))
  assert.ok(renderer.includes('310 + i * 29'))
  assert.ok(renderer.includes('renderTo(output, data)'))
  assert.ok(renderer.includes('target.width / signatureWidth'))
  assert.doesNotMatch(renderer, /drawImage\(canvas,/)
})
test('both copy and download require a confirmed saved revision with no unsaved changes', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('revision.value > 0 && !dirty.value'))
  assert.ok(view.includes('if (!engine || !canExport.value || !valid()) return'))
  assert.equal(view.split(':disabled="!canExport"').length - 1, 2)
  assert.ok(view.includes('form.value = toForm(result); initial.value = JSON.stringify(form.value)'))
})


test('signature preview omits redundant export guidance and template metadata', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(view, /Guarda la firma para habilitar|Plantilla Castro Fallas|Save the signature to enable|Castro Fallas template/)
  assert.ok(view.includes('revision.value > 0 && !dirty.value'))
  assert.equal(view.split(':disabled="!canExport"').length - 1, 2)
})
