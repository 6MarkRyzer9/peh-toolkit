// Pruebas de la fachada de evaluación (patrón Facade) y de los formatos de
// exportación (patrón Strategy).
// Correr con: node --test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  veredictoProvisional,
  cerrarEvaluacion,
  respaldoDeCierre,
} from '../js/servicio-evaluacion.js';
import {
  usarAlmacenamiento,
  crearSesion,
  guardarMarca,
  listarSesiones,
  confirmarGuardado,
  ErrorAlmacenamiento,
} from '../js/almacen.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';
import { AlmacenamientoPersistente } from '../js/almacenamiento/persistente.js';
import { FORMATOS_EXPORTACION, prepararExportacion } from '../js/exportar.js';

beforeEach(() => {
  usarAlmacenamiento(new AlmacenamientoEnMemoria());
});

function sesionCon(marcas) {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const [criterio, valor] of Object.entries(marcas)) {
    guardarMarca(id, criterio, valor);
  }
  return listarSesiones().find((s) => s.id === id);
}

test('veredictoProvisional no guarda nada y dice qué falta', () => {
  const sesion = sesionCon({ C1: 1, C2: 1 });
  const veredicto = veredictoProvisional(sesion);
  assert.equal(veredicto.completo, false);
  assert.deepEqual(veredicto.faltan, ['C3', 'C4']);
  assert.equal(listarSesiones()[0].estado, 'abierta');
});

test('cerrarEvaluacion guarda el veredicto calculado (caso aprobado, PEH = 1)', async () => {
  const sesion = sesionCon({ C1: 1, C2: 1, C3: 1, C4: 1 });
  const cerrada = await cerrarEvaluacion(sesion.id);
  assert.equal(cerrada.estado, 'cerrada');
  assert.equal(cerrada.peh, 1);
  assert.deepEqual(cerrada.criteriosFallidos, []);
});

test('cerrarEvaluacion con un criterio en 0 guarda PEH = 0 y el criterio fallido', async () => {
  const sesion = sesionCon({ C1: 1, C2: 0, C3: 1, C4: 1 });
  const cerrada = await cerrarEvaluacion(sesion.id);
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C2']);
});

test('cerrarEvaluacion espera a IndexedDB: si no guarda, lanza y la sesión sigue abierta', async () => {
  let fallar = false;
  const fondo = {
    leerTodo: async () => new Map(),
    escribir: async () => {
      if (fallar) throw new Error('Cuota superada');
    },
    borrar: async () => {},
  };
  usarAlmacenamiento(await AlmacenamientoPersistente.abrir(fondo));
  const sesion = sesionCon({ C1: 1, C2: 1, C3: 1, C4: 1 });
  await confirmarGuardado(); // las marcas ya quedaron guardadas

  fallar = true; // el disco «se llena» justo al cerrar
  await assert.rejects(cerrarEvaluacion(sesion.id), ErrorAlmacenamiento);
  assert.equal(listarSesiones()[0].estado, 'abierta');
});

test('respaldoDeCierre trae el veredicto calculado sin modificar la sesión', () => {
  const sesion = sesionCon({ C1: 1, C2: 1, C3: 0, C4: 1 });
  const respaldo = respaldoDeCierre(sesion);
  assert.equal(respaldo.peh, 0);
  assert.deepEqual(respaldo.criteriosFallidos, ['C3']);
  assert.ok(respaldo.fechaCierre);
  assert.equal(listarSesiones()[0].estado, 'abierta');
  assert.equal(sesion.peh, null); // la original no cambió
});

// --- Strategy: formatos de exportación ---

test('cada formato de exportación cumple la misma interfaz', () => {
  for (const [nombre, estrategia] of Object.entries(FORMATOS_EXPORTACION)) {
    assert.equal(typeof estrategia.extension, 'string', nombre);
    assert.match(estrategia.tipoMime, /charset=utf-8/, nombre);
    assert.equal(typeof estrategia.generar([]), 'string', nombre);
  }
});

test('prepararExportacion arma nombre, contenido y tipo según el formato elegido', async () => {
  const sesion = sesionCon({ C1: 1, C2: 1, C3: 1, C4: 1 });
  const cerrada = await cerrarEvaluacion(sesion.id);

  const csv = prepararExportacion('csv', [cerrada], 'peh-sesion-A7K2');
  assert.equal(csv.nombre, 'peh-sesion-A7K2.csv');
  assert.ok(csv.contenido.startsWith('﻿')); // BOM para Excel
  assert.match(csv.contenido.split('\r\n')[1], /;A7K2;catedra;/); // separador «;»

  const json = prepararExportacion('json', [cerrada], 'peh-sesion-A7K2');
  assert.equal(json.nombre, 'peh-sesion-A7K2.json');
  assert.equal(JSON.parse(json.contenido)[0].peh, 1);
});

test('un formato que no existe se rechaza con un mensaje claro', () => {
  assert.throws(() => prepararExportacion('xlsx', [], 'x'), /desconocido: xlsx/);
});
