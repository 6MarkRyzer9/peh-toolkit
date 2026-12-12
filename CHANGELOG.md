# Registro de cambios

Las versiones siguen [SemVer](https://semver.org/lang/es/) (MAYOR.MENOR.PARCHE):

- **MAYOR:** cambia algo que rompe lo anterior. Por ejemplo, una columna de la exportación que se mueve o desaparece, o sesiones guardadas que dejan de leerse.
- **MENOR:** agrega una función sin romper nada.
- **PARCHE:** corrige o mejora algo sin cambiar lo que la app hace.

La versión vive en `package.json`, y la pantalla «Acerca de» la muestra. `tests/version.test.js` revisa que coincida con la última entrada de este archivo. Cada versión publicada lleva su etiqueta en Git (`v1.0.0`, `v1.0.1`).

## [1.0.1] - 2026-12-11

Sin cambios en lo que la app hace ni en su aspecto: son mejoras internas, pruebas, integración continua y documentación para el Hito 3.

### Agregado

- La versión, visible en «Acerca de».
- Prueba de integración (`tests/integracion.test.js`): recorre la historia completa con los módulos reales (crear, marcar, causa del 0, cerrar con el motor, historial y exportar), más dos flujos de error: «no evaluable» impide cerrar (RN3) y una sesión cerrada no cambia (RN4).
- Prueba de valores límite y particiones del código del evaluado (RN5).
- Métrica de calidad: cobertura de los módulos de lógica con umbral del 90 % de líneas, ramas y funciones (`npm run cobertura`).
- Integración continua con GitHub Actions (`.github/workflows/pruebas.yml`): pruebas y umbral en cada pull request y en cada cambio a `main`.
- `package.json` sin dependencias, con `npm test` y `npm run cobertura`.
- `docs/arquitectura.md`: vistas 4+1, patrones de diseño, principios SOLID, decisiones de diseño y qué cambió respecto del diseño original.
- README: calidad, integración continua, versiones y uso de IA.

### Cambiado

- La exportación usa el patrón Estrategia: `FORMATOS`, en `js/exportar.js`, registra cada formato (CSV y JSON). Las pantallas de resultado e historial ya no repiten esa lógica: cada botón dice su formato con `data-formato`.

## [1.0.0] - 2026-12-10

Entrega final, publicada en GitHub Pages.

### Agregado

- **MVP:**
  - crear sesión por contexto con el código del evaluado;
  - preguntas sugeridas por tipo Lipman, con «Otra», «Editar» y «Agregar»;
  - marcas C1 a C4 con atajos de teclado, micro-guías y veredicto con la regla conjuntiva;
  - criterio fallido;
  - cierre inmutable;
  - historial con filtros;
  - exportación a CSV y JSON;
  - pausar y retomar;
  - importar un banco de preguntas;
  - aviso si el navegador no deja guardar;
  - PWA que funciona sin internet;
  - «Acerca de» con la atribución a Fabrizzio Fatoruzzo.
- **Retroalimentación del cliente del 24-11-2026 (tareas 1 a 9):**
  - micro-guía de C3 con los regímenes de contenido y forma;
  - cierre a prueba de doble toque;
  - fechas con la hora local y su desfase;
  - código del evaluado generado solo, con «Copiar»;
  - textos de clasificación de datos, RN7 y pausas;
  - sesiones sin cerrar con lo que les falta;
  - causa opcional del 0;
  - «No evaluable»;
  - marco de la pregunta.
- Respuesta táctil con resortes, inspirada en Liquid Glass, sin cambiar el diseño neumórfico.
- Ícono para iPhone e instrucciones de instalación en el README.

Las versiones de prueba anteriores (beta del 22-11-2026 y versión congelada del 29-11-2026) no llevaban número.

[1.0.1]: https://github.com/6MarkRyzer9/peh-toolkit/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/6MarkRyzer9/peh-toolkit/releases/tag/v1.0.0
