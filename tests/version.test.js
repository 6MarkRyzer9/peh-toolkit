// Pruebas de la versión (SemVer): un solo número en package.json, el mismo
// que muestra «Acerca de», el que usa Docker (.env.example) y el que encabeza
// el registro de cambios.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

// MAYOR.MENOR.PARCHE, sin ceros a la izquierda (semver.org, punto 2).
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const { version } = JSON.parse(leer('package.json'));

test('package.json tiene una versión SemVer', () => {
  assert.match(version, SEMVER);
});

test('«Acerca de» muestra la misma versión que package.json', () => {
  const [, enPantalla] = leer('index.html').match(/id="version-app">([^<]+)</) ?? [];
  assert.equal(enPantalla, version);
});

test('.env.example construye la imagen Docker con esa versión', () => {
  const [, enDocker] = leer('.env.example').match(/^APP_VERSION=(.+)$/m) ?? [];
  assert.equal(enDocker?.trim(), version);
});

test('el registro de cambios empieza por esa versión y va de la más nueva a la más vieja', () => {
  const versiones = [...leer('CHANGELOG.md').matchAll(/^## \[([^\]]+)\]/gm)].map(([, v]) => v);
  assert.equal(versiones[0], version);
  const numeros = versiones.map((v) => {
    assert.match(v, SEMVER);
    return v.split('.').map(Number);
  });
  for (let i = 1; i < numeros.length; i++) {
    const diferencia = numeros[i - 1].map((n, j) => n - numeros[i][j]).find((d) => d !== 0);
    assert.ok(diferencia > 0, `${versiones[i - 1]} debería ser mayor que ${versiones[i]}`);
  }
});
