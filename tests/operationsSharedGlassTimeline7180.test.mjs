import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { operationalTimelinePhases, checklistPhaseGroups, destinationTimelineCategory, orderDestinationFormPhases, destinationTimelineGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
const css = read('src/assets/theme.css')
test('origin and transit timelines are ordered using the same checklist rule categories', () => {
  for (const department of ['COORDINACION_ORIGEN','TRANSITO']) {
    const phases = operationalTimelinePhases(department)
    assert.deepEqual(phases.map(p => p.order), [...phases.map(p => p.order)].sort((a,b)=>a-b))
    assert.deepEqual(checklistPhaseGroups(department, phases.flatMap(p=>p.codes.map(code=>({code})))).map(p=>p.key), phases.map(p=>p.key))
  }
  assert.deepEqual(orderDestinationFormPhases('PANAMA',[2,13,1,3]), [1,3,13,2])
  assert.equal(destinationTimelineCategory(13), 'connection')
  assert.equal(destinationTimelineCategory(16), 'border')
})
test('shared DH cards use global glass and no longer render flat Origin panes', () => {
  assert.match(read('src/shared/components/molecules/DhCard.vue'), /dh-glass dh-liquid/)
  assert.doesNotMatch(view, /surface: 'flat'|originBento \? 'flat'/)
  assert.match(view, /class="dh-operational-surface"/)
  assert.match(view, /<OperationsStageTimeline/ )
  assert.match(read('src/modules/operations/components/OperationsStageTimeline.vue'), /dh-operational-timeline/)
  assert.match(css, /\.dh-operational-timeline \.dh-glass \.dh-glass \{[\s\S]*?backdrop-filter: none/)
  assert.match(css, /:root\.dh-glass-disabled :is\(\.dh-glass, \.dh-glass-strong\)/)
  assert.match(css, /backdrop-filter: blur\(var\(--dh-blur\)\)/)
  assert.match(read('src/modules/operations/components/OperationsApertureValidationPanel.vue'), /class="dh-operational-timeline"/)
})
test('navigation and progress only reuse persisted scoped checklist tasks', () => {
  assert.match(view, /task.caseStageId === section.scope.stageId/)
  assert.match(view, /checklistStageIds.value.has\(target.dataset.timelineStage\)/)
  assert.match(view, /target.scrollIntoView/)
  assert.match(view, /canNavigateChecklistTimeline\(group.key\)/)
  assert.match(view, /:disabled="!section.checks.every\(c=>c.complete\) \|\| !stageCanAdvance\(section.scope.stageId\)/)
})
test('appearance switches apply global variables immediately and enqueue existing preference patch', () => {
  const theme = read('src/core/stores/themeStore.ts')
  assert.match(theme, /queueProfileSection\('theme', \{ glassEnabled: enabled \}\)/)
  assert.match(theme, /queueProfileSection\('theme', \{ glassOpacity: this.glassOpacity \}\)/)
  assert.match(theme, /applyLiquidBlur\(enabled \? blur : 0\)/)
  assert.match(theme, /glassEnabled = data.glassEnabled !== false/)
  assert.match(theme, /glassOpacity = normalizeGlassOpacity\(data.glassOpacity\)/)
  const appearance = read('src/modules/settings/views/AppearanceSettingsView.vue')
  assert.match(appearance, /@update:model-value="themeStore.setGlassEnabled"/)
  assert.match(appearance, /@update:model-value="themeStore.setGlassOpacity"/)
})

test('destination phases use the same external heading, scoped progress and real checklist categories', () => {
  const timeline = read('src/modules/operations/components/OperationsStageTimeline.vue')
  assert.match(timeline, /class="dh-timeline-heading"/)
  assert.match(timeline, /:data-timeline-stage="step.stageId"/)
  assert.match(view, /<OperationsStageTimeline nested :steps="destinationSteps\(section\)"/)
  assert.doesNotMatch(view, /dh-timeline-inline-number/)
  assert.match(view, /:style="\{ order: destinationCardOrder\(section,phase\) \}"/)
  assert.match(view, /scopedStage \? target.dataset.timelineStage === scopedStage/)
  assert.match(view, /row.task\?\.caseStageId === stageId/)
  assert.deepEqual(destinationTimelineGroups('PANAMA',[2,13,1,3,9,10,11]).map(group=>[group.key, group.phases]), [
    ['arrival',[1,9]],['customs',[3,10,11]],['connection',[13]],['free-days',[2]],
  ])
  assert.deepEqual(destinationTimelineGroups('COSTA_RICA',[7,6,4,1]).map(group=>[group.key,group.phases]), [
    ['arrival',[1]],['warehouse',[6,7]],['delivery',[4]],
  ])
  assert.deepEqual(destinationTimelineGroups('REGIONAL',[19,16,15,8]).map(group=>group.key), ['coordination','border','customs','closure'])
  assert.deepEqual(destinationTimelineGroups('DESTINO',[]), [])
})
