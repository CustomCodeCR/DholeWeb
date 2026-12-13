import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('32 CRM agenda and lead actions have exact route gates', () => {
 const scopes = read('src/core/auth/scopes.ts')
 const api = read('src/modules/crm/services/crmApi.ts')
 for (const [key, scope] of [["leadsView","dhole.crm.leads.view"],["leadsViewAssignedExecutives","dhole.crm.leads.view-assigned-executives"],["leadsViewDetail","dhole.crm.leads.view-detail"],["leadsViewChangeHistory","dhole.crm.leads.view-change-history"],["leadsViewOpportunities","dhole.crm.leads.view-opportunities"],["leadsViewQuotes","dhole.crm.leads.view-quotes"],["leadContactsView","dhole.crm.lead-contacts.view"],["leadContactsCreate","dhole.crm.lead-contacts.create"],["leadContactsEdit","dhole.crm.lead-contacts.edit"],["leadContactsDelete","dhole.crm.lead-contacts.delete"],["leadAddressesView","dhole.crm.lead-addresses.view"],["leadAddressesCreate","dhole.crm.lead-addresses.create"],["leadAddressesEdit","dhole.crm.lead-addresses.edit"],["activitiesView","dhole.crm.activities.view"],["activitiesViewBitacora","dhole.crm.activities.view-bitacora"],["activitiesViewDetail","dhole.crm.activities.view-detail"],["activitiesEdit","dhole.crm.activities.edit"],["activitiesEditDetails","dhole.crm.activities.edit-details"],["activitiesComplete","dhole.crm.activities.complete"],["activitiesReschedule","dhole.crm.activities.reschedule"],["activitiesCancel","dhole.crm.activities.cancel"],["activitiesViewNotes","dhole.crm.activities.view-notes"],["activitiesCreateNote","dhole.crm.activities.create-note"],["activitiesCreateNoteCommitments","dhole.crm.activities.create-note-commitments"],["activitiesViewCommitments","dhole.crm.activities.view-commitments"],["activitiesViewParticipants","dhole.crm.activities.view-participants"],["activitiesAddParticipant","dhole.crm.activities.add-participant"],["activitiesRemoveParticipant","dhole.crm.activities.remove-participant"],["activitiesViewReport","dhole.crm.activities.view-report"],["calendarViewLabels","dhole.crm.calendar.view-labels"],["calendarViewUsers","dhole.crm.calendar.view-users"],["calendarViewInvitees","dhole.crm.calendar.view-invitees"]]) {
  assert.ok(scopes.includes(scope), scope)
  assert.ok(api.includes('CRM_GRANULAR_SCOPES.' + key), key)
 }
 assert.ok(api.includes('CRM_SCOPE_REQUIRED'))
})
