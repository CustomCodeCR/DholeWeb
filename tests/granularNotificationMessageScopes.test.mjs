import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('notification message actions use independent endpoint scopes', () => {
  const view = readFileSync('src/modules/notifications/views/NotificationsView.vue', 'utf8')
  for (const action of ['view','viewDetail','create','cancel']) assert.ok(view.includes('NOTIFICATIONS_SCOPES.messages.' + action))
  assert.ok(view.includes('NOTIFICATIONS_SCOPES.history.entityView'))
  assert.ok(view.includes('NOTIFICATIONS_SCOPES.history.recipientView'))
  assert.ok(view.includes('NotificationsService.getMessage(message.id)'))
  assert.ok(view.includes('if (!canCancel.value || disposed)'))
  assert.ok(view.includes('revision !== listRevision'))
})
