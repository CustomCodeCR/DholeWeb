import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readLoginCredentials } from '../src/core/auth/loginCredentials.ts'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('native submission uses current autofilled values and preserves password exactly', () => {
  const form = new FormData()
  form.set('email', ' synthetic@example.invalid ')
  form.set('password', '  Synthetic! Test  ')
  assert.deepEqual(readLoginCredentials(form), { email: 'synthetic@example.invalid', password: '  Synthetic! Test  ' })
  form.set('password', '')
  assert.equal(readLoginCredentials(form), null)
  form.delete('email')
  assert.equal(readLoginCredentials(form), null)
})
test('login captures the actual form, labels native credentials and sends no previous bearer', () => {
  const view = read('src/modules/auth/views/LoginView.vue')
  assert.match(view, /new FormData\(event.currentTarget as HTMLFormElement\)/)
  assert.match(view, /name="email" autocomplete="username"/)
  assert.match(view, /name="password" autocomplete="current-password"/)
  assert.match(view, /authStore.login\(credentials\)/)
  for (const component of ['DhInput', 'DhPasswordInput']) {
    const source = read('src/shared/components/atoms/' + component + '.vue')
    assert.match(source, /:name="name"/)
    assert.match(source, /:autocomplete="autocomplete"/)
  }
  assert.match(read('src/core/api/fetchConfig.ts'), /if \(endpoint === '\/api\/auth\/login'\) return null/)
})
