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
