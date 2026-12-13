import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('22 collaboration and document scope route mappings', () => {
 const scopes = read('src/core/auth/scopes.ts')
 const api = read('src/modules/operations/services/operationsApi.ts')
 for (const [key, scope] of [["collaborationView","dhole.operations.collaboration.view"],["collaborationCreateNote","dhole.operations.collaboration.create-note"],["collaborationCreateAttachment","dhole.operations.collaboration.create-attachment"],["collaborationCreateInstruction","dhole.operations.collaboration.create-instruction"],["collaborationCreateFollowup","dhole.operations.collaboration.create-followup"],["collaborationCreateTask","dhole.operations.collaboration.create-task"],["collaborationEditTask","dhole.operations.collaboration.edit-task"],["collaborationDeleteTask","dhole.operations.collaboration.delete-task"],["collaborationCompleteTask","dhole.operations.collaboration.complete-task"],["documentsView","dhole.operations.documents.view"],["documentsCreate","dhole.operations.documents.create"],["documentsReview","dhole.operations.documents.review"],["roadDocumentsViewReference","dhole.operations.road-documents.view-reference"],["roadDocumentsViewDraft","dhole.operations.road-documents.view-draft"],["roadDocumentsViewPreview","dhole.operations.road-documents.view-preview"],["roadDocumentsEditDraft","dhole.operations.road-documents.edit-draft"],["roadDocumentsAnalyze","dhole.operations.road-documents.analyze"],["roadDocumentsViewManifest","dhole.operations.road-documents.view-manifest"],["documentsCreateLegacy","dhole.operations.documents.create-legacy"],["documentsCreateExtraction","dhole.operations.documents.create-extraction"],["customerNotificationsView","dhole.operations.customer-notifications.view"],["customerNotificationsSend","dhole.operations.customer-notifications.send"]]) {
  assert.ok(scopes.includes(scope), scope)
  assert.ok(api.includes('OPERATIONS_SCOPES.granular.' + key), key)
 }
 assert.ok(api.includes('assertOperationsScope(OPERATIONS_SCOPES.granular.roadDocumentsViewPreview'))
})
