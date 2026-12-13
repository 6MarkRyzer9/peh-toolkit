// La documentación no se desfasa del código ni de sus diagramas.
// docs/arquitectura.md muestra copias de docs/diagramas/*.mmd para que
// GitHub las dibuje; aquí se revisa que cada copia sea idéntica a su archivo.
// La imagen Docker no lleva docs/ (.dockerignore): ahí se omiten.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const DOCS = new URL('../docs/', import.meta.url);
const sinDocs = !existsSync(new URL('arquitectura.md', DOCS));

test('cada diagrama de docs/diagramas aparece idéntico en arquitectura.md', { skip: sinDocs }, () => {
  const arquitectura = readFileSync(new URL('arquitectura.md', DOCS), 'utf8').replaceAll('\r', '');
  const diagramas = readdirSync(new URL('diagramas/', DOCS)).filter((nombre) => nombre.endsWith('.mmd'));
  assert.ok(diagramas.length >= 5);
  for (const nombre of diagramas) {
    const fuente = readFileSync(new URL(`diagramas/${nombre}`, DOCS), 'utf8').replaceAll('\r', '').trimEnd();
    const copia = arquitectura.match(
      new RegExp(`<!-- diagrama: ${nombre.replace('.mmd', '')} [^\\n]*-->\\s*\`\`\`mermaid\\n([\\s\\S]*?)\\n\`\`\``),
    );
    assert.ok(copia, `falta ${nombre} en arquitectura.md`);
    assert.equal(copia[1], fuente, `${nombre} cambió: copia el diagrama nuevo en arquitectura.md`);
  }
});

test('las rutas de código que cita la documentación existen', { skip: sinDocs }, () => {
  const textos = ['arquitectura.md', 'plan-de-pruebas.md'].map((nombre) => readFileSync(new URL(nombre, DOCS), 'utf8'));
  const rutas = new Set(textos.flatMap((texto) => [...texto.matchAll(/`((?:js|tests|scripts)\/[\w/.-]+\.(?:js|mjs|py))(?::\d+(?:-\d+)?)?`/g)].map(([, ruta]) => ruta)));
  const inexistentes = [...rutas].filter((ruta) => !existsSync(new URL(`../${ruta}`, import.meta.url)));
  assert.deepEqual(inexistentes, []);
});
