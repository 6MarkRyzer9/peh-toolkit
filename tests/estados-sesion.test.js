// Pruebas del ciclo de vida de la sesión (patrón State) y del cierre con
// veredicto calculado por el almacén.
// Correr con: node --test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { estadoDe, NOMBRES_ESTADO, TransicionInvalida } from '../js/estados-sesion.js';
import {
  usarAlmacenamiento,
  crearSesion,
  guardarMarca,
  pausarSesion,
  cerrarSesion,
  listarSesiones,
} from '../js/almacen.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';

beforeEach(() => {
  usarAlmacenamiento(new AlmacenamientoEnMemoria());
});

// Tabla de transiciones completa: 3 estados × 5 operaciones = 15 casos.
// null en «siguiente» = la sesión deja de existir (descartar).
// Un texto = la operación se rechaza con ese mensaje.
const TRANSICIONES = {
  abierta: { marcar: 'abierta', pausar: 'pausada', retomar: 'abierta', cerrar: 'cerrada', descartar: null },
  pausada: { marcar: /retómala/, pausar: /abierta/, retomar: 'abierta', cerrar: /Retoma/, descartar: null },
  cerrada: { marcar: /RN4/, pausar: /RN4/, retomar: /RN4/, cerrar: /RN4/, descartar: /RN4/ },
};

for (const [estado, operaciones] of Object.entries(TRANSICIONES)) {
  for (const [operacion, esperado] of Object.entries(operaciones)) {
    test(`estado ${estado}: ${operacion} → ${esperado instanceof RegExp ? 'rechazada' : String(esperado)}`, () => {
      const objeto = estadoDe({ estado });
      if (esperado instanceof RegExp) {
        assert.throws(() => objeto[operacion](), (error) => {
          assert.ok(error instanceof TransicionInvalida);
          assert.match(error.message, esperado);
          return true;
        });
      } else {
        assert.equal(objeto[operacion](), esperado);
      }
    });
  }
}

test('la tabla cubre todos los estados que existen', () => {
  assert.deepEqual(Object.keys(TRANSICIONES).sort(), [...NOMBRES_ESTADO].sort());
});

test('un estado desconocido (dato corrupto) se trata como cerrado: no se modifica', () => {
  assert.equal(estadoDe({ estado: 'rara' }).nombre, 'cerrada');
  assert.equal(estadoDe(null).nombre, 'cerrada');
  assert.throws(() => estadoDe({ estado: 'rara' }).marcar(), /RN4/);
});

// --- Cierre: el veredicto lo calcula el almacén con el motor (RN1) ---

function sesionConMarcas(marcas) {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const [criterio, valor] of Object.entries(marcas)) {
    guardarMarca(id, criterio, valor);
  }
  return id;
}

test('cerrar sin informar veredicto lo calcula con las marcas guardadas', () => {
  const id = sesionConMarcas({ C1: 1, C2: 1, C3: 0, C4: 1 });
  const cerrada = cerrarSesion(id);
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C3']);
});

test('un veredicto informado que no coincide con las marcas se rechaza y no se guarda nada', () => {
  const id = sesionConMarcas({ C1: 1, C2: 1, C3: 0, C4: 1 });
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), /RN1/);
  const [sesion] = listarSesiones();
  assert.equal(sesion.estado, 'abierta');
  assert.equal(sesion.peh, null);
});

test('se rechaza un PEH equivocado aunque los criterios fallidos coincidan', () => {
  // Encontrado con scripts/mutantes.mjs: sin esta prueba, comparar solo los
  // fallidos dejaba pasar peh = 1 con C3 fallido.
  const id = sesionConMarcas({ C1: 1, C2: 1, C3: 0, C4: 1 });
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: ['C3'] }), /RN1/);
  assert.equal(cerrarSesion(id, { peh: 0, criteriosFallidos: ['C3'] }).peh, 0);
});

test('una sesión pausada se retoma antes de cerrarla', () => {
  const id = sesionConMarcas({ C1: 1, C2: 1, C3: 1, C4: 1 });
  pausarSesion(id);
  assert.throws(() => cerrarSesion(id), /Retoma/);
});
