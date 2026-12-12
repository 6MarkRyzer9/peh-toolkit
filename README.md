# PEH Toolkit

Aplicación web (MVP) que asiste a quien evalúa una defensa oral o una entrevista técnica aplicando el **Protocolo de Explicabilidad Humana (PEH)**: sugiere preguntas de fricción cognitiva (metodología Lipman), registra los criterios C1 a C4 con 1 o 0 y calcula el veredicto con la regla conjuntiva `PEH = C1 ∧ C2 ∧ C3 ∧ C4`, indicando qué criterio falló.

La decisión siempre es humana: el software **no usa inteligencia artificial** para juzgar; solo registra y calcula (principio *Human-in-the-Loop*).

## Atribución

El **marco teórico del PEH, los criterios C1–C4 y el protocolo original son autoría de Fabrizzio Fatoruzzo** (Investigador en Filosofía de la Tecnología, Universidad Alberto Hurtado), cliente de este proyecto.

## Criterios del protocolo

| Criterio | Nombre |
|---|---|
| C1 | Apropiación del Lenguaje |
| C2 | Reconstrucción Lógica |
| C3 | Adecuación Disciplinar |
| C4 | Responsabilidad Agéntica |

El veredicto vale 1 solo si los cuatro criterios valen 1. Un criterio «sin evaluar» no equivale a 0: el veredicto no se calcula hasta que los cuatro tengan valor.

Las preguntas no ponderan en el veredicto, pero condicionan la validez del juicio: una pregunta sin marco acotado no permite resolver C3 (aclaración de RN7). Por ejemplo, «¿qué es la justicia?» no deja visible con qué criterio se responde, mientras que «¿qué es la justicia, para Hegel?» sí.

## Características

- Funciona en el navegador, sin internet y sin servidores: los datos viven solo en el dispositivo del evaluador. Se puede instalar como app (PWA).
- El evaluado se identifica únicamente con un código alfanumérico (sin nombre, RUT ni contacto). La app lo genera al elegir el contexto, sin repetir los guardados en el dispositivo, y lo muestra con «Copiar» para anotarlo en la pauta.
- Preguntas sugeridas por contexto y tipo Lipman, que se pueden editar o agregar durante la sesión sin tocar el banco. Cada pregunta muestra destacado su marco (el autor, la disciplina, el currículo, la postura o el código al que se acota), para decirlo en voz alta. Si una pregunta no tiene marco, la app avisa sin bloquear al editarla, agregarla o importarla.
- Micro-guía de cada criterio, pausar y retomar sesiones (la pantalla de inicio lista las que siguen sin cerrar y qué criterios les faltan), y cierre con confirmación.
- Al marcar 0, la causa se puede elegir con un toque de un catálogo del cliente («Afirmó algo factualmente falso», por ejemplo). Es opcional y no bloquea el cierre; el resultado la muestra y la exportación lleva su código.
- Si un criterio no se pudo evaluar (no se alcanzó a preguntar, la pregunta no lo permitía o quien evalúa no tiene la competencia para juzgar C3), «No evaluable» lo deja sin evaluar con su causa, en vez de registrar un 0 que no se demostró. La sesión queda pendiente hasta reinterrogar o derivar ese criterio, y la pantalla de inicio muestra la causa al retomarla.
- Sesiones cerradas inmutables, historial con filtros y exportación a CSV (compatible con Excel) y JSON.
- Importación de un banco de preguntas propio desde un archivo JSON.
- Si el navegador no deja guardar, la app avisa y ofrece un respaldo: nunca pierde la sesión.
- Móvil primero (desde 360 px), botones grandes y atajos de teclado.
- Respuesta táctil inspirada en Liquid Glass de Apple: las tarjetas y botones se comprimen y rebotan con resortes físicos, y un brillo sigue el dedo. El diseño no cambia en reposo, y con «reducir movimiento» activado no hay animaciones.

## Clasificación de los datos

En esta versión, los registros son anónimos por diseño: el sistema no contiene tabla de mapeo, cuentas ni servidores, y no almacena la clave que permitiría reidentificar a la persona evaluada. Esa clave (la relación entre código y persona) vive fuera del sistema, en la pauta del evaluador.

Las medidas de protección son la minimización de campos, el almacenamiento exclusivamente local y la custodia externa de la clave. No difunda juntos la exportación y la pauta: su combinación permite reidentificar.

Si el proyecto incorpora cuentas, servidores o sincronización (ERS §2.6), los registros pasarán a ser seudonimizados, porque la clave residirá en la institución o en la nube. En ese caso corresponderá cifrado en reposo, gestión de claves, control de acceso y consentimiento.

El marco normativo de referencia es el citado en la ERS (referencia [8]). La clasificación formal en cada institución debe revisarla quien tenga ese rol.

## Diccionario de datos de la exportación

Cada sesión cerrada se exporta como una fila del CSV o un objeto del JSON, con estos campos (tabla 1 de la ERS):

| Campo | Qué contiene | Formato |
|---|---|---|
| `id_sesion` | Identificador único de la sesión, generado por la app. | UUID, por ejemplo `3f2b8c1e-5d4a-4c1b-9f0e-7a6d2c8b1e4f` |
| `codigo_evaluado` | Código del evaluado. Lo genera la app (4 caracteres, sin I, L, O, U, 0 ni 1) o lo escribe el evaluador. Nunca nombre, RUT ni contacto. | 3 a 12 letras y números, en mayúsculas, por ejemplo `T8SG` |
| `contexto` | Contexto de la evaluación. | `aula`, `catedra` o `rrhh` |
| `fecha_inicio` | Cuándo se creó la sesión. | ISO 8601 con la hora local y su desfase, por ejemplo `2026-12-01T10:02:00-03:00` |
| `fecha_cierre` | Cuándo se cerró la sesión. | Igual que `fecha_inicio` |
| `c1`, `c2`, `c3`, `c4` | Marca de cada criterio: 1 cumple, 0 no cumple. En una sesión cerrada nunca están vacías. | `1` o `0` |
| `peh` | Veredicto: 1 solo si los cuatro criterios valen 1. | `1` o `0` |
| `criterios_fallidos` | Criterios marcados con 0. Vacío si el veredicto es 1. | En el CSV, `C3,C4`; en el JSON, la lista `["C3", "C4"]` |
| `justificaciones` | Causas elegidas para los criterios marcados con 0, en orden de criterio. Son opcionales: un 0 puede no tener causa. Solo viajan los códigos del catálogo, nunca texto libre. | En el CSV, `C1-I02,C3-I01`; en el JSON, la lista `["C1-I02", "C3-I01"]` |
| `version_catalogo` | Versión del catálogo de justificaciones de donde vienen esos códigos, para saber qué texto tenían. Vacío si no hay justificaciones. | Número entero, por ejemplo `1` |

- **El intervalo entre `fecha_inicio` y `fecha_cierre` incluye el tiempo en pausa: no mide la duración de la evaluación.**
- `justificaciones` y `version_catalogo` se agregaron después (punto 2.1 del cliente). En las sesiones sin causas, y en las guardadas con versiones anteriores de la app, van vacías.
- Las causas de «no evaluable» nunca llegan a la exportación: para cerrar la sesión hay que marcar 1 o 0 en ese criterio, y esa marca reemplaza la causa.
- Las sesiones guardadas con versiones anteriores de la app tienen sus fechas en UTC, con «Z» (por ejemplo, `2026-11-24T23:00:00.000Z`). Es el mismo instante, escrito de otra forma.
- Los códigos que genera la app no se repiten dentro de un dispositivo, pero uno escrito a mano puede repetirse (por ejemplo, al volver a evaluar a la misma persona). Para identificar una sesión sin ambigüedad, también al juntar exportaciones de varios dispositivos, se usa `id_sesion`.
- El CSV va en UTF-8 con BOM y separador `;`, para abrirlo directo en Excel con configuración chilena.
- El orden de las columnas es fijo: las columnas nuevas se agregan al final.

## Tecnología

HTML, CSS y JavaScript con módulos ES, sin frameworks ni paso de build. Datos en `localStorage`. PWA para uso sin conexión.

## Probar la app

- Versión publicada (GitHub Pages): <https://6markryzer9.github.io/peh-toolkit/>
- En tu computador, desde la carpeta del proyecto, levanta un servidor estático y abre <http://localhost:8000>:

```bash
python -m http.server 8000
```

Si después de un cambio el navegador muestra una versión vieja, recarga con Ctrl+Shift+R.

### Instalarla en el celular

Abre la versión publicada una vez con internet; desde ahí funciona sin conexión.

- **Android (Chrome):** menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».
- **iPhone (Safari):** botón Compartir → «Agregar a inicio». El ícono es `iconos/apple-touch-icon.png`, porque Safari no usa el SVG del manifiesto.

Las sesiones viven solo en ese navegador: si se borran sus datos (o se desinstala la app), se borran también. Antes de hacerlo, cierra las sesiones pendientes y exporta el historial (solo lleva las cerradas).

## Qué no hace

Queda fuera de alcance, por decisión del proyecto: detectar IA o plagio, cuentas y login, integración con plataformas de aprendizaje (LMS), audio, video, biometría y el Índice de Dependencia. Tampoco sincroniza entre dispositivos: para juntar resultados se usan las exportaciones.

## Arquitectura

[docs/arquitectura.md](docs/arquitectura.md) explica el diseño con las vistas 4+1, todas con diagramas:

- escenarios con la trazabilidad de cada historia de usuario;
- vistas lógica, de desarrollo, de procesos y física.

También explica los patrones de diseño del código y su principio SOLID:

- Repositorio con inyección de dependencias en `almacen.js`;
- Estrategia en `exportar.js`;
- Mediador en `app.js`;
- Proxy en `service-worker.js`.

Y además dónde el código todavía no cumple algún principio, las decisiones de diseño con sus alternativas descartadas y qué cambió respecto de la ERS.

## Pruebas

```bash
npm test
```

(Es lo mismo que `node --test`.) Requiere Node 18 o superior y no usa dependencias. Hay tres tipos de pruebas:

- **Unitarias**, por módulo:
  - el motor, con las 16 combinaciones de 1 y 0 y los casos «sin evaluar»;
  - el almacenamiento, con valores límite del código (2, 3, 12 y 13 caracteres) y el almacenamiento lleno;
  - la exportación;
  - la validación del banco y del catálogo de justificaciones;
  - las fechas con su desfase;
  - el generador de códigos;
  - el resorte de las animaciones.
- **De integración** (`tests/integracion.test.js`): recorren la historia de usuario completa con los módulos reales juntos. Son crear, marcar, causa del 0, cerrar con el motor, historial y exportar, más dos flujos de error («no evaluable» impide cerrar y una sesión cerrada no cambia).
- **De contrato:** cada botón de exportar de `index.html` tiene su formato, y la versión coincide en `package.json`, «Acerca de» y el registro de cambios.

## Calidad: métrica y umbral

```bash
npm run cobertura
```

Mide la cobertura de líneas, ramas y funciones de los módulos de lógica (`js/*.js`) con un **umbral del 90 %**. Si no se alcanza, el comando termina con error. Hoy da 95,7 % de líneas, 97,1 % de ramas y 96,5 % de funciones. Necesita Node 22.8 o superior.

La cobertura tiene límites:

- No mide las pantallas (`js/pantallas/`), porque Node no tiene DOM. Esas se revisan a mano en el navegador a 360 px.
- Una línea cubierta no es una línea verificada. Por eso también se comprueba que las pruebas detectan errores introducidos a propósito; [docs/arquitectura.md](docs/arquitectura.md) (sección 10) trae dos ejemplos para hacerlo en vivo.

## Integración continua

[.github/workflows/pruebas.yml](.github/workflows/pruebas.yml) corre `npm test` y `npm run cobertura` en GitHub Actions en cada pull request y en cada cambio que llega a `main`. Si algo falla, el PR lo muestra antes de fusionar.

Despliegue: no hay paso de build. Al fusionar en `main`, GitHub Pages publica el sitio.

## Versiones

Las versiones siguen SemVer (MAYOR.MENOR.PARCHE).

- La versión vive en `package.json` y se ve en «Acerca de».
- Los cambios de cada versión están en [CHANGELOG.md](CHANGELOG.md).
- Cada versión publicada lleva su etiqueta en Git (`v1.0.0`, `v1.0.1`).

La app no tiene secretos: no usa claves, cuentas ni servidores, así que no hay nada que configurar para levantarla.

## Uso de IA en el desarrollo

La app no usa IA: el juicio de C1 a C4 es siempre humano (RN2, RNF-04). En cambio, el equipo sí usó IA para programar. Esta sección dice qué generó, cómo se verificó y qué hubo que corregir.

- **Herramienta:** Claude Code, un asistente de programación, guiado por [CLAUDE.md](CLAUDE.md). Ese archivo tiene las reglas del proyecto, las que no se rompen y el orden de trabajo.
- **Qué generó:** la mayor parte del código JavaScript y CSS, las pruebas y borradores de documentación (README, `PROGRESO.md`, la arquitectura y el borrador de respuesta al cliente). Lo hizo a partir de la ERS y de la retroalimentación del cliente, en pasos pequeños: una función con su prueba, una explicación y el visto bueno del equipo antes de seguir.
- **Cómo se verificó:**
  - cada cambio con su prueba y la suite completa en verde;
  - errores introducidos a propósito para comprobar que las pruebas los detectan (en la tarea 9, 13 de 13);
  - revisión en el navegador a 360 px, sin desplazamiento horizontal ni errores en la consola, también en la versión publicada;
  - las reglas que no se rompen, revisadas en cada paso;
  - desde la 1.0.1, el CI en cada pull request.
- **Qué hubo que corregir:**
  - Un rediseño visual (Liquid Glass) cambió el aspecto neumórfico aprobado. Se revirtió (commit `b4ccd12`), y desde entonces es regla no tocar el diseño en reposo.
  - El importador de bancos descartaba sin avisar los campos que no conocía, como `marco`. Se detectó en la tarea 9 y se corrigió.
  - El nombre del archivo exportado usaba la fecha en UTC: de noche en Chile salía con el día siguiente. Se corrigió en la tarea 3.
  - El navegador seguía usando módulos viejos después de un cambio. Se corrigió en el service worker (`cache: 'no-cache'`).

El equipo revisa y completa esta sección con su propia experiencia antes de la presentación.

## Banco de preguntas

El banco incluido está en `data/banco.json`. Para probar otro banco sin tocar el código, en la app entra a **Banco de preguntas → Importar banco (JSON)**. El archivo debe tener este formato:

```json
{
  "preguntas": [
    {
      "id": "catedra-contrafactual-1",
      "contexto": "catedra",
      "tipo": "contrafactual",
      "texto": "¿Qué cambiaría en tu solución si el supuesto principal fuera falso?",
      "marco": "según el modelo o la teoría que usaste",
      "activa": true
    }
  ]
}
```

- `contexto`: `aula`, `catedra` o `rrhh`.
- `tipo`: `proceso`, `contrafactual`, `justificacion` o `clarificacion`.
- `marco` (punto 2.3 del cliente): el autor, la disciplina, el currículo, la postura o el código al que se acota la pregunta, escrito como se dice en voz alta, por ejemplo «para Hegel». La sesión lo muestra destacado bajo la pregunta. Si la pregunta es genérica, el marco dice qué nombrar («según el autor o la teoría que citas»), y con «Editar» se cambia por el concreto. Es opcional y tiene hasta 200 caracteres, pero sin él no se puede resolver C3: un banco sin marco se importa igual y la app avisa qué preguntas activas no lo tienen.
- `id` único; `activa` en `false` oculta la pregunta sin borrarla.

La app revisa el archivo antes de aceptarlo y explica qué corregir. El banco importado queda solo en ese dispositivo. **Descargar banco en uso** entrega una plantilla con el formato correcto.

## Catálogo de justificaciones

Las causas que la app ofrece al marcar 0 vienen de la retroalimentación del cliente (punto 2.1) y están en `data/justificaciones.json`. Se ajustan editando ese archivo, sin tocar el código:

- Cada criterio tiene dos listas: `incumplimiento` (incumplimiento demostrado, la que aparece al marcar 0) y `noEvaluable` (evidencia insuficiente, la que aparece con «No evaluable», al final de la micro-guía).
- Cada opción tiene `codigo`, `texto` y, si hace falta, `detalle`: una aclaración en letra más chica bajo el texto.
- El código lleva el criterio, `I` o `N` según la lista, y dos dígitos: `C3-I01`. Nunca cambia de significado ni se reutiliza, porque queda guardado en sesiones cerradas.
- Al cambiar textos u opciones, se sube `version`: cada sesión exporta la versión de donde vienen sus códigos.
- La app revisa el archivo al cargarlo. Si tiene errores, funciona igual, pero sin la lista de causas, y la consola del navegador explica qué corregir. `node --test` también lo revisa.

## Equipo

Vicente Álvarez, Katalina Cossio, Marving Ponce y Renzo Rodríguez.
Proyecto del ramo Ingeniería de Software, Universidad Alberto Hurtado, 2026.

## Cómo colaborar (equipo)

1. Clonar el repositorio: `git clone https://github.com/6MarkRyzer9/peh-toolkit.git`
2. Crear una rama por tarea: `git checkout -b nombre-de-la-tarea`
3. Hacer commits pequeños y abrir un *pull request* hacia `main` para que otra persona lo revise.
4. Antes de subir, correr las pruebas: `node --test`
5. El estado del proyecto (lo hecho, lo pendiente y el siguiente paso) está en [PROGRESO.md](PROGRESO.md).

Los requisitos viven en `docs/Hito2_SRS_PEH_Toolkit_v2.1.pdf` y las reglas de trabajo en [CLAUDE.md](CLAUDE.md).

## Licencia

[MIT](LICENSE) © 2026 Equipo PEH Toolkit, con atribución a Fabrizzio Fatoruzzo como autor del marco teórico y del protocolo original.
