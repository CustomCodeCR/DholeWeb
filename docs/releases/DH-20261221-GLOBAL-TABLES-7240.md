# DH 7.24.0 — Inventario y candidato de tablas

Referencia: DholeWeb 7.23.3. La presentación principal vive en DhDataTable; DhPagination controla el pie de las tablas. Los módulos conservan permisos, datos, filtros y eventos.

| Módulo | Instancias DhDataTable | Modo estructural especializado |
|---|---:|---:|
| agent | 12 | 2 |
| ai | 7 | 2 |
| analytics | 2 | 0 |
| auditlogs | 1 | 1 |
| catalogs | 1 | 0 |
| crm | 7 | 2 |
| dashboard | 7 | 6 |
| dynamics | 2 | 2 |
| integrations | 3 | 1 |
| marketing | 1 | 0 |
| monitoring | 3 | 0 |
| operations | 27 | 0 |
| pricing | 52 | 33 |
| reports | 1 | 1 |
| roles | 1 | 0 |
| scopes | 1 | 0 |
| scraping | 7 | 0 |
| sessions | 1 | 0 |
| settings | 2 | 1 |
| srm | 1 | 0 |
| storage | 1 | 0 |
| users | 1 | 0 |

## Alcance y criterios pendientes

- El modo native centraliza la etiqueta table y el estilo base, y mantiene slots de filas, inputs, colspan, footers y contenedores existentes. Es una transición segura de las tablas de alta complejidad; no equivale a agrupar funcionalmente cada una de ellas.
- Agrupaciones explícitas: Operations trámites, aperturas, itinerarios, documentación; CRM cuentas, prospectos y contactos; SRM proveedores; Pricing costos y competencia; usuarios, roles, catálogos y Storage. No se modifican servicios backend ni contratos API.
- Excepciones: HTML generado para impresión/exportación de reportes y copia histórica bajo pricing/existing (no forma parte de las vistas activas).
- Pendiente antes de integración: revisión visual autenticada por pantalla, temas claro/oscuro/Glass, filtros y selección, paginación y ordenamiento server-side, dos sesiones realtime y validación de controles especializados. Migrar las listas con presentación nativa que todavía requieren agrupación o filtros DH adicionales.
- No autorizar producción con pruebas o migración pendientes.
