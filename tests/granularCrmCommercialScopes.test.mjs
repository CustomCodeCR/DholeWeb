import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const source = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('CRM granular permissions cover distinct method and route pairs', () => {
 const scopes = source('src/core/auth/scopes.ts')
 const api = source('src/modules/crm/services/crmApi.ts')
 for (const [key, code] of [["accountsViewFilterOptions","dhole.crm.accounts.view-filter-options"],["accountsViewLabels","dhole.crm.accounts.view-labels"],["accountsViewDetail","dhole.crm.accounts.view-detail"],["accountsViewChangeHistory","dhole.crm.accounts.view-change-history"],["accountsEditLogo","dhole.crm.accounts.edit-logo"],["accountsViewAssignments","dhole.crm.accounts.view-assignments"],["accountsViewAssignedExecutive","dhole.crm.accounts.view-assigned-executive"],["accountsViewAssignedExecutives","dhole.crm.accounts.view-assigned-executives"],["accountsViewQuoteDeliveryPreference","dhole.crm.accounts.view-quote-delivery-preference"],["accountsEditQuoteDeliveryPreference","dhole.crm.accounts.edit-quote-delivery-preference"],["accountsViewBusinessActivities","dhole.crm.accounts.view-business-activities"],["accountsCreateBusinessActivity","dhole.crm.accounts.create-business-activity"],["contactsViewByAccount","dhole.crm.contacts.view-by-account"],["contactsViewOperations","dhole.crm.contacts.view-operations"],["contactsEditRoleFlags","dhole.crm.contacts.edit-role-flags"],["contactsLinkAccount","dhole.crm.contacts.link-account"],["contactsViewDetail","dhole.crm.contacts.view-detail"],["contactsViewLinkedAccounts","dhole.crm.contacts.view-linked-accounts"],["contactsViewPreferences","dhole.crm.contacts.view-preferences"],["contactsEditPreferences","dhole.crm.contacts.edit-preferences"],["contactsViewConsents","dhole.crm.contacts.view-consents"],["opportunitiesViewDetail","dhole.crm.opportunities.view-detail"],["opportunitiesMoveStage","dhole.crm.opportunities.move-stage"],["opportunitiesViewStageHistory","dhole.crm.opportunities.view-stage-history"],["opportunitiesViewContacts","dhole.crm.opportunities.view-contacts"],["opportunitiesAddContact","dhole.crm.opportunities.add-contact"],["opportunitiesViewNegotiations","dhole.crm.opportunities.view-negotiations"],["opportunitiesCreateNegotiation","dhole.crm.opportunities.create-negotiation"]]) {
  assert.ok(scopes.includes(code))
  assert.ok(api.includes('CRM_GRANULAR_SCOPES.' + key))
 }
 assert.ok(api.includes('CRM_SCOPE_REQUIRED'))
 assert.ok(source('src/modules/crm/views/CrmRecordDetailView.vue').includes('CRM_GRANULAR_SCOPES.opportunitiesMoveStage'))
 assert.ok(source('src/modules/crm/views/CrmContactDetailView.vue').includes('canEditRoleFlags'))
})
