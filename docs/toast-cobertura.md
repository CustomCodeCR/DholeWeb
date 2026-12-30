# Cobertura de feedback en DholeWeb

## Sistema oficial

`App.vue` monta `DhToastContainer` una vez. `useToastStore` conserva la API de los consumidores existentes y concentra variantes, cola, deduplicación y temporizadores. `show` y `loading` devuelven un identificador. `update`, `dismiss` y `promise` permiten representar el ciclo de una acción con el mismo aviso. `runAction` ejecuta una acción explícita del usuario una sola vez. El proveedor anterior se reemplazó en el mismo componente. El inventario no encontró una biblioteca alternativa que retirar.

Para una acción nueva se entrega al store texto traducido y confirmado por el flujo que ejecutó la solicitud. Los contratos HTTP conservan sus valores de retorno. No se emiten toasts desde los clientes HTTP ni desde el canal de invalidaciones. La creación de notificaciones y el envío al cliente distinguen registro y entrega. Las confirmaciones y validaciones de formulario siguen en su ubicación original.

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
| Operations | `/operations/cases/:id` | QUO y costos | `OperationsCaseDetailView` | Vincular QUO, registrar cambios de servicios, validar costos, enviar y reintentar revisión | Sí e información de cola | Sí, parte heredado | Vinculación y estado del botón | Conectado y existente. Falta verificar lote con fallo parcial | Pendiente funcional |
| Operations | `/operations/cases/:id` | Tránsito y HUB | `OperationsCaseDetailView` | Guardar planes, vincular consolidado, registrar revisión, guardar estimaciones | Sí | Sí | Estado del botón | Conectado. Falta revisar todos los comandos de movimiento | Pendiente funcional |
| Operations | `/operations/cases/:id` | Destino, Panamá, Costa Rica y Regional | `OperationsCaseDetailView` | Guardar y validar gestiones, confirmar recepción y tareas de flujo | Sí, en acciones principales | Sí, parte heredado | Estado del botón | Existente. Revisar cobertura por tipo de etapa | Pendiente funcional |
| Operations | `/operations/cases/:id` | Finanzas / cliente | `OperationsCaseDetailView` | Actualizar estado financiero y encolar notificación | Éxito o recibido | Sí | Notificación al cliente | Conectado | Pendiente funcional |
| Operations | `/operations/cases/:id` | Documentación | `OperationsCaseDetailView` | Cargar lote, descargar, guardar borradores y actualizar vínculo Master | Sí | Sí. Se indica el registro parcial del lote | Carga por lote | Conectado. Revisar retiro, generación, OCR y evidencias | Pendiente funcional |
| Operations | `/operations/cases/:id` | Checklist | `OperationsCaseDetailView` | Colaboración, evidencia y tareas | Sí en colaboración | Sí | Estado del botón | Existente. Revisar acciones propias de Aperturas y checklist regional | Pendiente funcional |
| Operations | `/operations/itineraries` | Itinerarios | `OperationsItinerariesView` | Guardar y vincular, asignar equipos | Sí | Sí | Estado del botón | Existente | Pendiente funcional |
| Operations | `/operations/inventory`, `/operations/regional-tax`, `/operations/teams` | Inventario, pagos, asignaciones | `OperationsInventoryView`, `OperationsRegionalTaxView`, `OperationsTeamsView` | Guardar inventario, confirmar pago, descargar, gestionar miembros | Sí | Sí | Estado del botón | Conectado | Pendiente funcional |
| Pricing | `/pricing`, `/pricing/rates`, `/pricing/tariffs` | Tarifas | `PricingView`, `PricingRatesView`, `PricingTariffsView` | Duplicar tarifa, guardar y ratificar margen | Sí | Sí | Duplicación en `PricingView` | Conectado y existente. Revisar rutas activas de duplicación | Pendiente funcional |
| Pricing | `/pricing/rates/:rateId/wizard`, `/pricing/operations-reviews` | Wizard, alternativas y revisiones | Componentes de Wizard y `PricingOperationsReviewsView` | Guardar, aprobar, enviar, conciliar QUO-IDTRA | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente de cierre y revisión de todas las pestañas | Pendiente funcional |
| Pricing | `/pricing/imports`, `/pricing/own-lcl`, `/pricing/own-ltl`, `/pricing/costs` y rutas de Pricing del inventario | Importación, LCL, LTL, costos y catálogos | Vistas específicas | Importar por lote, guardar y preaprobar | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| CRM | `/crm/*` | Registros y detalle comercial | `CrmWorkspaceView`, `CrmRecordDetailView`, `CrmContactDetailView` | Guardar, cambiar etapa, reasignar, completar, cerrar, cancelar y vincular | Sí para las acciones conectadas | Sí | Estado del botón | Conectado. Pendientes relaciones secundarias, finanzas, contratos y agenda especializada | Pendiente funcional |
| SRM | `/srm/suppliers` | Proveedores | `SrmWorkspaceView` | Guardar y eliminar | Sí | Sí | Estado del botón | Conectado y existente. Pendientes pestañas especializadas | Pendiente funcional |
| Integrations | `/integrations/webhooks`, `/integrations/third-party` | Suscripciones, publicación, credenciales y claves | `WebhooksView`, `ThirdPartyApisView` | Guardar, activar, desactivar, emitir y revocar | Sí | Sí | Estado del botón | Conectado. Pendiente validación de todas las herramientas de prueba y registro | Pendiente funcional |
| Analytics | `/analytics` | Constructor | `AnalyticsPreviewView` | Guardar manualmente | Sí | Sí | Estado del botón | Conectado. El autosave conserva el estado en línea | Pendiente funcional |
| Storage | `/storage` | Archivos | `StorageView` | Iniciar descarga directa, eliminar | Sí | Sí | Estado del botón | Conectado y existente. Pendiente descarga desde visor | Pendiente funcional |
| Notifications | `/monitoring/notifications*` | Historial, creación y plantillas | `NotificationsView`, `NotificationCreateView` | Registrar, enviar y cancelar | Distingue envío confirmado y recepción | Sí | Estado del botón | Conectado y existente. Pendiente probar todas las plantillas | Pendiente funcional |
| Administración | `/auth/users*`, `/auth/roles*`, `/auth/scopes*`, `/auth/sessions*` | Gestión | Vistas de Auth y modales compartidos | Crear, editar, asignar permisos y revocar sesiones | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Sistema y Config | `/settings*`, `/config/catalogs`, `/monitoring/services` | Preferencias, catálogos y servicios | Vistas de configuración y monitoreo | Aplicar cambios y gestionar catálogos y servicios | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Dashboard, AuditLogs y Reports | `/home`, `/auditlogs/events`, `/reports/templates*` | Workspace, auditoría y plantillas | Vistas de dashboard, auditoría y reportes | Consultas, exportación, diseño de reportes | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión de exportaciones y consultas silenciosas | Pendiente funcional |
| Agent, AI, Scraping, Marketing, Origin público y laboratorio | Rutas del inventario | Superficies adicionales | Vistas específicas | Creación, edición, ejecución y exportación donde apliquen | Parcial, existente | Parcial, existente | Distinto por flujo | Pendiente revisión por acción | Pendiente funcional |
| Dynamics | `/dynamics` | Integración | Vista existente | Fuera del alcance de cambio | — | — | — | Excluido por solicitud | — |

## Validación local

- `pnpm build` ejecuta TypeScript, las regresiones del proyecto y el build de Vite. Las pruebas nuevas de feedback se ejecutan en esa cadena.
- Las pruebas focales cubren los cambios de apertura, marca bilingüe, cancelación, destino, reconciliación de eventos y el contrato del store de toast. Se ejecutaron también las suites de CRM y del administrador de APIs.
- Chromium comprobó las cuatro combinaciones de tema y escenario de la evidencia. Se verificaron tres tarjetas visibles, foco conservado, clics en el toast sobre un modal prioritario, cierre manual, acción contextual, detalle de traza, compatibilidad responsive y movimiento reducido.
- La regresión de routing de Operations usa el portal rediseñado y comprueba deduplicación, mensajes, iconos, posición, superposición y conservación del desplazamiento. Se ejecuta localmente con `DHOLE_CHROME=/usr/bin/chromium`.
- La revisión usa procedimientos y datos de prueba locales. Falta verificar con usuarios, permisos, estados y respuestas reales en staging. La versión candidata `7.47.45` queda pendiente de coordinación con el manifiesto de DholeSystem y del gate de versión para integrar en `develop`.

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
