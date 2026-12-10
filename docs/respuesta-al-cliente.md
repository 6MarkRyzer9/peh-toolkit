# Respuesta a la retroalimentación del cliente (borrador)

Borrador del 10-12-2026 para la tarea 0 de `docs/tareas-retroalimentacion-cliente.md`. **No se ha enviado.** El equipo lo revisa, lo ajusta y lo envía.

- **Parte 1:** el correo para Fabrizzio, punto por punto.
- **Parte 2:** las filas para el control de cambios de la ERS, versión 2.2 (§4.3.3), y los textos que cambian.
- **Parte 3:** lo que falta hacer antes y después de enviarlo.

---

## Parte 1 · Correo

**Asunto:** Respuesta a su retroalimentación del 24 de noviembre sobre el MVP PEH Toolkit

Estimado Fabrizzio:

Gracias por la retroalimentación del 24 de noviembre (puntos 2.1 a 2.7). Le respondemos punto por punto. En resumen:

- Integramos todos los cambios que no requieren guardar texto libre sobre la persona evaluada. Ya están en la versión publicada: <https://6markryzer9.github.io/peh-toolkit/>
- Dos propuestas quedan en backlog: la etiqueta contextual (2.5) y «Otro (escribir)» (2.1, paso 5). Más abajo explicamos por qué.
- Al final le dejamos siete preguntas. Dos de ellas conviene resolverlas antes de usar la app con personas reales: la 4 y la 6.

### 2.1 · Justificaciones y «no evaluable»

- **Pasos 4 y 6 (causa de un 0):**
  - Al marcar 0, aparece dentro de la misma tarjeta la lista de causas de «incumplimiento demostrado» de su documento (19 en total).
  - Elegir una es opcional, toma un toque y no bloquea el cierre.
  - El resultado muestra la causa bajo el criterio fallido.
  - La exportación lleva solo el código de la causa (por ejemplo, `C3-I01`), nunca texto libre, en dos columnas nuevas al final: `justificaciones` y `version_catalogo`.
- **Pasos 1 a 3 (no evaluable):**
  - «No evaluable» está al final de la micro-guía de cada criterio, para no cambiar la tarjeta en reposo.
  - Abre la lista de «evidencia insuficiente» (14 causas). Al elegir una, el criterio queda **sin evaluar** (no en 0), con su aviso tal cual: «Este criterio no queda registrado como incumplimiento…».
  - El veredicto sigue pendiente (RN3) hasta reinterrogar o derivar.
- **Paso 7 (retomar):** la pantalla de inicio lista las sesiones sin cerrar con su código, los criterios que les faltan y la causa de cada criterio «no evaluable». Se retoman con un toque.
- **Paso 5 («Otro (escribir)»):** queda en backlog (ver más abajo).

Las causas están en un catálogo con número de versión (`data/justificaciones.json`). Sus textos son los de su documento, y los paréntesis quedaron como aclaración bajo el texto. Cada causa tiene un código estable (`C1-I01`…); vea la pregunta 6.

### 2.2 · Micro-guía de C3

La micro-guía de C3 ya no habla de «consenso». Muestra:

- la pregunta guía: «¿Lo evaluado es un hecho, procedimiento o concepto con respuesta aceptada, o una argumentación?»;
- el régimen de **contenido**;
- el régimen de **forma**.

Además tiene una «Versión ampliada» que se abre con un toque. La armamos solo con el texto de su documento y necesita su validación (pregunta 4).

### 2.3 · Aclaración de RN7 y marco de la pregunta

- **RN7:** su aclaración está en el README («las preguntas no ponderan en el veredicto, pero condicionan la validez del juicio: una pregunta sin marco acotado no permite resolver C3»), con el ejemplo de Hegel. También la registramos en la ERS.
- **Marco:**
  - Cada pregunta del banco puede traer su marco, que la sesión muestra destacado bajo la pregunta: «Marco · dilo en voz alta».
  - Se escribe como se dice al preguntar: «para Hegel».
  - Al editar o agregar una pregunta hay un campo «Marco», con su ejemplo de Hegel como ayuda.
  - Si una pregunta queda sin marco, la app avisa sin bloquear. Lo mismo al importar un banco: dice qué preguntas no tienen marco.
  - Vea la pregunta 7.

### 2.4 · Código del evaluado

- La app genera el código al elegir el contexto: 4 caracteres de un alfabeto sin I, L, O, U, 0 ni 1, para que no se confundan al anotarlos.
- Nunca repite un código guardado en el dispositivo.
- «Otro código» lo cambia, y se puede seguir escribiendo uno a mano. Crear una sesión toma dos toques.
- Vea la pregunta 1.

### 2.5 · Copiar el código y etiqueta contextual

- **Copiar:** el resultado muestra el código destacado con «Copiar». También lo agregamos al empezar la sesión, con el recordatorio de anotarlo en la pauta junto a la persona: con códigos al azar, esa anotación es la única forma de saber después quién era quién (por ejemplo, ante una apelación).
- **Etiqueta contextual (nueva RN8):** queda en backlog (ver más abajo).

### 2.6 · Cierre, fechas y pausas

- **a) Doble toque al cerrar:** ya no podía crear dos registros, porque el cierre actualiza el mismo registro y el almacén rechaza un segundo cierre. Ahora además el botón se deshabilita apenas se confirma, y hay una prueba automática que cierra dos veces y comprueba que queda un solo registro.
- **b) Fechas:**
  - Ahora se guardan y exportan con la hora local y su desfase, por ejemplo `2026-12-01T10:15:30-03:00`.
  - Corregimos además un error: el nombre del archivo exportado usaba la fecha UTC, y una sesión cerrada después de las 21:00 salía con la fecha del día siguiente.
  - Las sesiones guardadas antes conservan su fecha en UTC («Z»). Es el mismo instante, escrito de otra forma.
- **c) Pausas:** el diccionario de datos del README advierte que el intervalo entre `fecha_inicio` y `fecha_cierre` incluye las pausas y no mide la duración de la evaluación.

### 2.7 · Clasificación de los datos

Su texto («anónimos por diseño», la clave fuera del sistema y qué cambia si se agregan cuentas o servidores) está en el README y en la pantalla «Acerca de». Ningún texto de la app afirma fechas de vigencia de la Ley 21.719. En la ERS 2.2 quitamos la que decía la §2.4.

### Lo que queda en backlog y por qué

- **Etiqueta contextual (2.5, nueva RN8):**
  - Abre un campo de texto libre sobre la persona evaluada, en un sistema cuya regla (RN5, RNF-11) dice «solo un código».
  - Con la opción «Confirmo que no contiene datos personales», un RUT podría quedar guardado.
  - En «aula escolar» los evaluados pueden ser menores de edad, y una etiqueta como «Octavo básico · estudiante 2», junto con la fecha, puede bastar para reconocerlos.
  - Proponemos aprobar primero la RN8 y después implementarla. Si se hace, además del bloqueo de RUT, correo y teléfono, hay que neutralizar los textos que empiezan con `=`, `+`, `-` o `@`, porque Excel los ejecuta como fórmulas.
- **«Otro (escribir)» en las justificaciones (2.1, paso 5):** depende de lo anterior, porque usa la misma validación de datos personales. Además suma un segundo almacenamiento y una segunda exportación.

### Preguntas

1. **Código repetido escrito a mano: ¿bloquear o avisar?**
   - En el modelo de datos de la ERS (figura 5), un evaluado tiene un código único y puede participar en varias sesiones; si se bloquea, no se podría reusar el código para volver a evaluar a la misma persona.
   - Hoy la app avisa, sin bloquear. Pasar a bloquear es un cambio pequeño.
2. **Derivar un criterio: ¿quién marca después, y en qué dispositivo?** Si lo marca otra persona en la misma sesión, el registro no lo refleja: el MVP no guarda quién marca, y la RN6 dice un evaluador por sesión.
3. **Causa de «no evaluable» al cerrar.**
   - Si después de reinterrogar se marca 1 o 0, hoy la marca reemplaza la causa y el registro no guarda que antes fue «no evaluable».
   - ¿Le sirve así, o necesita conservarlo? Conservarlo pediría un campo nuevo y una columna al final de la exportación.
4. **Versión ampliada de la micro-guía de C3:** ¿la valida o la corrige? Está en `data/microguias.json` y se puede ajustar sin tocar el código.
5. **Backlog:** ¿quiere que la etiqueta contextual y «Otro (escribir)» queden para una versión siguiente, con la RN8 aprobada antes?
6. **Códigos del catálogo de justificaciones.**
   - Los numeramos en el orden de su documento (`C1-I01`, `C1-N01`…).
   - Conviene que los valide antes de que haya registros reales: después, un código ya no puede cambiar de significado, porque queda en sesiones cerradas.
7. **Forma del marco:**
   - Lo implementamos como un texto que quien evalúa dice en voz alta junto a la pregunta («para Hegel»).
   - En las preguntas genéricas del banco, el marco dice qué nombrar («según el autor o la teoría que citas»).
   - ¿Es lo que esperaba con la «x» y la «y» de su documento?
   - Los marcos de las 12 preguntas de ejemplo los escribimos nosotros. El banco definitivo de 36 preguntas traerá los suyos, para su validación.

Puede probar todo en el enlace de arriba, en el computador o en el celular, y la app funciona sin internet una vez abierta. Si le acomoda, revisamos los cambios con usted en persona.

Saludos cordiales,

Vicente Álvarez, Katalina Cossio, Marving Ponce y Renzo Rodríguez
Equipo PEH Toolkit · Ingeniería de Software, Universidad Alberto Hurtado

---

## Parte 2 · Control de cambios de la ERS, versión 2.2

### Fila para la tabla de versiones (portada)

| Versión | Fecha | Cambios |
|---|---|---|
| 2.2 | (fecha de la edición) | Retroalimentación del cliente al MVP (24-11-2026, puntos 2.1 a 2.7): micro-guía de C3, código generado, causas de un 0 y «no evaluable», marco de la pregunta, fechas con hora local, clasificación de los datos (sección 4.3.3). |

### Filas para la §4.3.3

Se agregan a la tabla existente, o en una tabla nueva «Control de cambios (versión 2.1 a 2.2)», con las mismas columnas.

| Cambio | Motivo o evidencia | Elementos afectados |
|---|---|---|
| Micro-guía de C3 con dos regímenes (contenido y forma) y versión ampliada | Cliente, punto 2.2 (nota 4 del PEH): en una argumentación no hay consenso que buscar | RF-06, CU-05 y CU-09; micro-guía de C3 (§2.5: cambio en la definición de un criterio) |
| Cierre protegido contra doble toque | Cliente, punto 2.6 a | CU-07, RF-09 y RN4 |
| Fechas con la hora local y su desfase | Cliente, punto 2.6 b | Tabla 1 (`fecha_inicio`, `fecha_cierre`), RF-09 y RF-11 |
| Advertencia: el intervalo de fechas incluye las pausas | Cliente, punto 2.6 c | Tabla 1 y RF-12 |
| Código del evaluado generado por la app, sin repetir en el dispositivo | Cliente, punto 2.4 | RF-01, CU-01, RN5, Tabla 1 (`codigo_evaluado`) y figura 5 (EVALUADO) |
| «Copiar» el código en el resultado y en la sesión | Cliente, punto 2.5 (en la sesión, propuesta del equipo) | RF-08 y §3.3.2 (interfaz de usuario) |
| Aclaración de RN7: las preguntas condicionan la validez del juicio | Cliente, punto 2.3 | RN7 |
| Marco de la pregunta | Cliente, punto 2.3 | RF-02, RF-03, RF-13, CU-03, CU-12 y figura 5 (PLANTILLA_PREGUNTA: atributo `marco`, opcional) |
| Sesiones sin cerrar con los criterios que les faltan | Cliente, punto 2.1, paso 7 | RF-12 y CU-06 |
| Causa opcional de un 0, de un catálogo con versión | Cliente, punto 2.1, pasos 4 y 6 | RF-04, RF-08, RF-11, Tabla 1 (columnas nuevas `justificaciones` y `version_catalogo`) y figura 5 (SESION) |
| «No evaluable» con causa: el criterio queda sin evaluar | Cliente, punto 2.1, pasos 1 a 3 | RF-05, CU-04, CU-06, RN3 y §2.5 (supuesto de competencia disciplinar) |
| Clasificación de los datos; sin fecha de vigencia de la Ley 21.719 | Cliente, punto 2.7 | §2.4 y sección «Acerca de» (§3.3.2) |
| Etiqueta contextual y «Otro (escribir)» a requisitos futuros (si el cliente lo confirma) | Cliente, puntos 2.5 y 2.1 (paso 5); conflicto con RN5 y RNF-11 | §2.6 |

### Textos que cambian

- **§2.4, Restricciones (datos personales).**
  - **Antes:** «El diseño debe ser compatible con la Ley 19.628 y con la Ley 21.719, que entra en vigencia el 1 de diciembre de 2026 [7, 8].»
  - **Después:** «El diseño debe ser compatible con la Ley 19.628 y con la Ley 21.719 [7, 8].»
- **§2.5, Suposiciones (primer punto).**
  - **Antes:** «El evaluador posee la competencia disciplinar mínima para juzgar la validez conceptual de las respuestas (criterio C3).»
  - **Después:** «Se espera que el evaluador tenga la competencia disciplinar mínima para juzgar la validez conceptual de las respuestas (criterio C3). Si no la tiene, marca el criterio como «no evaluable» y lo deriva a quien la tenga; el criterio no se registra como incumplimiento (punto 2.1 del cliente).»
- **RN7.**
  - **Antes:** «Las preguntas son apoyo: no tienen puntaje, no influyen en el veredicto y sus ediciones durante una sesión no cambian el banco base.»
  - **Después:** «Las preguntas son apoyo: no tienen puntaje ni influyen en el veredicto, pero condicionan la validez del juicio: una pregunta sin marco acotado no permite resolver C3. Sus ediciones durante una sesión no cambian el banco base.»
- **Tabla 1:** agregar `justificaciones` («códigos del catálogo de las causas de los criterios en 0; vacío si no hay») y `version_catalogo` («versión del catálogo de donde vienen esos códigos»). Además:
  - en `codigo_evaluado`, «generado por la app o ingresado por el evaluador»;
  - en las fechas, «ISO 8601 con la hora local y su desfase».
- **Figura 5:**
  - PLANTILLA_PREGUNTA suma `marco` (opcional);
  - SESION suma `justificaciones` y `version_catalogo`.

  Si no alcanza a redibujarse, basta una nota bajo la figura.

---

## Parte 3 · Antes y después de enviarlo

- [ ] Revisar el correo entre el equipo y ajustar el tono si hace falta (trata de «usted», como los textos del cliente).
- [ ] Enviarlo y guardar la respuesta del cliente junto a este archivo.
- [ ] Editar la ERS (versión 2.2) con la Parte 2 y poner la fecha.
- [ ] Cuando el cliente responda, anotar las decisiones en `docs/tareas-retroalimentacion-cliente.md` («Por aclarar con el cliente») y, si cambia algo de la app (preguntas 1, 3, 4, 6 o 7), abrir la tarea correspondiente.
