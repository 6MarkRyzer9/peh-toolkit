# Cambio de alcance: respuesta del evaluado (RF-14)

Registro para el control de cambios de la ERS (versión 2.2). Fecha: 13-12-2026.

| Campo | Valor |
|---|---|
| Solicitado por | Equipo del proyecto (Grupo 7) |
| Autorizado por | El equipo, para la entrega 1.1.0 |
| Aprobación del cliente | **Pendiente.** Debe firmarse en la ERS 2.2 antes de usar la función con evaluados reales |
| Versión | 1.1.0 |

## Qué cambia

| Elemento de la ERS | Antes (2.1) | Ahora (2.2 propuesta) |
|---|---|---|
| **RF-14** (nuevo) | — | Registrar la respuesta del evaluado en la sesión, escrita, desde una foto (OCR) o dictada, en un único texto editable que se guarda, queda inmutable al cerrar y se exporta |
| **CU-13** (nuevo) | — | Registrar respuesta del evaluado. Actor: evaluador. Extiende CU-04 (marcar criterio) |
| **RN5** | El evaluado se identifica solo con un código | Se mantiene. Además, la respuesta no se guarda si contiene un RUT, un correo o un teléfono |
| **RNF-04** | Ninguna llamada de red durante una sesión | Se mantiene, con una excepción: el dictado usa la Web Speech API del navegador, que en Chrome y Edge transcribe en los servidores del fabricante. La interfaz lo advierte; las pestañas Escrita y Foto no usan la red |
| **RNF-11** | Solo el código identifica al evaluado | La respuesta es texto libre de la persona y puede permitir reconocerla: la exportación que la lleve se trata como dato personal |
| **Won't** | Audio y video fuera de alcance | Guardar audio o video sigue fuera de alcance. La voz se transcribe a texto y el audio no se graba ni se guarda |
| **Exportación** | 13 columnas | 14: `respuesta_registrada` al final, con protección contra fórmulas de Excel |

El motor PEH no cambia: la respuesta nunca entra en el cálculo del veredicto (RN1, RN2).

## Diseño

- **Strategy:** contrato `IProcesadorRespuesta` (`modo`, `disponible()`, `procesar()`) con `TextoStrategy`, `ImagenOcrStrategy` y `VozTranscripcionStrategy`, en `js/respuesta/procesadores.js`. Una modalidad nueva es una clase más (OCP).
- **Adaptadores del navegador:** solo `js/respuesta/navegador.js` toca Tesseract.js y la Web Speech API. Las estrategias reciben esas dependencias por el constructor, así que se prueban en Node con dobles (DIP).
- **Pantalla:** `js/pantallas/respuesta.js`, separada de `sesion.js` para no agrandarla (SRP).
- **Almacén:** `guardarRespuesta()` exige la sesión abierta (State, RN4) y aplica el detector de datos personales.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Un dato personal queda en la respuesta | Detector de RUT, correo y teléfono antes de guardar; la sesión no se pausa ni se cierra con la respuesta sin guardar. Un nombre propio no se detecta: el aviso fijo bajo el campo lo recuerda |
| Reconocer a la persona por su respuesta, sobre todo en «aula escolar» con menores de edad | Advertencia en el README y en «Acerca de»: la exportación con respuestas es dato personal y no se difunde con la pauta |
| La voz sale del dispositivo (Chrome, Edge) | Aviso en la pestaña «Oral / Voz». Las otras dos pestañas no usan la red |
| OCR desde un CDN (sin conexión, CSP) | Tesseract.js se carga bajo demanda: desde `vendor/tesseract/` si está instalado y, si no, desde jsDelivr (GitHub Pages). La CSP admite solo esos dos dominios. Sin conexión avisa, deja escribir a mano y permite reintentar. La foto se procesa en el navegador y nunca se sube |
| Inyección de fórmulas en Excel | El CSV antepone un apóstrofo a los textos que empiezan con `=`, `+`, `-`, `@`, tabulación o retorno de carro |

## Verificación

- 186 pruebas con `node --test` (28 nuevas, con dobles de OCR y de reconocimiento de voz). Cinco pruebas existentes de exportación se actualizaron porque fijaban el CSV en 13 columnas.
- 16 de 16 mutantes detectados (4 nuevos: fórmulas, RUT en la respuesta, respuesta de una sesión cerrada y error de dictado tomado como éxito).
- 28 de 28 comprobaciones en Chromium, también detrás de las cabeceras de seguridad de Nginx.

## Pendiente

1. Aprobación del cliente y firma de la ERS 2.2.
2. Probar una foto real en GitHub Pages (OCR desde el CDN) y, si el servidor de la UAH lo permite, instalar Tesseract.js en `vendor/tesseract/` (`vendor/tesseract/LEEME.md`).
3. Probar el dictado en Chrome para Android y en Safari para iPhone, que no siempre ofrece la Web Speech API.
