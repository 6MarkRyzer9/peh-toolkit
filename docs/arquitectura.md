# Arquitectura y diseño del PEH Toolkit

Versión 1.0.1. Este documento describe el sistema con el modelo de vistas 4+1:

- **escenarios (+1):** qué historias de usuario cubre y cómo se trazan;
- **vista lógica:** qué módulos tiene y qué hace cada uno;
- **vista de desarrollo:** cómo está organizado el código;
- **vista de procesos:** qué pasa en tiempo de ejecución;
- **vista física:** dónde corre.

Después muestra los patrones de diseño y los principios SOLID del código, dónde el código todavía no los cumple, las decisiones de diseño con sus alternativas descartadas y qué cambió respecto del diseño de la ERS 2.1.

Los diagramas están en Mermaid: GitHub los dibuja al abrir este archivo.

**En una frase:** es una aplicación web estática (HTML, CSS y JavaScript con módulos ES), sin servidor de aplicación ni base de datos. GitHub Pages la publica, y corre entera en el navegador del evaluador. Los datos nunca salen del dispositivo, salvo en los archivos que el evaluador exporta.

---

## 1. Escenarios (+1): historias de usuario y trazabilidad

Cada historia de usuario de la ERS (§3.1.3) se traza a sus requisitos, a un objetivo específico del Acta y al código y las pruebas que la cumplen.

| Historia | Requisitos | Objetivo | Dónde está en el código | Cómo se verifica |
|---|---|---|---|---|
| HU-01 Marcar cada criterio con un toque | RF-04, RNF-13, RNF-14 | OE2 | `js/pantallas/sesion.js` (botones 1 y 0, atajos 1–4) y `guardarMarca` en `js/almacen.js` | `tests/almacen.test.js` («guardarMarca persiste…»), revisión a 360 px |
| HU-02 «Sin evaluar» no es 0 | RF-05, RN3 | OE3 | `calcularVeredicto` en `js/motor.js`; «Cerrar sesión» deshabilitado en `sesion.js` | `tests/motor.test.js` (casos con null), `tests/integracion.test.js` (flujo de error RN3) |
| HU-03 Editar o agregar una pregunta | RF-03, RN7 | OE1 | editor de `sesion.js`; banco en `js/banco.js` | `tests/banco.test.js` (banco y marco), revisión en el navegador |
| HU-04 Ver qué criterio falló | RF-08, RF-06 | OE3 | `fallidos` del motor; `js/pantallas/resultado.js` | `tests/motor.test.js`, `tests/integracion.test.js` (HU-04 y HU-05) |
| HU-05 Exportar a CSV | RF-11, RF-10, RNF-11 | OE3 | `js/exportar.js`, `js/pantallas/historial.js` | `tests/exportar.test.js`, `tests/integracion.test.js` |
| HU-06 Celular y sin internet | RNF-08, RNF-10 | OE2 | `service-worker.js`, `css/estilos.css` (móvil primero) | modo avión en el navegador; recarga sin perder marcas |

OE4 (validar con el cliente) se cumple fuera del código: retroalimentación del 24-11-2026, tareas 1 a 9 y acta de aceptación.

**Escenario de la demostración**, sobre la versión publicada:

- **Flujo principal (HU-04 y HU-05):**
  1. Cátedra.
  2. Código generado.
  3. Marcar C1 = 1, C2 = 1, C3 = 0 con su causa, C4 = 1.
  4. Cerrar.
  5. «Falló: C3», con la causa y la micro-guía.
  6. Exportar CSV.
- **Flujo de error (RN3):** dejar C3 como «No evaluable». «Cerrar sesión» queda deshabilitado y el estado dice «Veredicto pendiente. Falta: C3 (no evaluable).». Al marcar C3 se puede cerrar.
- **Otro error:** escribir un código de 2 caracteres o con un RUT. «Crear sesión» queda deshabilitado (RN5), y el almacén también lo rechazaría (`crearSesion` lanza «Código inválido»).

---

## 2. Vista lógica

La app tiene tres capas. Las pantallas dependen de la lógica, y la lógica nunca depende de las pantallas.

```mermaid
flowchart TB
  subgraph Presentacion["Presentación (usa el DOM)"]
    APP["app.js<br/>mediador: navegación"]
    P1["pantallas/crear-sesion.js"]
    P2["pantallas/sesion.js"]
    P3["pantallas/resultado.js"]
    P4["pantallas/historial.js"]
    P5["pantallas/banco-preguntas.js"]
    P6["pantallas/acerca.js"]
    TAC["tactil.js<br/>respuesta táctil"]
  end
  subgraph Dominio["Lógica (sin DOM, se prueba con Node)"]
    MOT["motor.js<br/>veredicto PEH (RN1, RN3)"]
    BAN["banco.js<br/>preguntas, micro-guías, catálogo"]
    EXP["exportar.js<br/>CSV y JSON (Estrategia)"]
    COD["codigo.js<br/>código del evaluado"]
    FEC["fechas.js<br/>hora local con desfase"]
    FIS["fisica.js<br/>resorte amortiguado"]
  end
  subgraph Persistencia["Persistencia"]
    ALM["almacen.js<br/>repositorio de sesiones (RN4)"]
    ST[("Storage<br/>getItem · setItem · removeItem")]
  end
  DATA[("data/*.json<br/>banco, micro-guías, justificaciones")]

  APP --> P1 & P2 & P3 & P4 & P5 & P6
  P1 & P2 & P3 & P4 & P5 --> ALM
  P2 --> MOT
  P2 & P3 & P5 --> BAN
  P3 & P4 --> EXP
  P1 --> COD
  P1 --> TAC --> FIS
  ALM --> MOT
  ALM --> FEC
  ALM --> ST
  BAN --> DATA
  ST -. "en el navegador" .- LS["localStorage"]
  ST -. "en las pruebas" .- MEM["almacenamiento en memoria"]
```

**Modelo de datos.** Una sesión se guarda como un objeto en `localStorage`, bajo la clave `peh.sesiones`:

```text
{ id, codigoEvaluado, contexto: aula | catedra | rrhh, estado: abierta | pausada | cerrada,
  fechaInicio, fechaCierre, marcas: { C1, C2, C3, C4 },            // 1 | 0 | null
  peh, criteriosFallidos, justificaciones: { C1, C2, C3, C4 },     // códigos del catálogo
  versionCatalogo }
```

---

## 3. Vista de desarrollo

```text
index.html                 las seis pantallas (secciones que se muestran u ocultan)
css/estilos.css            diseño neumórfico, móvil primero
js/app.js                  punto de entrada: navegación entre pantallas
js/motor.js … fisica.js    lógica sin DOM (se prueba con Node)
js/pantallas/*.js          una pantalla por archivo (usa el DOM)
data/*.json                banco de preguntas, micro-guías y catálogo de justificaciones
service-worker.js          caché para funcionar sin internet
tests/*.test.js            una prueba por módulo de lógica, más integración y versión
package.json               versión (SemVer) y scripts; sin dependencias
.github/workflows/         integración continua
```

- **Reglas de dependencia:**
  - Las pantallas importan la lógica, nunca al revés.
  - Todo acceso al almacenamiento pasa por `almacen.js`.
  - El motor no conoce ni el DOM ni el almacenamiento.
- **Sin paso de build:** los archivos que se editan son los que se publican.
- **Pruebas:** `npm test` (o `node --test`) corre todas las pruebas, y `npm run cobertura` mide la cobertura con su umbral.
- **Trabajo en equipo:** una rama por tarea, pull request hacia `main` y revisión de otra persona. El CI corre las pruebas en cada PR. `main` está protegida contra el *force push* y el borrado.

---

## 4. Vista de procesos

Todo corre en el hilo principal del navegador. Cada marca se guarda al instante (`localStorage` es síncrono), así que recargar la página no pierde nada (RNF-08). El service worker corre en su propio hilo e intercepta las descargas de archivos.

**Cerrar una sesión** (CU-07, incluye CU-08 y CU-09):

```mermaid
sequenceDiagram
  actor E as Evaluador
  participant S as pantallas/sesion.js
  participant M as motor.js
  participant A as almacen.js
  participant L as localStorage
  participant APP as app.js
  participant R as pantallas/resultado.js
  E->>S: toca «Cerrar sesión»
  S->>M: calcularVeredicto(marcas)
  M-->>S: { completo, peh, fallidos }
  S->>E: confirmación nativa («no se podrá modificar»)
  E-->>S: acepta
  S->>A: cerrarSesion(id, { peh, criteriosFallidos })
  A->>A: revisa RN3 (cuatro valores) y RN4 (no estaba cerrada)
  A->>L: setItem('peh.sesiones', …)
  A-->>S: sesión cerrada (copia)
  S->>APP: alCerrar(sesión)
  APP->>R: mostrarResultado(sesión)
```

Si el almacenamiento está lleno, `almacen.js` lanza `ErrorAlmacenamiento`: la sesión sigue abierta y la pantalla ofrece descargar un respaldo (CU-07, flujo 6a).

**Cargar un archivo de la app** (service worker, primero la red):

```mermaid
sequenceDiagram
  participant N as Navegador
  participant SW as service-worker.js
  participant Red as GitHub Pages
  participant C as Caché peh-toolkit-v6
  N->>SW: GET js/motor.js
  SW->>Red: fetch (no-cache)
  alt hay internet
    Red-->>SW: 200
    SW->>C: guarda una copia
    SW-->>N: respuesta de la red
  else sin internet
    SW->>C: match
    C-->>SW: copia guardada
    SW-->>N: respuesta de la caché
  end
```

---

## 5. Vista física (despliegue)

```mermaid
flowchart LR
  DEV["Computador del equipo<br/>editor + git"] -- "push / pull request" --> GH["GitHub<br/>repositorio 6MarkRyzer9/peh-toolkit"]
  GH -- "cada PR y cada cambio a main" --> CI["GitHub Actions<br/>npm test + npm run cobertura"]
  GH -- "main" --> PAGES["GitHub Pages<br/>sitio estático (HTTPS)"]
  PAGES -- "primera visita" --> DISP
  subgraph DISP["Dispositivo del evaluador (celular o computador)"]
    NAV["Navegador<br/>index.html + módulos JS"]
    SWK["Service worker<br/>caché de los 24 archivos"]
    LST[("localStorage<br/>sesiones")]
    NAV --- SWK
    NAV --- LST
  end
  NAV -- "Exportar" --> ARCH["Archivo CSV o JSON<br/>(Excel, respaldo)"]
```

- **Cómo se construye y despliega:** no hay build. Al fusionar un PR en `main`, GitHub Pages publica el sitio en uno o dos minutos (flujo `pages-build-deployment`) en <https://6markryzer9.github.io/peh-toolkit/>.
- **Reproducible en local:** `python -m http.server 8000` en la carpeta del proyecto y abrir <http://localhost:8000>, como dice el README. No hay secretos que configurar: la app no usa claves, cuentas ni servidores.
- **Sin internet:** después de la primera visita, el service worker sirve la app desde su caché (RNF-06, RNF-08).

---

## 6. Patrones de diseño y principios SOLID

| Patrón | Categoría | Dónde | Problema que resuelve | Principio |
|---|---|---|---|---|
| Repositorio con inyección de dependencias | Acceso a datos (Fowler); por fuera es una Fachada (GoF, estructural) | `js/almacen.js:18-24` | Reglas de las sesiones en un solo lugar; probar sin navegador | SRP, DIP |
| Estrategia | Comportamiento (GoF) | `js/exportar.js:77-104` | Formatos de exportación sin repetir lógica en las pantallas | OCP |
| Mediador | Comportamiento (GoF) | `js/app.js` | Seis pantallas que se navegan sin conocerse entre sí | SRP, DIP |
| Proxy | Estructural (GoF) | `service-worker.js:59-77` | Funcionar sin internet sin tocar el código de la app | OCP, SRP |
| Funciones puras | (principio, no patrón) | `js/motor.js:19`, `js/fechas.js`, `js/fisica.js` | Reglas de negocio deterministas y fáciles de probar | SRP |

### 6.1 Repositorio con inyección de dependencias (`js/almacen.js`)

- **Problema:** las seis pantallas leen y escriben sesiones, y las reglas RN3 (no cerrar sin los cuatro valores) y RN4 (una sesión cerrada no cambia) tienen que cumplirse siempre. Además, Node no tiene `localStorage`, así que sin un reemplazo no se podría probar nada del guardado.
- **Solución:** todo acceso pasa por las funciones de `almacen.js` (`crearSesion`, `guardarMarca`, `cerrarSesion`…), que son el repositorio. El almacén depende de una **interfaz**, no de `localStorage`: cualquier objeto con `getItem(clave)`, `setItem(clave, valor)` y `removeItem(clave)`. `usarAlmacenamiento(nuevo)` inyecta otra implementación.
- **Implementaciones de esa interfaz:**
  - `localStorage`, en el navegador;
  - un almacenamiento en memoria, en las pruebas;
  - uno que lanza error al escribir, para probar el almacenamiento lleno (CU-07, 6a).
- **Principios:**
  - **DIP:** el módulo de alto nivel (las reglas de la sesión) depende de una abstracción, no del detalle (`localStorage`).
  - **SRP:** el almacén solo guarda y aplica las reglas de persistencia; no calcula veredictos ni toca el DOM.
- **Sin el patrón:**
  - Cada pantalla haría `JSON.parse(localStorage.getItem('peh.sesiones'))` y repetiría la revisión de RN4.
  - Pasar a IndexedDB obligaría a tocar seis archivos.
  - No habría pruebas automáticas del guardado.

### 6.2 Estrategia (`js/exportar.js`)

- **Problema:** hay dos formatos (CSV y JSON) y dos pantallas que exportan (resultado e historial). Antes, cada pantalla tenía un manejador por formato que repetía el nombre del archivo, el tipo MIME y la función generadora, así que agregar un formato obligaba a editar las dos pantallas.
- **Solución:** `FORMATOS` registra cada estrategia con `{ extension, tipoMime, generar }`. Cada botón dice su formato con `data-formato="csv"`, y la pantalla solo llama `exportarSesiones(boton.dataset.formato, sesiones, nombreBase)`.
- **Principio OCP:** las pantallas quedan cerradas a cambios y abiertas a formatos nuevos. Así se agregaría TSV:

  ```js
  // js/exportar.js: una entrada más en FORMATOS
  tsv: Object.freeze({ extension: 'tsv', tipoMime: 'text/tab-separated-values;charset=utf-8', generar: generarTsv }),
  ```

  ```html
  <!-- index.html: el botón dice su formato -->
  <button type="button" data-formato="tsv">Exportar TSV</button>
  ```

  `resultado.js` e `historial.js` no cambian. Una prueba (`tests/exportar.test.js`) revisa que cada `data-formato` de `index.html` esté registrado.
- **Antes, sin el patrón** (versión 1.0.0, `js/pantallas/resultado.js`, y lo mismo en historial):

  ```js
  document.querySelector('#boton-exportar-csv').addEventListener('click', () => {
    descargarArchivo(nombreArchivo('csv'), generarCsv([sesionMostrada]), 'text/csv;charset=utf-8');
  });
  document.querySelector('#boton-exportar-json').addEventListener('click', () => {
    descargarArchivo(nombreArchivo('json'), generarJson([sesionMostrada]), 'application/json;charset=utf-8');
  });
  ```

- **Límite honesto:** el registro mismo se edita para agregar el formato. Es el punto de extensión elegido, porque un registro abierto desde afuera (`registrarFormato`) sería más código para un caso que hoy no existe.

### 6.3 Mediador (`js/app.js`)

- **Problema:** las seis pantallas se encadenan: crear → sesión → resultado → crear, más historial, banco y «Acerca de». Si cada pantalla llamara a la siguiente, `sesion.js` importaría `resultado.js` y `crear-sesion.js`, y `crear-sesion.js` importaría `sesion.js`: dependencias circulares, y el flujo repartido en seis archivos.
- **Solución:** cada pantalla recibe funciones al iniciarse (`alCrear`, `alRetomar`, `alPausar`, `alCerrar`, `alVolver`) y avisa por ellas. Solo `app.js` decide qué pantalla mostrar (`navegar`).
- **Principios:**
  - **SRP:** cada pantalla maneja su interfaz, y la navegación vive en un solo lugar.
  - **DIP:** la pantalla depende de una función que recibe, no de la pantalla siguiente.
- **Sin el patrón:** cambiar el flujo (por ejemplo, volver al historial después de cerrar) obligaría a tocar varias pantallas.

### 6.4 Proxy (`service-worker.js`)

- **Problema:** la app debe funcionar sin internet (RNF-06, RNF-08, HU-06).
- **Solución:** el service worker se interpone entre la app y la red en cada `GET`. Primero intenta la red, y así siempre llega la versión nueva. Si la red falla, responde con la copia guardada. Ningún módulo de la app sabe si la respuesta vino de la red o de la caché: el proxy es transparente.
- **Principios:**
  - **OCP:** el modo sin conexión se agregó sin modificar ningún módulo de la app.
  - **SRP:** la caché tiene su propio archivo.
- **Sin el patrón:** la app no abriría sin internet, o cada carga de datos (`banco.js`) tendría que manejar los fallos de red por su cuenta.

### 6.5 Funciones puras (`js/motor.js`, `js/fechas.js`, `js/fisica.js`)

No es un patrón GoF, pero es la decisión que más sostiene la calidad. `calcularVeredicto` recibe las marcas y devuelve el veredicto, sin DOM ni almacenamiento. Por eso:

- la regla conjuntiva (RN1) y «sin evaluar no es 0» (RN3) se prueban con las 16 combinaciones y los casos con `null`;
- el mismo resultado sale siempre ante las mismas entradas (RNF-07).

Lo mismo con `fisica.js`: el resorte de las animaciones está separado de `tactil.js`, que es el que toca el DOM.

---

## 7. Dónde el código todavía no cumple algún principio

- **SRP en `js/pantallas/sesion.js`:** tiene unas 680 líneas y maneja la pregunta sugerida, el editor, las marcas, las micro-guías, las causas, «No evaluable», el cierre y el respaldo. Lo correcto sería un módulo por tarjeta. Quedó así por el plazo.
- **DIP parcial:** las pantallas importan `almacen.js` directamente, que es un módulo concreto. La inyección existe solo en el almacenamiento de más abajo. Para probar las pantallas sin navegador, habría que inyectarles también el repositorio.
- **Estado global:** `almacen.js` guarda el almacenamiento en una variable del módulo (`almacen.js:18`), y `usarAlmacenamiento` la cambia para toda la app. Por eso las pruebas la reinician en cada caso (`beforeEach`).
- **Una regla repartida:** `cerrarSesion` (`almacen.js:292`) recibe el veredicto ya calculado, y quien la llama (`sesion.js:404-418`) es responsable de usar el motor. El almacén revisa RN3 y RN4, pero no RN1. La alternativa es que el almacén llame al motor; la prueba de integración cubre hoy ese camino.
- **Constantes compartidas entre pantallas:** `NOMBRES_CONTEXTO` vive en `crear-sesion.js` y lo importan `historial.js` y `banco-preguntas.js`; `resultado.js` importa de `sesion.js`. Deberían estar en un módulo común.
- **DOM dentro de dos módulos de lógica:** `descargarArchivo` (`exportar.js`) y `activarCopiar` (`codigo.js`). Por eso la cobertura no las cuenta como probadas.

---

## 8. Decisiones de diseño y alternativas descartadas

| Decisión | Alternativa descartada | Por qué |
|---|---|---|
| HTML, CSS y JS con módulos ES, sin framework ni build | React o Vue con Vite | Funciona sin internet y se publica tal cual en GitHub Pages; hay menos piezas que mantener y defender. Costo: el DOM se maneja a mano en las pantallas. |
| `localStorage` detrás de un repositorio | IndexedDB desde el principio | API síncrona y simple para cientos de sesiones. Pasar a IndexedDB solo cambia `almacen.js`. |
| Service worker «primero la red» | «Primero la caché» | Con internet siempre se ve la última versión, sin pedir al usuario que actualice. Costo: con red lenta carga un poco más lento. |
| «No evaluable» en el mismo campo `justificaciones` (letra `I` o `N` en el código) | Un campo nuevo | No cambia ni la exportación ni el motor, y una sesión cerrada nunca lleva códigos `N`. |
| Confirmar el cierre con el diálogo nativo del navegador | Un diálogo propio | Bloquea la pantalla mientras está abierto (evita el doble toque) y es accesible. Costo: se ve con el estilo del navegador. |
| Exportación con Estrategia (1.0.1) | Una función por formato y botón | Ver 6.2. |

---

## 9. Qué cambió respecto del diseño original (ERS 2.1)

- **Modelo de datos (figura 5):**
  - No hay tablas EVALUADOR ni EVALUADO. Hay un evaluador por dispositivo (RN6), y el evaluado es solo su código dentro de la sesión.
  - Las marcas viven dentro de la sesión (`marcas: { C1…C4 }`), no como filas MARCA_CRITERIO. Así se pierde la hora de cada marca, que el MVP no usa.
  - Se agregaron `justificaciones` y `versionCatalogo` (punto 2.1 del cliente), y `marco` en las preguntas (punto 2.3).
- **Diseño visual:** se probó un rediseño inspirado en Liquid Glass (commit `a6888c4`) y se volvió al neumórfico del prototipo (`b4ccd12`). De Liquid Glass quedó solo el comportamiento táctil (`tactil.js` y `fisica.js`).
- **Fechas:** pasaron de UTC («Z») a la hora local con su desfase (punto 2.6 b).
- **Código del evaluado:** antes se escribía a mano; ahora lo genera la app (punto 2.4).
- **Exportación:** dos columnas nuevas al final (`justificaciones`, `version_catalogo`), sin mover las de la tabla 1.

---

## 10. Pruebas y métrica de calidad

- **La suite tiene 9 archivos y 119 pruebas** (`npm test`):
  - unitarias por módulo;
  - integración: `tests/integracion.test.js` recorre la historia completa con los módulos reales;
  - contrato: los botones de `index.html` contra `FORMATOS`, y la versión en sus tres lugares.
- **Cómo se eligen los casos:**
  - Particiones de equivalencia y valores límite derivados de las reglas de negocio:
    - las 16 combinaciones de 1 y 0 más los casos con `null` (RN1, RN3);
    - el código de 2, 3, 12 y 13 caracteres, más un RUT y un correo (RN5);
    - el marco de exactamente 200 caracteres.
  - Cada flujo alternativo de los casos de uso, como el almacenamiento lleno (CU-07, 6a) o el doble toque al cerrar.
- **Métrica:** cobertura de líneas, ramas y funciones de los módulos de lógica (`js/*.js`), con un **umbral del 90 %** (`npm run cobertura`). Si no se alcanza, el comando termina con error y el CI marca el PR en rojo. En la versión 1.0.1:

  | Líneas | Ramas | Funciones |
  |---|---|---|
  | 95,7 % | 97,1 % | 96,5 % |

- **Límites de la métrica:**
  - Las pantallas (`js/pantallas/*`) no entran en la medición, porque Node no tiene DOM. Se revisan a mano en el navegador a 360 px.
  - Cobertura no es verificación: una línea ejecutada no prueba que se revise su resultado. Por eso también se comprueba que las pruebas detectan errores.
- **Demostración, introducir un error.** Cada error hace fallar 3 pruebas, y se deshace con `git checkout -- js`.
  1. En `js/motor.js`, línea 42, cambiar `fallidos.length === 0 ? 1 : 0` por `fallidos.length <= 1 ? 1 : 0`, como si un solo 0 aprobara. Corre `npm test`. Fallan «las 16 combinaciones de 1 y 0…», «un solo criterio en 0 reprueba la sesión…» y la de integración HU-04 y HU-05.
  2. En `js/almacen.js`, en `cerrarSesion`, borrar la línea `throw new Error('La sesión ya está cerrada (RN4)');`. Fallan «una sesión cerrada es inmutable (RN4)», «un doble toque al cerrar…» y la de integración RN4.
