// Pruebas de la exportación a CSV y JSON (node --test, sin dependencias).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  generarCsv,
  generarJson,
  COLUMNAS_CSV,
  FORMATOS,
  prepararExportacion,
} from '../js/exportar.js';

const SESION_RECHAZADA = {
  id: 'abc-123',
  codigoEvaluado: 'A7K2',
  contexto: 'catedra',
  estado: 'cerrada',
  fechaInicio: '2026-11-14T14:00:00.000Z',
  fechaCierre: '2026-11-14T14:12:30.000Z',
  marcas: { C1: 1, C2: 1, C3: 0, C4: 0 },
  peh: 0,
  criteriosFallidos: ['C3', 'C4'],
};

const SESION_APROBADA = {
  id: 'def-456',
  codigoEvaluado: 'B1Z9',
  contexto: 'aula',
  estado: 'cerrada',
  fechaInicio: '2026-11-14T15:00:00.000Z',
  fechaCierre: '2026-11-14T15:10:00.000Z',
  marcas: { C1: 1, C2: 1, C3: 1, C4: 1 },
  peh: 1,
  criteriosFallidos: [],
};

test('el CSV empieza con BOM y trae el encabezado con separador «;»', () => {
  const csv = generarCsv([SESION_APROBADA]);

  assert.ok(csv.startsWith('﻿'), 'debe empezar con el BOM de UTF-8');
  const [encabezado] = csv.slice(1).split('\r\n');
  assert.equal(encabezado, COLUMNAS_CSV.join(';'));
});

test('el CSV tiene una fila por sesión con los campos en orden (tabla 1)', () => {
  const csv = generarCsv([SESION_RECHAZADA, SESION_APROBADA]);
  const filas = csv.slice(1).split('\r\n');

  assert.equal(filas.length, 3); // encabezado + 2 sesiones
  // Sin causas (y guardadas antes de las justificaciones): las dos últimas van vacías.
  assert.equal(
    filas[1],
    'abc-123;A7K2;catedra;2026-11-14T14:00:00.000Z;2026-11-14T14:12:30.000Z;1;1;0;0;0;C3,C4;;',
  );
  assert.equal(
    filas[2],
    'def-456;B1Z9;aula;2026-11-14T15:00:00.000Z;2026-11-14T15:10:00.000Z;1;1;1;1;1;;;',
  );
});

// Punto 2.6 b del cliente: el orden de la tabla 1 queda fijo y las columnas
// nuevas se agregan al final, para no mover las existentes.
test('las columnas de la tabla 1 van primero y en su orden', () => {
  assert.deepEqual(COLUMNAS_CSV.slice(0, 11), [
    'id_sesion',
    'codigo_evaluado',
    'contexto',
    'fecha_inicio',
    'fecha_cierre',
    'c1',
    'c2',
    'c3',
    'c4',
    'peh',
    'criterios_fallidos',
  ]);
});

test('las columnas nuevas van al final: justificaciones y version_catalogo (punto 2.1)', () => {
  assert.equal(COLUMNAS_CSV.length, 13);
  assert.deepEqual(COLUMNAS_CSV.slice(11), ['justificaciones', 'version_catalogo']);
});

test('las causas se exportan como códigos, en orden de criterio, con la versión del catálogo', () => {
  const conCausas = {
    ...SESION_RECHAZADA,
    marcas: { C1: 0, C2: 1, C3: 0, C4: 0 },
    criteriosFallidos: ['C1', 'C3', 'C4'],
    // Claves desordenadas a propósito: el orden lo da el criterio. C4 no tiene causa.
    justificaciones: { C3: 'C3-I01', C4: null, C1: 'C1-I02', C2: null },
    versionCatalogo: 1,
  };

  const fila = generarCsv([conCausas]).slice(1).split('\r\n')[1];
  assert.equal(
    fila,
    'abc-123;A7K2;catedra;2026-11-14T14:00:00.000Z;2026-11-14T14:12:30.000Z;' +
      '0;1;0;0;0;C1,C3,C4;C1-I02,C3-I01;1',
  );
  const [registro] = JSON.parse(generarJson([conCausas]));
  assert.deepEqual(registro.justificaciones, ['C1-I02', 'C3-I01']);
  assert.equal(registro.version_catalogo, 1);
});

test('las fechas con desfase se exportan tal como se guardaron (punto 2.6 b)', () => {
  const local = {
    ...SESION_APROBADA,
    fechaInicio: '2026-12-01T10:02:00-03:00',
    fechaCierre: '2026-12-01T10:15:30-03:00',
  };

  const fila = generarCsv([local]).slice(1).split('\r\n')[1];
  assert.equal(
    fila,
    'def-456;B1Z9;aula;2026-12-01T10:02:00-03:00;2026-12-01T10:15:30-03:00;1;1;1;1;1;;;',
  );
  const [registro] = JSON.parse(generarJson([local]));
  assert.equal(registro.fecha_cierre, '2026-12-01T10:15:30-03:00');
});

test('un valor con punto y coma o comillas queda escapado según CSV', () => {
  const rara = { ...SESION_APROBADA, codigoEvaluado: 'A;B"C' };

  const fila = generarCsv([rara]).slice(1).split('\r\n')[1];

  assert.ok(fila.includes('"A;B""C"'));
});

test('el JSON trae los mismos campos y vuelve a leerse sin pérdida', () => {
  const datos = JSON.parse(generarJson([SESION_RECHAZADA]));

  assert.deepEqual(datos, [
    {
      id_sesion: 'abc-123',
      codigo_evaluado: 'A7K2',
      contexto: 'catedra',
      fecha_inicio: '2026-11-14T14:00:00.000Z',
      fecha_cierre: '2026-11-14T14:12:30.000Z',
      c1: 1,
      c2: 1,
      c3: 0,
      c4: 0,
      peh: 0,
      criterios_fallidos: ['C3', 'C4'],
      justificaciones: [],
      version_catalogo: null,
    },
  ]);
});

test('sin sesiones: CSV solo con encabezado y JSON con lista vacía', () => {
  assert.equal(generarCsv([]), `﻿${COLUMNAS_CSV.join(';')}`);
  assert.equal(generarJson([]), '[]');
});

// Formatos de exportación (patrón Estrategia, principio abierto/cerrado).

test('cada formato arma su archivo: nombre con extensión, contenido y tipo', () => {
  const csv = prepararExportacion('csv', [SESION_APROBADA], 'peh-sesion-B1Z9-2026-11-14');
  assert.equal(csv.nombre, 'peh-sesion-B1Z9-2026-11-14.csv');
  assert.equal(csv.contenido, generarCsv([SESION_APROBADA]));
  assert.equal(csv.tipoMime, 'text/csv;charset=utf-8');

  const json = prepararExportacion('json', [SESION_APROBADA], 'peh-sesiones-2026-11-14');
  assert.equal(json.nombre, 'peh-sesiones-2026-11-14.json');
  assert.equal(json.contenido, generarJson([SESION_APROBADA]));
  assert.equal(json.tipoMime, 'application/json;charset=utf-8');
});

test('un formato desconocido se rechaza en vez de descargar algo vacío', () => {
  assert.throws(() => prepararExportacion('xlsx', [], 'peh'), /Formato de exportación desconocido/);
  // Una propiedad heredada de Object no cuenta como formato.
  assert.throws(() => prepararExportacion('toString', [], 'peh'), /desconocido/);
  assert.throws(() => prepararExportacion(undefined, [], 'peh'), /desconocido/);
});

test('los formatos no se pueden alterar desde otro módulo', () => {
  assert.ok(Object.isFrozen(FORMATOS));
  assert.ok(Object.values(FORMATOS).every(Object.isFrozen));
});

test('cada botón de exportar de index.html tiene su formato registrado', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const usados = [...html.matchAll(/data-formato="([^"]+)"/g)].map(([, formato]) => formato);

  // Resultado e historial: CSV y JSON en cada una.
  assert.deepEqual(usados.sort(), ['csv', 'csv', 'json', 'json']);
  for (const formato of usados) {
    assert.ok(Object.hasOwn(FORMATOS, formato), `falta el formato «${formato}» en FORMATOS`);
  }
});
