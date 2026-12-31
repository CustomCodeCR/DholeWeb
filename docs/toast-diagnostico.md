# Diagnóstico inicial de feedback en DholeWeb

Base de revisión: `develop` en `dcf0334`. El router, `src/modules`, las capas de cliente HTTP y realtime, los componentes compartidos y las dependencias definen el inventario inicial.

| Área | Hallazgo antes del cambio |
| --- | --- |
| Aplicación | `App.vue` ya monta un único `DhToastContainer`, incluidas las rutas públicas. El sistema usa Pinia y Lucide. No se encontró una biblioteca de toast instalada ni alertas nativas mediante `alert()`. Las confirmaciones y los mensajes en línea tienen funciones distintas y se conservan. |
| Toast | Cuatro variantes y una duración predeterminada de 3,5 s. Sin cola, deduplicación, acción contextual, pausa ni ciclo de procesamiento. El contenedor puede capturar clics fuera de las tarjetas y el cierre carece de etiqueta accesible. |
| HTTP | `fetchConfig` y `fetchBlobClient` no generan toasts globales. `getApiErrorMessage` puede devolver texto arbitrario del cuerpo o de la excepción. Las mutaciones y las consultas deben conservar su semántica y las llamadas automáticas deben quedar fuera del feedback de acciones. |
| Realtime | El canal de eventos de recursos es distinto del inbox de notificaciones. Algunas notificaciones push del inbox ya usan el proveedor global. Un resultado inmediato y un push pueden coincidir. |
| Operations | El detalle, itinerarios, carga y costos ya usan toasts en algunos puntos. Aperturas, inventario, validaciones, paneles de ruta y tramos contienen respuestas en línea que requieren revisión por acción. |
| Pricing | El proveedor ya se usa en vistas, componentes y composables de cotizaciones, Wizard, tarifarios e importación. Hay rutas que muestran mensajes de excepción o estados de procesamiento mediante otros elementos. |
| CRM y SRM | Los workspaces concentran acciones, validación y feedback. Los formularios y detalles hijos contienen acciones que deben comprobarse de manera independiente. |
| Dashboard, Auth, Usuarios, Roles, Permisos, Sesiones, Catálogos, Settings, Storage, Notifications, Reports, AuditLogs y Monitoring | El proveedor ya tiene consumidores en estas áreas. La presencia de un consumidor no confirma cobertura de cada acción. |
| Analytics, Integrations, Dynamics | Hay operaciones y respuestas en línea sin consumo directo del proveedor detectado en estos módulos. Dynamics queda fuera del alcance de cambios. |
| Agent, AI, Scraping, Marketing, Origin público y laboratorio visual | El router y el código fuente revelan estas superficies adicionales. El CMS tiene integración documental y endpoints de contenido; el inventario de rutas no muestra una sección separada llamada DholeContent. |

La cobertura y las pruebas se registran por flujo. Los estados en línea de carga de datos, los avisos persistentes, el inbox y las confirmaciones obligatorias siguen cumpliendo sus funciones.
