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
  assert.match(renderer, /signatureResolutions = \[2048, 1024, 800\]/)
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
