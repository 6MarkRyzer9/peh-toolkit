# Uso de IA en el proyecto

El equipo usó un asistente de IA (Claude) para programar, revisar y documentar. Las reglas de trabajo con él están en `CLAUDE.md`: una tarea a la vez, con pruebas, revisión en el navegador y visto bueno del equipo antes de seguir. Todo lo integrado lo responde el equipo.

## Rama de la entrega final (12 de diciembre)

| Qué generó la IA | Cómo se verificó | Qué hubo que corregir |
|---|---|---|
| Patrón State (`js/estados-sesion.js`) y su uso en `almacen.js` | Las 107 pruebas anteriores siguieron en verde sin cambiarlas; 21 pruebas nuevas, 15 de ellas para la tabla completa de 3 estados × 5 operaciones | Una pausada podía cerrarse sin retomarla; ahora se rechaza, y la pantalla nunca lo hacía |
| Veredicto calculado por el almacén (`cerrarSesion`) | Prueba nueva: un veredicto que no coincide con las marcas se rechaza | La primera versión comparaba solo los criterios fallidos. Las pruebas de mutación lo detectaron: `peh = 1` con C3 fallido pasaba. Se agregó la prueba y se corrigió |
| Adaptador IndexedDB, conexión única y migración desde `localStorage` | 11 pruebas con un fondo falso que simula un disco lleno; en Chromium real, la migración, la recarga y el modo sin internet (`scripts/verificar-navegador.py`, 17 comprobaciones) | Las mutaciones mostraron que ninguna prueba cubría una falla aislada seguida de una escritura correcta (operación a medias). Se agregó la prueba |
| Facade (`js/servicio-evaluacion.js`) y Strategy de exportación | Pruebas propias; el navegador confirma el cierre, el resultado y la descarga del CSV con BOM y `;` | Una prueba propia activaba la falla antes de guardar las marcas; se corrigió el orden de la prueba, no el código |
| Detección de RUT, teléfonos y correos (`js/privacidad.js`) | 11 pruebas con particiones y valores límite; 2.000 códigos generados no dan falsos positivos | Error real encontrado por las pruebas: con 10 dígitos seguidos, la expresión tomaba 9 de ellos como teléfono. Se agregaron límites de dígito. También se corrigió un dato mal calculado en una prueba (el verificador de 1.000.001 es 7) |
| Refactor de `validarBanco` y `validarJustificaciones` (complejidad 20 y 12, umbral 10) | ESLint sin errores; todas las pruebas del banco en verde, con los mismos mensajes y en el mismo orden | `validarJustificaciones` necesitó un segundo paso: ESLint cuenta cada `?.` y `??` como una decisión |
| Dockerfile (Nginx Alpine), `deploy/nginx.conf`, compose, pipeline y guía UAH | `docker compose config` sin errores, YAML válido, prueba de humo y verificación en Chromium contra un servidor con las mismas cabeceras de seguridad (CSP) | **La imagen no se construyó en el entorno de la IA** (sin acceso a Docker Hub), y el pipeline no ha corrido en GitHub. Hay que construirla una vez y revisar la primera corrida del PR |
| Respuesta del evaluado (RF-14): estrategias, almacén, exportación y pantalla | 28 pruebas nuevas con dobles de OCR y de reconocimiento de voz (sin cámara ni micrófono); 4 mutantes nuevos, 16 de 16 detectados; 11 comprobaciones nuevas en Chromium, también detrás de las cabeceras de Nginx (28 de 28) | **Error real encontrado en Chromium, no en Node:** al elegir una foto, la vista previa limpiaba primero el campo de archivo y perdía la imagen. Se corrigió leyendo el archivo antes de limpiar. Cinco pruebas existentes de exportación se actualizaron porque fijaban el CSV en 13 columnas. **Tesseract.js no se pudo descargar** en el entorno de la IA: el OCR queda «no instalado» (la app avisa y deja escribir a mano) hasta que el equipo siga `vendor/tesseract/LEEME.md`, cuyos pasos tampoco se pudieron ejecutar |

## Versión 1.0 (noviembre y diciembre)

| Qué generó la IA | Cómo se verificó | Qué hubo que corregir |
|---|---|---|
| Motor, almacén, pantallas, exportación, PWA y las tareas 1 a 9 del cliente, en pasos pequeños con su prueba | Suite completa en verde en cada paso; revisión en el navegador a 360 px, sin errores en la consola, también en la versión publicada | — |
| Un rediseño visual «Liquid Glass» (18-11) | Revisión del equipo contra el prototipo aprobado | Cambiaba el aspecto neumórfico aprobado. Se revirtió (`git revert`), y desde entonces es regla no tocar el diseño en reposo |
| Importador de bancos de preguntas | Pruebas del banco al agregar el campo `marco` (tarea 9) | Descartaba sin avisar los campos que no conocía, entre ellos `marco`. Se corrigió y se agregó la prueba |
| Nombre del archivo exportado | Revisión de un archivo exportado de noche | Usaba la fecha en UTC: de noche en Chile salía con el día siguiente. Se corrigió (tarea 3) |
| Service worker | Recarga después de un cambio | El navegador seguía usando módulos viejos. Se corrigió con `cache: 'no-cache'` |

## Integración de la entrega final (12 de diciembre)

| Qué generó la IA | Cómo se verificó | Qué hubo que corregir |
|---|---|---|
| Unión de la rama del equipo con la de calidad: prueba de integración sobre el adaptador de IndexedDB, prueba de modo sin internet, versión, `CHANGELOG.md`, plan de pruebas, arquitectura 4+1 y diagrama de clases con multiplicidad | 176 pruebas en verde, cobertura de 96,4 %, mutación de 12 de 12; la prueba de modo sin internet falla si se quita un módulo de la caché (comprobado); navegador sin internet | La primera versión de la prueba de integración «recargaba» antes de que terminara el guardado asíncrono y parecía perder datos: era la prueba, no la app. Las pruebas nuevas leían archivos que el `Dockerfile` no copiaba a su etapa de pruebas, así que la imagen no se habría construido: se corrigió el `Dockerfile`. `prepararExportacion('toString')` daba un error confuso: se corrigió con `Object.hasOwn` |

## Integración de RF-14 y del diseño combinado (13 de diciembre)

| Qué generó la IA | Cómo se verificó | Qué hubo que corregir |
|---|---|---|
| Fusión a tres vías de la carpeta PETH3 con la rama de integración; diagrama de clases combinado; casos CP-25 a CP-29; combinación del rediseño con el neumórfico | 204 pruebas, 16 de 16 mutantes, lint; contraste calculado para cada color nuevo; navegador a 390 px, con servidor y sin él | La lista de cobertura de `package.json` no incluía `js/respuesta/procesadores.js`, que el CI sí medía. La primera versión del CSS dejaba el texto del marco al lado de su etiqueta, y se corrigió al verlo en pantalla |

## Lección

La IA escribió código que compilaba y pruebas que pasaban, y aun así tenía dos errores de lógica (el veredicto y la operación a medias). Los encontró una técnica de verificación independiente: las pruebas de mutación. Revisar lo que genera la IA con otra herramienta, y no solo leerlo, fue lo que funcionó.
