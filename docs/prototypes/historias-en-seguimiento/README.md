# Mis historias · propuesta interactiva

Rama: `codex/historias-en-seguimiento`.

Abrir `index.html` directamente en el navegador. No requiere instalación, inicio de sesión ni conexión. Se conserva la navegación oscura, el logotipo y los tonos violeta de LumaDiary, con una nueva sección «Mis historias» y una vista de detalle cronológica.

## Qué se puede probar

- Abrir una historia pendiente y consultar su entrada original con su fecha real dentro del ejemplo.
- Escribir qué ocurrió después, verlo unido a la historia y volver a encontrarlo en el diario de hoy.
- Guardar un aprendizaje opcional escrito por la persona, sin generar conclusiones automáticas.
- Posponer o cambiar la fecha de seguimiento y corregir el título sin modificar la entrada original.
- Cerrar una historia, encontrarla en «Cerradas» y volver a abrirla.
- Crear una historia manualmente o desde la sugerencia del diario, con confirmación de tema y fecha.
- Descartar la sugerencia sin bloquear la escritura.
- Reiniciar los ejemplos. Todos los cambios son efímeros y desaparecen al recargar.

Los ejemplos son ficticios y no consultan cuentas, diarios reales, proveedores de IA ni servicios de producción. El guardado, las fechas y la navegación representan el comportamiento propuesto; no son una integración con la aplicación. Las secciones existentes de estadísticas/chat/configuración solo sirven como contexto visual. No se ha publicado esta funcionalidad.

## Decisiones de producto representadas

1. La sección se llama «Mis historias». «En seguimiento» y «Cerradas» organizan los temas sin tratarlos como tareas incumplidas.
2. La creación y los seguimientos son voluntarios. Las preguntas se muestran al abrir la aplicación; no se envían correos ni notificaciones externas.
3. La respuesta se vinculará al diario de la fecha en que se escribe, conservando el contexto y la fecha original. Una historia creada manualmente no simula tener una entrada original.
4. El cierre y los aprendizajes son decisiones explícitas de la persona. No se interpreta el silencio como resolución ni se atribuyen causas emocionales.
5. La primera prueba propone hasta tres historias activas y una sugerencia diaria descartable. El prototipo comprueba el máximo de tres; no ejecuta un planificador ni una detección automática de temas.
6. El control de dictado se añadirá usando la grabación ya existente cuando se implemente el guardado real; esta propuesta visual se prueba por escrito.

## Paso a implementación

- Extraer componentes de lista, detalle, sugerencia y elección de fecha dentro de la app autenticada.
- Añadir historias y momentos con propiedad por usuario, políticas RLS, referencias verificadas al diario y guardado coherente de respuesta/entrada. No vincular por nombres o por fechas de creación en lugar de las fechas del diario.
- Incluir estados de carga/error/vacío, conservación de borradores, conflictos y cambios de cuenta antes de habilitar datos reales.
- Presentar candidatos de seguimiento con referencia verificable y confirmación explícita. Retomar textos antiguos requiere recuperar las entradas pertinentes; no depender únicamente de las 50 entradas más recientes del chat.
- Verificar cuotas, reintentos sin duplicados, aislamiento entre usuarios y el recorrido completo en escritorio y móvil. Actualizar las guías canónicas de app y datos al introducir esos contratos.

## Verificación de esta propuesta

Revisada en Chrome a 1440, 390 y 320 píxeles de ancho. Se comprueban respuesta e historial, diario, aprendizaje, programación, cierre/reapertura, creación, validación de formularios, borradores, pestañas por teclado, Escape y ausencia de desbordamiento horizontal. Los resultados visuales se guardan fuera del código, en `output/historias-preview/`.
