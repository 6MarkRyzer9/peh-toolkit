// Pruebas del adaptador persistente (IndexedDB detrás de la interfaz de
// localStorage). Node no tiene IndexedDB, así que se usa un fondo falso
// asíncrono que se puede hacer fallar; la parte que habla con IndexedDB se
// verifica en el navegador (scripts/verificar-navegador.py).
// Correr con: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlmacenamientoPersistente } from '../js/almacenamiento/persistente.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';
import {
  usarAlmacenamiento,
  crearSesion,
  guardarMarca,
  cerrarSesion,
  confirmarGuardado,
  obtenerSesionActiva,
  listarSesiones,
  ErrorAlmacenamiento,
} from '../js/almacen.js';

// Fondo falso: guarda en un Map después de una espera, como IndexedDB.
// `fallarDesde`: a partir de esa escritura (contando desde 1), todas fallan.
class FondoFalso {
  constructor(datos = new Map()) {
    this.datos = new Map(datos);
    this.escrituras = 0;
    this.fallarDesde = Infinity;
    this.fallarSoloEn = null; // falla solo esa escritura; las demás funcionan
  }
  async leerTodo() {
    return new Map(this.datos);
  }
  async escribir(clave, valor) {
    await this.#esperar();
    this.datos.set(clave, valor);
  }
  async borrar(clave) {
    await this.#esperar();
    this.datos.delete(clave);
  }
  async #esperar() {
    await new Promise((resolver) => setTimeout(resolver, 1));
    this.escrituras += 1;
    if (this.escrituras >= this.fallarDesde || this.escrituras === this.fallarSoloEn) {
      throw Object.assign(new Error('Cuota superada'), { name: 'QuotaExceededError' });
    }
  }
}

// localStorage de la versión anterior, con la interfaz completa (length, key).
function localStorageAnterior(entradas) {
  const datos = new Map(entradas);
  return {
    get length() {
      return datos.size;
    },
    key: (i) => [...datos.keys()][i] ?? null,
    getItem: (clave) => (datos.has(clave) ? datos.get(clave) : null),
  };
}

test('responde al instante como localStorage y guarda en el fondo al confirmar', async () => {
  const fondo = new FondoFalso();
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo);

  almacenamiento.setItem('peh.a', 42);
  assert.equal(almacenamiento.getItem('peh.a'), '42'); // texto, como localStorage
  assert.equal(fondo.datos.has('peh.a'), false); // todavía no llega al fondo

  await almacenamiento.confirmarEscrituras();
  assert.equal(fondo.datos.get('peh.a'), '42');

  almacenamiento.removeItem('peh.a');
  assert.equal(almacenamiento.getItem('peh.a'), null);
  await almacenamiento.confirmarEscrituras();
  assert.equal(fondo.datos.has('peh.a'), false);
});

test('al abrir lee lo que ya estaba guardado (sobrevive a recargar, RNF-08)', async () => {
  const fondo = new FondoFalso([['peh.sesiones', '[1]']]);
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo);
  assert.equal(almacenamiento.getItem('peh.sesiones'), '[1]');
});

test('las escrituras llegan al fondo en el orden pedido', async () => {
  const fondo = new FondoFalso();
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo);
  for (let i = 1; i <= 5; i += 1) {
    almacenamiento.setItem('peh.x', i);
  }
  await almacenamiento.confirmarEscrituras();
  assert.equal(fondo.datos.get('peh.x'), '5');
});

test('primera apertura: copia las claves peh.* de localStorage y no las otras', async () => {
  const fondo = new FondoFalso();
  const anterior = localStorageAnterior([
    ['peh.sesiones', '[{"id":"s1"}]'],
    ['peh.sesionActiva', 's1'],
    ['otra-app', 'no copiar'],
  ]);
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo, { migrarDesde: anterior });

  assert.equal(almacenamiento.getItem('peh.sesionActiva'), 's1');
  assert.deepEqual([...fondo.datos.keys()].sort(), ['peh.sesionActiva', 'peh.sesiones']);
});

test('si el fondo ya tiene datos, no vuelve a copiar desde localStorage', async () => {
  const fondo = new FondoFalso([['peh.sesiones', '[]']]);
  const anterior = localStorageAnterior([['peh.sesiones', '[{"id":"viejo"}]']]);
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo, { migrarDesde: anterior });
  assert.equal(almacenamiento.getItem('peh.sesiones'), '[]');
});

test('una escritura fallida se informa una vez y la caché vuelve a lo guardado', async () => {
  const fondo = new FondoFalso([['peh.a', 'viejo']]);
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo);
  fondo.fallarDesde = 1;

  almacenamiento.setItem('peh.a', 'nuevo');
  almacenamiento.setItem('peh.b', 'tambien'); // misma operación: se deshace
  await assert.rejects(almacenamiento.confirmarEscrituras(), /Cuota/);

  assert.equal(almacenamiento.getItem('peh.a'), 'viejo');
  assert.equal(almacenamiento.getItem('peh.b'), null);
  await almacenamiento.confirmarEscrituras(); // el error ya se informó
});

test('tras una falla, el resto de la operación no se guarda aunque el disco se recupere', async () => {
  // Encontrado con scripts/mutantes.mjs: si la segunda escritura sí se hacía,
  // quedaba guardada media operación (por ejemplo, la sesión «en curso» sin
  // estar en la lista).
  const fondo = new FondoFalso();
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo);
  fondo.fallarSoloEn = 1;

  almacenamiento.setItem('peh.a', '1'); // falla
  almacenamiento.setItem('peh.b', '2'); // funcionaría, pero es parte de lo mismo
  await assert.rejects(almacenamiento.confirmarEscrituras(), /Cuota/);

  assert.equal(fondo.datos.has('peh.b'), false);
  assert.equal(almacenamiento.getItem('peh.b'), null);

  // Después de informar la falla, lo siguiente vuelve a guardarse normal.
  almacenamiento.setItem('peh.c', '3');
  await almacenamiento.confirmarEscrituras();
  assert.equal(fondo.datos.get('peh.c'), '3');
});

test('una falla que nadie espera se avisa con alFallar, una vez y con la operación deshecha', async () => {
  const fondo = new FondoFalso();
  const avisos = [];
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo, {
    alFallar: (error) => avisos.push({ error, a: almacenamiento.getItem('peh.a') }),
  });
  fondo.fallarDesde = 1;
  almacenamiento.setItem('peh.a', '1');
  almacenamiento.setItem('peh.b', '2');
  await new Promise((resolver) => setTimeout(resolver, 20));

  assert.equal(avisos.length, 1);
  assert.match(avisos[0].error.message, /Cuota/);
  assert.equal(avisos[0].a, null); // al avisar, ya se deshizo
  await almacenamiento.confirmarEscrituras(); // ya avisado: no se repite
});

test('si alguien espera con confirmarEscrituras, alFallar no se llama', async () => {
  const fondo = new FondoFalso();
  let avisos = 0;
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo, { alFallar: () => (avisos += 1) });
  fondo.fallarDesde = 1;
  almacenamiento.setItem('peh.a', '1');
  await assert.rejects(almacenamiento.confirmarEscrituras(), /Cuota/);
  assert.equal(avisos, 0);
});

// --- Con almacen.js: CU-07, flujo 6a, ahora con escritura asíncrona ---

test('cierre que no se puede guardar: confirmarGuardado avisa y la sesión sigue abierta', async () => {
  const fondo = new FondoFalso();
  usarAlmacenamiento(await AlmacenamientoPersistente.abrir(fondo));
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'A7K2' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  await confirmarGuardado();

  fondo.fallarDesde = fondo.escrituras + 1; // el disco «se llena» justo ahora
  cerrarSesion(id);
  await assert.rejects(confirmarGuardado(), ErrorAlmacenamiento);

  // Nada a medias: abierta, en curso y con sus marcas, igual que antes.
  const [sesion] = listarSesiones();
  assert.equal(sesion.estado, 'abierta');
  assert.equal(sesion.peh, null);
  assert.equal(obtenerSesionActiva()?.id, id);
  assert.deepEqual(sesion.marcas, { C1: 1, C2: 1, C3: 1, C4: 1 });
});

test('confirmarGuardado no hace nada con un almacenamiento síncrono', async () => {
  usarAlmacenamiento(new AlmacenamientoEnMemoria());
  crearSesion({ contexto: 'aula', codigoEvaluado: 'A7K2' });
  await confirmarGuardado();
});
