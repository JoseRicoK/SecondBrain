# Mis historias

Implementación real de historias personales con seguimiento voluntario. Código de la función en la rama `codex/historias-en-seguimiento`; no requiere una suscripción de pago, un proveedor de IA adicional ni nuevas variables de entorno.

## Recorrido

«Mis historias» se abre desde la barra lateral o el icono de la cabecera móvil. `/?stories=true` abre directamente esa sección después de iniciar sesión. La creación es manual o desde la sugerencia opcional de una entrada guardada. No se utilizan borradores sin guardar como fuente.

Cada historia tiene título, pregunta editable, fecha opcional, estado y aprendizaje opcional. Se pueden mantener hasta tres activas, cerrar, reabrir o eliminar. La pregunta es la elegida por la persona o una plantilla con su título; no se presenta como una conclusión generada por IA. La lista destaca una historia pendiente a la vez. La sugerencia del diario puede descartarse para el día actual; la preferencia se guarda en el servidor.

Una respuesta escrita o dictada se añade al diario del día actual de Madrid y a la historia en una transacción. El texto previo y las menciones existentes del diario se conservan. Se reusa el análisis automático ya existente del diario. La publicación en su cola ocurre después del guardado y no determina si este fue exitoso. Dictar utiliza la transcripción autenticada y el límite compartido de diez minutos; el audio fallido puede descargarse, descartarse o reintentarse expresamente.

El origen se consulta por UUID y propietario, con la fecha del diario. Las historias manuales no simulan una entrada original. Los momentos almacenan el texto confirmado al responder y permiten abrir el diario de ese día; editar después esa entrada no reescribe retrospectivamente el texto del momento. No se infieren desenlaces ni aprendizajes a partir del silencio.

## Persistencia y seguridad

Migración: `secondbrain/supabase/migrations/20261018100333_diary_story_followups.sql`.

- `diary_stories`: propietario Auth, petición de creación única por propietario, título/pregunta, origen opcional, fechas, estado, aprendizaje y versión exacta de PostgreSQL.
- `diary_story_moments`: historia y propietario con FK compuesta, entrada vinculada, fecha, contenido y petición de respuesta única por propietario.
- `diary_story_preferences`: descarte diario de la sugerencia.

Las tres tablas tienen RLS y políticas SELECT por propietario como defensa adicional, pero no conceden permisos directos al navegador. Todas las lecturas y escrituras pasan por rutas autenticadas. Los RPC son `SECURITY INVOKER`, tienen `search_path` vacío y solo pueden ejecutarse con el rol del servidor. Los propietarios de todos los vínculos se comprueban también mediante claves foráneas compuestas.

La creación y la reapertura serializan el máximo de tres activas. La respuesta y el append al diario se confirman juntos; el UUID estable evita duplicar una respuesta ante un reintento o una renovación de sesión. Las actualizaciones de historias usan la versión esperada. Los guardados del diario comparan el texto original del borrador y condicionan la escritura a la versión exacta leída en el servidor, incluidos sus microsegundos, para que un borrador antiguo no sobrescriba una respuesta guardada desde otra ventana. Un conflicto mantiene el borrador visible. Un análisis que solo modifica metadatos no invalida por sí solo el borrador.

Eliminar una historia elimina sus momentos y aprendizaje, pero conserva los textos añadidos al diario; el diálogo lo explica. Si se elimina la entrada vinculada, se quita el enlace y se mantienen los momentos independientes de la historia. Eliminar la cuenta Auth elimina historias, momentos y preferencias.

Las historias cerradas y los momentos tienen paginación explícita por fecha de creación y UUID, con cursores validados; no se trunca silenciosamente el historial. Las respuestas tardías de otra selección/cuenta se descartan y los borradores se mantienen en memoria al navegar entre diario e historias. Nunca se guardan textos privados en localStorage.

## API

| Ruta                                              | Operación                                         |
| ------------------------------------------------- | ------------------------------------------------- |
| `GET /api/stories?status=active\|closed&cursor=…` | Lista propia, contadores y descarte               |
| `POST /api/stories`                               | Creación idempotente con origen opcional          |
| `GET /api/stories/:id?cursor=…`                   | Historia, origen propio y momentos paginados      |
| `PATCH /api/stories/:id`                          | Edición con versión esperada, cierre o reapertura |
| `DELETE /api/stories/:id`                         | Eliminación propia con versión esperada           |
| `POST /api/stories/:id/moments`                   | Respuesta y append al diario atómicos             |
| `POST /api/stories/preferences`                   | Descartar la sugerencia del día                   |

Los propietarios se derivan del token verificado; un UUID enviado por el navegador no concede acceso. Las respuestas son privadas y sin caché. Los textos y errores internos no aparecen en los registros de estas rutas.

## Validación y despliegue

Las pruebas unitarias cubren contratos, errores, fechas, cursores, API, interfaz, borradores, reintentos, cierre/reapertura, dictado y cambios de cuenta. `tests/database/stories.sql` ejecuta las migraciones reales y comprueba FKs, RLS, permisos, idempotencia, append, conflictos, límite de activas y borrado de cuentas. El recorrido con cuenta real comprueba el guardado y la recarga, el enlace al diario, permisos frente a una segunda cuenta y móvil de 390/320 píxeles.

La migración es aditiva y puede preceder al despliegue sin activar pantallas en una versión anterior de la web. Para probar la función sin cambiar producción, desplegar la rama al entorno Preview del proyecto privado `secondbrain-app`, manteniendo la raíz de compilación `secondbrain` y su configuración de análisis en cola. No promover ese despliegue a producción mientras se esté revisando la rama. Aplicar la migración antes de servir una versión que use las nuevas rutas. Ejecutar las dos compilaciones y las suites unitarias, de base de datos y navegador según la guía compartida.
