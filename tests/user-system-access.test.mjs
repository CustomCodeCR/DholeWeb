import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('system grants use the shared selector and are sent on create and update', () => {
  const form = read('src/modules/users/components/UserFormDrawer.vue')
  assert.match(form, /<DhMultiSelect/)
  assert.equal((form.match(/systems: form.value.systems/g) ?? []).length, 2)
  for (const path of ['src/modules/users/views/UsersView.vue', 'src/modules/users/components/UserDetailDrawer.vue']) {
    assert.match(read(path), /systems: credentials.systems/)
    assert.match(read(path), /systemLabel/)
  }
  assert.match(read('src/core/services/authService.ts'), /system: 'erp'/)
})
