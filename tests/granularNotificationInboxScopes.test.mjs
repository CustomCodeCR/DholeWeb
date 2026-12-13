import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('inbox requests and actions have independent permissions', () => {
  const view = readFileSync('src/shared/components/organisms/DhTopbar.vue', 'utf8')
  for (const action of ['view','unreadCountView','markRead','markAllRead']) assert.ok(view.includes('NOTIFICATIONS_SCOPES.inbox.' + action))
  assert.ok(view.includes('canViewInbox.value ? NotificationsService.browseInbox'))
  assert.ok(view.includes('canViewUnreadCount.value ? NotificationsService.getUnreadInboxCount'))
  assert.ok(view.includes('!canMarkRead.value'))
  assert.ok(view.includes('!canMarkAllRead.value'))
  assert.ok(view.includes('generation !== inboxGeneration'))
})
