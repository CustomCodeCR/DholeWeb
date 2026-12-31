# Cobertura de feedback en DholeWeb

## Sistema oficial

`App.vue` monta `DhToastContainer` una vez. `useToastStore` conserva la API de los consumidores existentes y concentra variantes, cola, deduplicación y temporizadores. `show` y `loading` devuelven un identificador. `update`, `dismiss` y `promise` permiten representar el ciclo de una acción con el mismo aviso. `runAction` ejecuta una acción explícita del usuario una sola vez. El proveedor anterior se reemplazó en el mismo componente. Los avisos con acción contextual tienen 15 segundos de lectura y se pausan al interactuar. Si una operación gestionada con `promise` falla después de cerrar su aviso de procesamiento, se anuncia el fallo mientras la sesión siga activa. El inventario no encontró una biblioteca alternativa que retirar.

Para una acción nueva se entrega al store texto traducido y confirmado por el flujo que ejecutó la solicitud. Los contratos HTTP conservan sus valores de retorno. No se emiten toasts desde los clientes HTTP ni desde el canal de invalidaciones. La reconexión automática de notificaciones conserva su evento de diagnóstico y su política de reintentos. La creación de notificaciones y el envío al cliente distinguen registro y entrega. Las confirmaciones y validaciones de formulario siguen en su ubicación original.

Los errores de una acción pasan por `normalizeToastError` cuando el consumidor usa `backendError`, `backendWarning` o `promise`. El normalizador usa códigos conocidos, estados HTTP y mensajes de recuperación. El detalle técnico admite identificadores de trazas con formato válido. Los detalles de una excepción y sus datos siguen disponibles en el objeto de error original. Algunos consumidores heredados aún construyen texto directamente. Su migración completa queda pendiente.

Impeccable se aplicó en modo Operate. Se revisaron superficie sólida, contraste, jerarquía, iconografía, densidad, interacción, movimiento reducido, disposición móvil y capas. Las capturas usan el componente y un `DhModal` real con datos de prueba.

| Escenario | Claro, escritorio | Oscuro, móvil |
| --- | --- | --- |
| Éxito, advertencia y error | [Captura](toast-evidencia/light-status.png) | [Captura](toast-evidencia/dark-status.png) |
| Procesamiento, información y acción contextual | [Captura](toast-evidencia/light-actions.png) | [Captura](toast-evidencia/dark-actions.png) |

## Flujos verificados e inventario pendiente

«Conectado» describe el cableado en el componente. «Componente» indica una prueba con datos simulados, sin servicios de staging. Las entradas «Existente» consumían el sistema global antes del rediseño. La revisión funcional con datos reales queda pendiente en todos los módulos.

| Módulo | Ruta | Pestaña o contexto | Componente | Acción | Éxito o recepción | Error | Procesamiento | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Núcleo | Todas | App y modal DH | `DhToastContainer`, `toastStore` | Mostrar, actualizar, cerrar, ejecutar acción contextual | Variantes globales | Normalización y detalle de traza | Variante persistente | Conectado | Unidad y componente |
| Auth | `/login`, `/change-password` | Acceso | `LoginView`, `ChangeTemporaryPasswordView` | Iniciar sesión, cambiar contraseña | Sí | Sí | Estado del botón | Conectado y existente | Pendiente funcional |
| Operations | `/operations/cases/new`, `/operations/cases/:id/edit` | Captura | `OperationsManualCreateView` | Crear, guardar, cargar y quitar adjuntos | Sí. Abrir expediente tras crear | Sí | Crear y cargar | Conectado | Fixture de guardar existente, API real pendiente |
| Operations | `/operations/apertures`, `/operations/cases/:id` | Aperturas y validación | `OperationsAperturesView`, `OperationsApertureValidationPanel` | Crear, asignar, aprobar y devolver | Sí | Sí | Estado del botón | Conectado | Pendiente funcional |
| Operations | `/operations/cases` | Listado y administración | `OperationsCasesView` | Cancelar trámite, cambiar consecutivo IDTRA o GCF | Sí | Sí | Estado del botón | Conectado | Regresión de cancelación, API real pendiente |
| Operations | `/operations/cases/:id` | Resumen y Origen | `OperationsCaseDetailView` | Guardar origen, confirmar zarpe, cambiar prioridad, asignación, cliente y estado | Sí | Sí, parte heredado | Estado del botón | Existente | Pendiente funcional |
| Operations | `/operations/cases/:id` | QUO y costos | `OperationsCaseDetailView` | Vincular QUO, registrar cambios de servicios, validar costos, enviar y reintentar revisión | Sí e información de cola | Sí, parte heredado | Vinculación y estado del botón | Conectado y existente. Lote con resumen de coincidencias y fallos | Pendiente funcional |
| Operations | `/operations/cases/:id` | Tránsito y HUB | `OperationsCaseDetailView` | Guardar planes, vincular consolidado, registrar revisión, guardar estimaciones | Sí | Sí | Estado del botón | Conectado. Falta revisar todos los comandos de movimiento | Pendiente funcional |
| Operations | `/operations/cases/:id` | Destino, Panamá, Costa Rica y Regional | `OperationsCaseDetailView` | Guardar y validar gestiones, confirmar recepción y tareas de flujo | Sí, en acciones principales | Sí, parte heredado | Estado del botón | Existente. Revisar cobertura por tipo de etapa | Pendiente funcional |
| Operations | `/operations/cases/:id` | Finanzas / cliente | `OperationsCaseDetailView` | Actualizar estado financiero y encolar notificación | Éxito o recibido | Sí | Notificación al cliente | Conectado | Pendiente funcional |
| Operations | `/operations/cases/:id` | Documentación | `OperationsCaseDetailView` | Cargar lote, descargar, guardar borradores y actualizar vínculo Master | Sí | Sí. Se indica el registro parcial del lote | Carga por lote | Conectado. Retiro de documentos cubierto; quedan evidencias por revisar | Pendiente funcional |
| Operations | `/operations/cases/:id` | Checklist | `OperationsCaseDetailView` | Colaboración, evidencia y tareas | Sí en colaboración | Sí | Estado del botón | Existente. Revisar acciones propias de Aperturas y checklist regional | Pendiente funcional |
| Operations | `/operations/itineraries` | Itinerarios | `OperationsItinerariesView` | Guardar y vincular, asignar equipos | Sí | Sí | Estado del botón | Existente | Pendiente funcional |
| Operations | `/operations/inventory`, `/operations/regional-tax`, `/operations/teams` | Inventario, pagos, asignaciones | `OperationsInventoryView`, `OperationsRegionalTaxView`, `OperationsTeamsView` | Guardar inventario, confirmar pago, descargar, gestionar miembros | Sí | Sí | Estado del botón | Conectado | Pendiente funcional |
| Pricing | `/pricing`, `/pricing/rates`, `/pricing/tariffs` | Tarifas | `PricingView`, `PricingRatesView`, `PricingTariffsView` | Duplicar tarifa, guardar y ratificar margen | Sí | Sí | Duplicación en `PricingView` | Conectado y existente. Revisar rutas activas de duplicación | Pendiente funcional |
| Pricing | `/pricing/rates/:rateId/wizard`, `/pricing/operations-reviews` | Wizard, alternativas y revisiones | Componentes de Wizard y `PricingOperationsReviewsView` | Guardar, aprobar, enviar, conciliar QUO-IDTRA | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente de cierre y revisión de todas las pestañas | Pendiente funcional |
| Pricing | `/pricing/imports`, `/pricing/own-lcl`, `/pricing/own-ltl`, `/pricing/costs` y rutas de Pricing del inventario | Importación, LCL, LTL, costos y catálogos | Vistas específicas | Importar por lote, guardar y preaprobar | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| CRM | `/crm/*` | Registros y detalle comercial | `CrmWorkspaceView`, `CrmRecordDetailView`, `CrmContactDetailView` | Guardar, cambiar etapa, reasignar, completar, cerrar, cancelar y vincular | Sí para las acciones conectadas | Sí | Estado del botón | Conectado. Incluye acciones secundarias, crédito, beneficios y procedimientos. Incluye guardado de contratos y agenda especializada. Queda verificar relaciones secundarias específicas | Pendiente funcional |
| SRM | `/srm/suppliers` | Proveedores | `SrmWorkspaceView` | Guardar y eliminar | Sí | Sí | Estado del botón | Conectado y existente | Pendiente funcional |
| Integrations | `/integrations/webhooks`, `/integrations/third-party` | Suscripciones, publicación, credenciales y claves | `WebhooksView`, `ThirdPartyApisView` | Guardar, activar, desactivar, emitir y revocar | Sí | Sí | Estado del botón | Conectado. Pruebas de API publicada y conexión con naviera instrumentadas | Pendiente funcional |
| Analytics | `/analytics` | Constructor | `AnalyticsPreviewView` | Guardar manualmente | Sí | Sí | Estado del botón | Conectado. El autosave conserva el estado en línea | Pendiente funcional |
| Storage | `/storage` | Archivos | `StorageView` | Iniciar descarga directa, eliminar | Sí | Sí | Estado del botón | Conectado y existente | Pendiente funcional |
| Notifications | `/monitoring/notifications*` | Historial, creación y plantillas | `NotificationsView`, `NotificationCreateView` | Registrar, enviar y cancelar | Distingue envío confirmado y recepción | Sí | Estado del botón | Conectado y existente. Pendiente probar todas las plantillas | Pendiente funcional |
| Administración | `/auth/users*`, `/auth/roles*`, `/auth/scopes*`, `/auth/sessions*` | Gestión | Vistas de Auth y modales compartidos | Crear, editar, asignar permisos y revocar sesiones | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Sistema y Config | `/settings*`, `/config/catalogs`, `/monitoring/services` | Preferencias, catálogos y servicios | Vistas de configuración y monitoreo | Aplicar cambios y gestionar catálogos y servicios | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Dashboard, AuditLogs y Reports | `/home`, `/auditlogs/events`, `/reports/templates*` | Workspace, auditoría y plantillas | Vistas de dashboard, auditoría y reportes | Consultas, exportación, diseño de reportes | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión de exportaciones y consultas silenciosas | Pendiente funcional |
| Agent, AI, Scraping, Marketing, Origin público y laboratorio | Rutas del inventario | Superficies adicionales | Vistas específicas | Creación, edición, ejecución y exportación donde apliquen | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Operations | `/operations/cases/:id` | Tránsito y Destino | `OperationsLegAirline` | Actualizar aerolínea del tramo | Sí | Normalizado | Estado del botón | Conectado | Pendiente funcional |
| Operations | `/operations/cases/:id` | Documentación | `OperationsCaseDetailView` | Analizar documento terrestre | Sí, tras validar el documento y su versión | Normalizado | Actualiza el mismo aviso | Conectado | Pendiente funcional |
| Pricing | `/pricing/operations-reviews` | Revisión operativa | `PricingOperationsReviewsView` | Cambiar estado, registrar decisión y solicitar reenvío | Sí, recepción informativa en reenvío | Normalizado | Mismo aviso al registrar la decisión | Conectado para estas acciones | Pendiente funcional |
| CRM | `/crm/*` | Documentos y envío de cotizaciones | `CrmDocumentsPanel`, `CrmQuoteDeliveryPanel` | Adjuntar por lote, descargar y guardar preferencia | Sí, resumen para el lote | Normalizado y con conteo parcial | Un aviso por carga | Conectado | Suite CRM y prueba funcional pendiente |
| SRM | `/srm/suppliers` | Rutas, bitácora, crédito y tarifas | `SrmSupplierRoutesPanel`, `SrmSupplierFollowupsPanel`, `SrmSupplierFilesPanel` | Guardar o eliminar cobertura, registrar seguimiento, adjuntar y descargar archivos | Sí, resumen para el lote | Normalizado y con conteo parcial | Un aviso por carga | Conectado | Suite CRM/SRM y prueba funcional pendiente |
| Storage y adjuntos compartidos | Rutas con visor de archivos | Vista previa | `StorageFileViewer` | Descargar original | Sí | Normalizado | Estado del botón | Conectado; la consulta de la vista previa usa su mensaje en línea | Pendiente funcional |
| Operations | `/operations/cases/:id` | Destino, documentos, bitácora y revisión de carga | `OperationsCaseDetailView` | Completar Destino, descargar adjunto privado, retirar referencia o versión, guardar carga y confirmar costos por lote | Sí, con resumen de lote | Normalizado | El lote usa el mismo aviso | Conectado en estas acciones | Regresiones de costo y routing; pendiente funcional |
| Pricing | `/pricing/rates*` | Wizard y listado | `PricingAlternativeWizardCrystal`, `PricingRatesView` | Descargar PDF, Excel y respaldo, eliminar respaldo, cargar anexos finales y eliminar tarifas | Sí, resultado parcial diferenciado | Normalizado | Un aviso por lote | Conectado en estas acciones | Suite de Pricing; pendiente funcional |
| CRM | `/crm/*` | Cuenta, prospecto, crédito y procedimientos | `CrmAccountHub`, `CrmAccountEditor`, `CrmLeadCommercialPanel`, `CrmContactForm`, `CrmCommercialBenefitsManager`, `CrmCreditCoverageManager`, `CrmSpecificProceduresManager` | Guardar cuenta, división, contacto, dirección, ruta, vínculo comercial, beneficio o procedimiento; resolver solicitud de crédito, guardar contrato con documento firmado y gestionar agenda | Sí, registro o recuperación de crédito informativos | Normalizado | Coberturas, procedimiento y solicitud de crédito | Conectado en estas acciones | Suite CRM; pendiente funcional |
| Integrations | `/integrations/webhooks`, `/integrations/third-party` | Pruebas y registro | `WebhooksView`, `ThirdPartyApisView` | Validar ruta y probar conexión o API publicada | Sí; HTTP 202 se anuncia como recibido | Normalizado | Mismo aviso en la prueba de API | Conectado en estas acciones | Build; pendiente funcional |
| AI y Scraping | `/ai/queue` y rutas de Scraping | Cola, ejecución manual, reglas y evidencias | `QueueControlCenterView`, `ScrapingView`, `ManualScrapingView` | Reintentar o retirar trabajo, ejecutar extracción y cambiar estado de reglas o evidencias | Confirmado o recibido según la acción | Normalizado | Mismo aviso en cola y ejecución manual | Conectado en estas acciones | Suite Agent y AI; pendiente funcional |
| Permisos y AuditLogs | `/auth/scopes`, `/auditlogs/events` | Consulta, filtros y detalle | `ScopesView`, `AuditLogsView` | Consultar | — | En línea | Estado del control | Solo lectura en estas vistas; la asignación de permisos se realiza en los editores | Build; pendiente funcional |
| Dashboard | `/home` | Reportes operativos | `RateOperationalReportsPanel` | Exportar tiempos de respuesta y tarifas pendientes | Sí, descarga iniciada | Normalizado | — | Conectado | Suite CRM incluye el contrato del reporte; pendiente funcional |
| Agent | `/agents/schedules`, `/agents/profiles/:id` | Programación y reglas de captura | `AgentSchedulesView`, `AgentCaptureRuleForm` | Solicitar ejecución y probar coincidencia de regla | Recepción en cola o resultado de prueba | Normalizado | Un aviso al solicitar ejecución | Conectado en estas acciones | Suite Agent; pendiente funcional |
| Administración y Catálogos | `/auth/users*`, `/auth/roles*`, `/config/catalogs` | Formularios | `UserFormDrawer`, `RoleFormDrawer`, `CatalogGroupFormDrawer` | Guardar usuario, acceso, rol y catálogo | Traducción específica del formulario | Normalizado | Estado del botón | Conectado en estas acciones | Build; pendiente funcional |
| Operations | Apertura, Origen, Documentación y Destino | Checklist, carga, documentación y preparación | `OperationsManualCreateView`, `OperationsCargoDetail`, `OperationsCaseDetailView` | Recuperar QUO aérea, completar o reabrir actividad, registrar servicio, guardar carga persistida y versión documental, iniciar Destino y preparar etapas | Confirmación o aviso informativo según el resultado | Normalizado | Estado del botón | Conectado en estas acciones | La regresión de carga verifica éxito del servidor y rechazo sin aviso de éxito |
| Pricing | Wizard | Vínculo QUO–IDTRA y revisión | `PricingAlternativeWizardCrystal` | Vincular o desvincular IDTRA, solicitar reenvío | Confirmación, recepción o rechazo | Normalizado en fallos de la solicitud | Actualiza el mismo aviso de vínculo | Conectado | Pendiente funcional |
| CRM y SRM | Fichas y agenda | Grupos, prospecto, colaboración, acceso e importación | Componentes de ficha CRM y workspace SRM | Archivar, vincular, retirar, guardar o invitar, completar compromisos, sincronizar QUO, importar socio | Confirmación y resultados parciales diferenciados | Normalizado en acciones añadidas | Estado del botón | Conectado en estas acciones | Pendiente funcional |
| Marketing y Reports | Firmas y reportes | Exportación y listado | `MarketingEmailSignaturesWorkspace`, `ReportTemplatesView` | Descargar PNG, gestionar firmas | Descarga iniciada y escritura confirmada | Normalizado | Estado del botón | Consultas de filtros, paginación y actualización silenciosa conservan errores en línea | Pendiente funcional |
| Config | Apariencia | Imágenes de perfil | `AppearanceSettingsView` | Subir o retirar foto y mascota | Confirmación de persistencia | Normalizado | Estado del control de carga | Conectado en estas acciones | Pendiente funcional |
| Dynamics | `/dynamics` | Integración | Vista existente | Fuera del alcance de cambio | — | — | — | Excluido por solicitud | — |

## Validación local

- `DHOLE_CHROME=/usr/bin/chromium npm run build` pasó con 969 pruebas, TypeScript y Vite. La cadena incluye las cinco pruebas del proveedor, una de ellas cubre el fallo tras cerrar el aviso de procesamiento y el descarte de resultados de una sesión anterior.
- Pasaron las suites `test:crm` (299), `test:operations` (65 con Chromium) y `test:realtime-f4` (32). Las pruebas de Operations y realtime cubren la reconciliación y las actualizaciones silenciosas con datos simulados.
- Chromium comprobó las cuatro combinaciones de tema y escenario de la evidencia. Se verificaron tres tarjetas visibles, foco conservado, clics en el toast sobre un modal prioritario, cierre manual, acción contextual, detalle de traza, compatibilidad responsive y movimiento reducido.
- La regresión de routing de Operations usa el portal rediseñado y comprueba deduplicación, mensajes, iconos, posición, superposición y conservación del desplazamiento. Se ejecuta localmente con `DHOLE_CHROME=/usr/bin/chromium`.
- Impeccable midió la pila activa en escritorio con 12 elementos, 3 pares y 0 alertas de alineación. Las cuatro capturas se generaron con el fixture del modal DH a 1440 × 900 y 390 × 844. También se revisó 568 × 320 con el formulario activo y la pila desplazable.
- La revisión usa procedimientos y datos de prueba locales. Falta verificar con usuarios, permisos, estados y respuestas reales en staging. El PR #2126 de la candidata `7.47.45` está abierto para revisión. El 404 original correspondía a la rama homónima ausente en DholeSystem. La rama candidata ya responde por API pública y por raw; el gate local de coordinación valida la coincidencia de versión e identificadores. La cobertura pendiente y los smoke tests de staging siguen siendo condiciones para promover.

## Inventario del router

El inventario incluye redirects y se generó desde `src/core/router/index.ts`. Sirve para localizar superficies pendientes. Una ruta inventariada no implica que cada acción de esa ruta esté instrumentada.

| Ruta | Punto de entrada |
| --- | --- |
| `/login` | AuthLayout |
| `/login (index)` | LoginView |
| `/change-password` | AuthLayout |
| `/change-password (index)` | ChangeTemporaryPasswordView |
| `/origin` | PublicOriginOfficeView |
| `/` | Redirect, MainLayout |
| `/email-signatures` | MarketingView |
| `/marketing` | Redirect |
| `/integrations/webhooks` | WebhooksView |
| `/integrations/third-party` | ThirdPartyApisView |
| `/dynamics` | DynamicsView |
| `/lab/animaciones` | UiMotionLabView |
| `/home` | DashboardView |
| `/analytics` | AnalyticsPreviewView |
| `/operations/cases` | OperationsCasesView |
| `/operations/cases/new` | OperationsManualCreateView |
| `/operations/cases/:id/edit` | OperationsManualCreateView |
| `/operations/cases/:id` | OperationsCaseDetailView |
| `/operations/itineraries` | OperationsItinerariesView |
| `/operations/regional-tax` | OperationsRegionalTaxView |
| `/operations/inventory` | OperationsInventoryView |
| `/operations/gcf` | OperationsGcfHistoryView |
| `/operations/teams` | OperationsTeamsView |
| `/operations/apertures` | Redirect |
| `/crm` | CrmLandingView |
| `/crm/dashboard` | CrmWorkspaceView |
| `/crm/accounts` | CrmWorkspaceView |
| `/crm/accounts/:id` | CrmRecordDetailView |
| `/crm/contacts` | CrmContactsDirectory |
| `/crm/contacts/:id` | CrmContactDetailView |
| `/crm/leads` | CrmWorkspaceView |
| `/crm/leads/:id` | CrmRecordDetailView |
| `/crm/opportunities` | CrmWorkspaceView |
| `/crm/opportunities/:id` | CrmRecordDetailView |
| `/crm/activities` | CrmWorkspaceView |
| `/crm/activities/:id` | CrmRecordDetailView |
| `/crm/followups` | CrmWorkspaceView |
| `/crm/followups/:id` | CrmRecordDetailView |
| `/crm/analyses` | CrmWorkspaceView |
| `/crm/analyses/:id` | CrmRecordDetailView |
| `/crm/finance` | CrmWorkspaceView |
| `/crm/settings` | CrmWorkspaceView |
| `/crm/settings/:id` | CrmRecordDetailView |
| `/srm` | Redirect |
| `/srm/suppliers` | SrmWorkspaceView |
| `/auth/users` | UsersView |
| `/auth/users/:id` | UserDetailView |
| `/auth/roles` | RolesView |
| `/auth/roles/:id` | RoleDetailView |
| `/auth/scopes` | ScopesView |
| `/auth/scopes/:id` | ScopeDetailView |
| `/auth/sessions` | SessionsView |
| `/auth/sessions/:id` | SessionDetailView |
| `/config/catalogs` | CatalogsView |
| `/pricing` | PricingOverviewView |
| `/pricing/own-lcl` | PricingOwnLclView |
| `/pricing/own-ltl` | PricingOwnLtlView |
| `/pricing/imports` | PricingImportsView |
| `/pricing/news` | PricingLogisticsNewsView |
| `/pricing/imports/review/:batchId` | PricingImportReviewView |
| `/pricing/email-imports` | PricingEmailImportsView |
| `/pricing/email-source/:batchId` | PricingEmailSourceView |
| `/pricing/seller-rates/:rateId` | PricingSellerRateDetailView |
| `/pricing/rates/:rateId/wizard` | PricingOverviewView |
| `/pricing/rates` | PricingRatesView |
| `/pricing/operations-reviews` | PricingOperationsReviewsView |
| `/pricing/linked-seller-requests` | PricingLinkedSellerRequestsView |
| `/pricing/tariffs` | PricingTariffsView |
| `/pricing/rate-comparisons/:comparisonId` | PricingRateComparisonView |
| `/pricing/ftl-tariffs` | PricingFtlTariffsView |
| `/pricing/commercial-report` | PricingCommercialReportView |
| `/pricing/seller-visibility` | PricingSellerVisibilityView |
| `/pricing/competition` | PricingCompetitorTariffsView |
| `/pricing/competition/analysis` | PricingCompetitorAnalysisView |
| `/pricing/costs` | PricingCostsView |
| `/pricing/rate-terms` | PricingRateTermsView |
| `/monitoring/notifications` | NotificationsView |
| `/monitoring/notifications/new` | NotificationCreateView |
| `/monitoring/notifications/templates` | NotificationTemplatesView |
| `/monitoring/notifications/templates/new` | NotificationTemplateDesignerView |
| `/monitoring/notifications/templates/:id` | NotificationTemplateDesignerView |
| `/notifications` | Redirect |
| `/notifications/new` | Redirect |
| `/notifications/templates` | Redirect |
| `/notifications/templates/new` | Redirect |
| `/notifications/templates/:id` | Redirect |
| `/reports/templates` | ReportTemplatesView |
| `/reports/templates/new` | ReportTemplateDesignerView |
| `/reports/templates/:id` | ReportTemplateDesignerView |
| `/auditlogs/events` | AuditLogsView |
| `/monitoring/services` | ServicesMonitoringView |
| `/storage` | StorageView |
| `/agents` | Redirect |
| `/agents/profiles` | AgentProfilesView |
| `/agents/profiles/new` | AgentProfileWizardView |
| `/agents/profiles/:id` | AgentProfileDetailView |
| `/agents/profiles/:id/edit` | AgentProfileWizardView |
| `/agents/generations` | AgentGenerationOrchestratorView |
| `/agents/maersk` | MaerskOperationsView |
| `/agents/executions` | AgentExecutionsView |
| `/agents/executions/:id` | AgentExecutionDetailView |
| `/agents/advanced` | AgentAdvancedSettingsView |
| `/agents/providers` | AgentProvidersView |
| `/agents/definitions` | AgentDefinitionsView |
| `/agents/credentials` | AgentCredentialsView |
| `/agents/browser-profiles` | AgentBrowserProfilesView |
| `/agents/schedules` | AgentSchedulesView |
| `/ai/queue` | QueueControlCenterView |
| `/ai` | AiConsoleView |
| `/settings` | SettingsView |
| `/settings/appearance` | AppearanceSettingsView |
| `/settings/shortcuts` | ShortcutSettingsView |
| `/settings/pricing-selects` | PricingSelectSettingsView |
| `/:pathMatch(.*)*` | Redirect |
