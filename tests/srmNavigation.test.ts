import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
const read = (file: string) => readFileSync(file, 'utf8')
const layout = read('src/shared/components/layouts/MainLayout.vue')
const sidebar = read('src/core/composables/useSidebarItems.ts')
const router = read('src/core/router/index.ts')
const view = read('src/modules/srm/views/SrmWorkspaceView.vue')
const client = read('src/modules/srm/services/srmApi.ts')
const supplierValidation = read('src/modules/srm/utils/srmSupplierSave.ts')
test('SRM has one supplier directory; old URLs redirect safely', () => {
  assert.match(layout, /label: t\('srm.suppliers'\), path: '\/srm\/suppliers'/)
  assert.doesNotMatch(layout, /srmChildren.push/)
  assert.match(sidebar, /to: '\/srm\/suppliers'/)
  assert.doesNotMatch(sidebar, /to: '\/srm\/performance'|to: '\/srm\/contracts'/)
  assert.match(router, /path: 'srm',\s*name: 'srm-home',\s*redirect:/)
  assert.match(router, /'srm\/performance', 'srm\/contracts'/)
  assert.doesNotMatch(view, /<RouterLink v-for="item in sections"/)
})
test('supplier directory uses fixed categories, persists in Config and retains legacy links', () => {
  assert.match(client, /\/api\/config\/srm/)
  assert.match(view, /SrmApi.list\('suppliers'\)/)
  assert.match(view, /SrmApi.create\('suppliers'/)
  assert.match(view, /SrmApi.updateSupplier/)
  assert.match(view, /resolvedSupplierTypes/)
  assert.match(view, /SrmApi.importLegacyPartner/)
})
test('SRM supplier pages require dedicated scopes and use DhDrawer tabs', () => {
  assert.match(view, /SRM_CONFIG_SCOPES.suppliersView/)
  assert.match(router, /requiredScope: SRM_CONFIG_SCOPES.suppliersView/)
  assert.match(sidebar, /requiredScope: SRM_CONFIG_SCOPES.suppliersView/)
  assert.match(layout, /canView\(SRM_CONFIG_SCOPES.suppliersView\)/)
  assert.match(view, /SRM_CONFIG_SCOPES.suppliersCreate/)
  assert.match(view, /SRM_CONFIG_SCOPES.suppliersEdit/)
  assert.match(client, /fetchClient/)
  assert.match(view, /<DhDrawer :open="formVisible"/)
  assert.match(view, /<DhDrawer :open="detailsVisible/)
  assert.match(view, /role="tablist"/)
})

test('SRM uses Dhole multi-selects for categories and countries and preserves legacy fields', () => {
  assert.match(view, /<DhMultiSelect v-model="supplierType"/)
  assert.match(view, /<DhMultiSelect v-model="countryIds"/)
  assert.match(view, /supplierTypes: selectedTypes/)
  assert.match(view, /countryIds: selectedCountries/)
  assert.match(view, /supplierType: selectedTypes\[0\]/)
  assert.match(view, /countryId: selectedCountries\[0\]/)
  assert.match(view, /supplierCategories\(item\)/)
  assert.match(view, /supplierCountries\(selected\)/)
  assert.doesNotMatch(view, /<select v-model="countryId"/)
  assert.doesNotMatch(view, /<input v-model="shipmentModes" type="checkbox"/)
})

test('SRM does not request or render shipment modes and retains historical metadata', () => {
  assert.doesNotMatch(view, /<DhMultiSelect v-model="shipmentModes"/)
  assert.doesNotMatch(view, /const shipmentModes = ref|const modeOptions =|normalizeSupplierModes/)
  assert.doesNotMatch(view, /Modalidades|Shipment modes|!shipmentModes\.length|!shipmentModes\.value\.length/)
  assert.doesNotMatch(view, /shipmentModes: \[\.\.\.new Set\(shipmentModes\.value\)\]/)
  assert.match(view, /const retained = editing\.value \? metadata\(editing\.value\) : \{\}/)
  assert.match(view, /\.\.\.retained,/)
  assert.match(view, /if \(!countryIds\.value\.length\)/)
})

test('SRM categorizes each logistics service and exposes the explicit terrestrial carrier category', () => {
  const expected = [
    ['agent', 'Agente'],
    ['coloader', 'Coloader'],
    ['carrier', 'Naviera'],
    ['airline', 'Aerolínea'],
    ['sister-company', 'Empresa hermana'],
    ['other', 'Otros'],
    ['international-air', 'Transporte Internacional Aéreo'],
    ['international-maritime', 'Transporte Internacional Marítimo'],
    ['international-land', 'Transporte Internacional Terrestre'],
    ['road-transport', 'Transportista terrestre'],
    ['fiscal-warehouse', 'Almacén Fiscal'],
    ['general-warehouse', 'Almacén General'],
    ['lawyer', 'Abogado'],
    ['local-land', 'Transporte Local Terrestre'],
    ['customs-agency', 'Agencia de Aduanas'],
    ['freight-consolidator', 'Consolidadora de Carga'],
    ['inventory-control', 'Control de Inventario'],
  ]
  const categoryList = view.match(/const categoryOptions = \[([\s\S]*?)\]/)?.[1] ?? ''
  const values = [...categoryList.matchAll(/\{ value: '([^']+)', label: '([^']+)' \}/g)]
    .map((match) => [match[1], match[2]])
  assert.deepEqual(values, expected)
  assert.ok(!values.some(([slug]) => slug === 'transport' || slug === 'road'))
  assert.match(view, /transportista: 'road-transport'/)
  assert.match(view, /'road-legacy': 'road-transport'/)
  assert.doesNotMatch(view, /customSupplierType|__custom__/)
  assert.match(view, /normalizeSupplierCategory/)
  assert.match(view, /legacySupplierTypes/)
})

test('supplier forms expose requested RUC/NIT while preserving old metadata and hiding website', () => {
  assert.match(view, /v-model="taxId"/)
  assert.match(view, /taxId: upper\(taxId\.value\)/)
  assert.match(view, /v-model="companyPhone"/)
  assert.match(view, /v-model="address"/)
  assert.match(view, /v-model="observations"/)
  assert.match(view, /v-model="economicActivityCode"/)
  assert.match(view, /const retained = editing\.value \? metadata\(editing\.value\) : \{\}/)
  assert.match(view, /\.\.\.retained,/)
  assert.doesNotMatch(view, /v-model="website"/)
})

test('supplier contacts are optional and empty rows do not block saving', () => {
  assert.match(view, /Contactos del proveedor <span[^>]+>\(opcional\)<\/span>/)
  assert.match(view, /const filledContacts = contacts\.value\.map/)
  assert.match(view, /\.filter\(contact => contact\.name \|\| contact\.email \|\| contact\.phone \|\| contact\.role\)/)
  assert.match(view, /contacts: filledContacts/)
  assert.match(view, /filledContacts\[0\]\?\.name/)
  assert.doesNotMatch(view, /!contacts\.value\.length|!contacts\.length/)
  assert.match(view, /:required="Boolean\(contact\.email\.trim\(\) \|\| contact\.phone\.trim\(\) \|\| contact\.role\.trim\(\)\)"/)
})

test('SRM has a clean directory layout without visible internal codes or dashboard cards', () => {
  const template = view.split('<template>')[1] ?? ''
  assert.match(template, /Directorio de proveedores/)
  assert.match(template, /Seleccioná un proveedor/)
  assert.match(template, /filteredSuppliers\.length/)
  assert.match(template, /openDetails\(item\)/)
  assert.doesNotMatch(template, /selected\.code|item\.code|row\.code|legacyCode/)
  assert.doesNotMatch(template, /Origen de la información|Proveedores disponibles|Incorporación a SRM|<nav(?! role="tablist")/)
  assert.match(template, /<nav role="tablist"/)
  assert.match(template, /data-srm-accordion="identity"/)
  assert.match(template, /data-srm-accordion="tariffs"/)
  assert.doesNotMatch(template, /Condiciones comerciales|Ficha proveedor/)
  assert.match(template, /Historial comercial/)
  assert.match(view, /SrmApi\.importLegacyPartner/)
})

test('SRM supplier uses the CRM credit fields, catalog currency and coverage pickers', () => {
  assert.match(view, /CrmCatalogPicker from '@\/modules\/crm\/components\/CrmCatalogPicker\.vue'/)
  assert.match(view, /CrmCreditCoveragePicker from '@\/modules\/crm\/components\/CrmCreditCoveragePicker\.vue'/)
  assert.match(view, /creditCoverageLabel/)
  assert.match(view, /const creditEnabled = ref\(false\)/)
  assert.match(view, /v-model="creditEnabled" type="checkbox"/)
  assert.match(view, /v-model="creditDays"/)
  assert.match(view, /v-model="creditLimit"/)
  assert.match(view, /v-model="monthlyFinancing"/)
  assert.match(view, /v-model="lateInterest"/)
  assert.match(view, /v-model="creditNotes"/)
  assert.match(view, /v-model="creditReviewAt"/)
  assert.match(view, /<CrmCatalogPicker v-model="creditCurrency"/)
  assert.match(view, /catalog-group-slug="currencies" value-kind="value"/)
  assert.match(view, /<CrmCreditCoveragePicker v-model="includedCreditModel"/)
  assert.match(view, /<CrmCreditCoveragePicker v-model="excludedCreditModel"/)
  assert.doesNotMatch(view, /<DhSelect v-model="paymentType"/)
})
test('SRM credit retains historic terms, persists CRM-equivalent fields, and validates them', () => {
  assert.match(view, /info.creditDays \?\? info.days/)
  assert.match(view, /info.creditLimit \?\? info.limit/)
  assert.match(view, /info.paymentConditions/)
  assert.match(view, /creditEnabled.value = terms.paymentType === 'credit'/)
  assert.match(view, /creditDays.value = terms.days === null/)
  assert.match(view, /creditIncluded.value = \[\.\.\.terms.includedServices\]/)
  assert.match(supplierValidation, /days > 3650/)
  assert.match(supplierValidation, /validCreditPrecision\(limit, 2\)/)
  assert.match(supplierValidation, /validCreditPrecision\(monthly, 4\)/)
  assert.match(supplierValidation, /draft.creditIncluded.some\(code => draft.creditExcluded.includes\(code\)\)/)
  assert.match(view, /creditTerms:|creditTerms,/)
  assert.match(view, /creditDays: Number\(creditDays.value\)/)
  assert.match(view, /creditLimit: Number\(creditLimit.value\)/)
  assert.match(view, /monthlyFinancingPct: Number\(monthlyFinancing.value\)/)
  assert.match(view, /lateInterestMonthlyPct: Number\(lateInterest.value\)/)
  assert.match(view, /paymentConditions: creditNotes.value.trim\(\)/)
  assert.match(view, /includedServices: \[\.\.\.new Set\(creditIncluded.value\)\]/)
  assert.match(view, /excludedServices: \[\.\.\.new Set\(creditExcluded.value\)\]/)
  assert.match(view, /reviewAt: creditReviewAt.value/)
  assert.match(view, /supplierCreditTerms\(selected\)\.includedServices/)
  assert.match(view, /supplierCreditTerms\(selected\)\.excludedServices/)
})

test('SRM supplier contact phone follows the selected country', () => {
  assert.ok(view.includes("import CrmPhoneInput from '@/modules/crm/components/CrmPhoneInput.vue'"))
  assert.ok(view.includes('<CrmPhoneInput v-model="contact.phone"'))
  assert.ok(view.includes(':country-id="contact.countryId || countryIds[0] ||'))
  assert.ok(view.includes('v-model="contact.countryId"'))
  assert.ok(view.includes('countryId: countryIds.value.includes(contact.countryId)'))
})
test('SRM save button triggers validation and create/update even with invalid HTML inputs', () => {
  assert.ok(view.includes('novalidate @submit.prevent="submitSupplierSafely"'))
  assert.ok(view.includes('type="submit" form="srm-supplier-form" :disabled="saving || !(editing ? canEditSuppliers : canCreateSuppliers)"'))
  assert.ok(view.includes('data-srm-save-button'))
  assert.ok(view.includes('async function submitSupplierSafely()'))
  assert.ok(view.includes('data-srm-save-error'))
  assert.ok(view.includes('if (!supplierName.value.trim())'))
  assert.ok(view.includes('if (!validSupplierType.value)'))
  assert.ok(view.includes("SrmApi.create('suppliers'"))
  assert.ok(view.includes('SrmApi.updateSupplier(editing.value.id'))
})

test('SRM supplier removal uses scoped soft delete with confirmation and handles linked records', () => {
  assert.match(view, /auth\.hasScope\(SRM_CONFIG_SCOPES\.suppliersDelete\)/)
  assert.match(client, /requireSrmScope\(SRM_CONFIG_SCOPES\.suppliersDelete\)/)
  assert.match(view, /canArchiveSuppliers && !item\.isSystem/)
  assert.match(view, /canArchiveSuppliers && !selected\.isSystem/)
  assert.match(view, /data-srm-delete-confirmation/)
  assert.match(view, /data-srm-delete-confirm/)
  assert.match(view, /SrmApi\.deleteSupplier\(supplier\.id\)/)
  assert.match(view, /srm_supplier_has_dependencies/)
  assert.match(client, /async deleteSupplier\(id: string\)/)
  assert.match(client, /method: 'DELETE'/)
  assert.doesNotMatch(client, /config\/catalog-items\/.*DELETE/)
})
