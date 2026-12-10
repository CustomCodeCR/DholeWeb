import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const workspace = readFileSync(new URL('../src/modules/crm/views/CrmWorkspaceView.vue', import.meta.url), 'utf8')
test('account and lead directories send server-side creation and geography filters', () => {
  assert.match(workspace, /\['accounts', 'leads'\]\.includes\(section\.value\)/)
  for (const key of ['countryId','admin1Code','admin2Code','admin3Code','createdFrom','createdTo','createdSort']) assert.ok(workspace.includes(key + ':'))
  assert.ok(workspace.includes('filter-mode'))
})
