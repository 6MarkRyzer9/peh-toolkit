// Pruebas del modo claro / oscuro (js/tema.js y js/tema-inicial.js), con un
// DOM, un localStorage y un matchMedia falsos: sin navegador.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  CLAVE_TEMA,
  COLOR_BARRA,
  temaValido,
  resolverTema,
  siguienteTema,
  leerTemaGuardado,
  guardarTema,
  iniciarInterruptorTema,
} from '../js/tema.js';

class AlmacenFalso {
  constructor(datos = {}, { falla = false } = {}) {
    this.datos = new Map(Object.entries(datos));
    this.falla = falla;
  }

  getItem(clave) {
    if (this.falla) {
      throw new Error('SecurityError');
    }
    return this.datos.get(clave) ?? null;
  }

  setItem(clave, valor) {
    if (this.falla) {
      throw new Error('QuotaExceededError');
    }
    this.datos.set(clave, String(valor));
  }
}

function documentoFalso() {
  const meta = { content: '#3b6ea5', setAttribute(_n, v) { this.content = v; } };
  return {
    meta,
    documentElement: { dataset: {} },
    querySelector: (selector) => (selector === 'meta[name="theme-color"]' ? meta : null),
  };
}

function botonFalso() {
  return {
    atributos: {},
    oyentes: {},
    setAttribute(nombre, valor) { this.atributos[nombre] = valor; },
    addEventListener(tipo, fn) { this.oyentes[tipo] = fn; },
    click() { this.oyentes.click(); },
  };
}

function ventanaFalsa(prefiereOscuro) {
  const consulta = {
    matches: prefiereOscuro,
    oyentes: [],
    addEventListener(_tipo, fn) { this.oyentes.push(fn); },
    cambiar(oscuro) {
      this.matches = oscuro;
      for (const fn of this.oyentes) fn({ matches: oscuro });
    },
  };
  return { consulta, matchMedia: () => consulta };
}

function montar({ guardado, prefiereOscuro = false, falla = false } = {}) {
  const almacen = new AlmacenFalso(guardado ? { [CLAVE_TEMA]: guardado } : {}, { falla });
  const documento = documentoFalso();
  const boton = botonFalso();
  const ventana = ventanaFalsa(prefiereOscuro);
  const control = iniciarInterruptorTema({ boton, documento, almacen, ventana });
  return { almacen, documento, boton, ventana, control };
}

test('temaValido: solo acepta light o dark', () => {
  assert.equal(temaValido('light'), 'light');
  assert.equal(temaValido('dark'), 'dark');
  for (const otro of ['oscuro', 'DARK', '', null, undefined, 1]) {
    assert.equal(temaValido(otro), null, String(otro));
  }
});

test('resolverTema: la elección guardada manda sobre el sistema', () => {
  assert.equal(resolverTema('light', true), 'light');
  assert.equal(resolverTema('dark', false), 'dark');
});

test('resolverTema: sin elección válida, sigue al sistema', () => {
  assert.equal(resolverTema(null, true), 'dark');
  assert.equal(resolverTema(null, false), 'light');
  assert.equal(resolverTema('morado', true), 'dark');
  assert.equal(resolverTema(undefined, undefined), 'light');
});

test('siguienteTema alterna', () => {
  assert.equal(siguienteTema('light'), 'dark');
  assert.equal(siguienteTema('dark'), 'light');
});

test('leer y guardar: solo la preferencia, con su clave fuera de «peh.»', () => {
  const almacen = new AlmacenFalso();
  assert.equal(leerTemaGuardado(almacen), null);
  assert.equal(guardarTema('dark', almacen), true);
  assert.deepEqual([...almacen.datos], [[CLAVE_TEMA, 'dark']]);
  assert.ok(!CLAVE_TEMA.startsWith('peh.'));
  assert.equal(leerTemaGuardado(almacen), 'dark');
  assert.throws(() => guardarTema('azul', almacen), /desconocido/);
});

test('leer y guardar: si localStorage falla, no rompe y sigue al sistema', () => {
  const roto = new AlmacenFalso({}, { falla: true });
  assert.equal(leerTemaGuardado(roto), null);
  assert.equal(guardarTema('dark', roto), false);
  assert.equal(leerTemaGuardado(undefined), null);
  assert.equal(leerTemaGuardado(new AlmacenFalso({ [CLAVE_TEMA]: 'violeta' })), null);
});

test('interruptor: sin elección, arranca con el tema del sistema', () => {
  const claro = montar({ prefiereOscuro: false });
  assert.equal(claro.documento.documentElement.dataset.theme, 'light');
  assert.equal(claro.boton.atributos['aria-pressed'], 'false');

  const oscuro = montar({ prefiereOscuro: true });
  assert.equal(oscuro.documento.documentElement.dataset.theme, 'dark');
  assert.equal(oscuro.boton.atributos['aria-pressed'], 'true');
  assert.equal(oscuro.documento.meta.content, COLOR_BARRA.dark);
});

test('interruptor: la elección guardada gana al sistema', () => {
  const { documento, boton } = montar({ guardado: 'light', prefiereOscuro: true });
  assert.equal(documento.documentElement.dataset.theme, 'light');
  assert.equal(boton.atributos['aria-pressed'], 'false');
});

test('interruptor: cada clic alterna, guarda y actualiza aria-pressed y la barra', () => {
  const { documento, boton, almacen, control } = montar();
  boton.click();
  assert.equal(control.temaActual(), 'dark');
  assert.equal(documento.documentElement.dataset.theme, 'dark');
  assert.equal(boton.atributos['aria-pressed'], 'true');
  assert.equal(almacen.getItem(CLAVE_TEMA), 'dark');
  assert.equal(documento.meta.content, COLOR_BARRA.dark);

  boton.click();
  assert.equal(documento.documentElement.dataset.theme, 'light');
  assert.equal(boton.atributos['aria-pressed'], 'false');
  assert.equal(almacen.getItem(CLAVE_TEMA), 'light');
  assert.equal(documento.meta.content, COLOR_BARRA.light);
});

test('interruptor: sin elección propia, sigue los cambios del sistema en vivo', () => {
  const { documento, boton, ventana } = montar({ prefiereOscuro: false });
  ventana.consulta.cambiar(true);
  assert.equal(documento.documentElement.dataset.theme, 'dark');
  assert.equal(boton.atributos['aria-pressed'], 'true');
});

test('interruptor: con elección propia, ignora los cambios del sistema', () => {
  const { documento, boton, ventana } = montar({ prefiereOscuro: false });
  boton.click(); // elige oscuro
  boton.click(); // y vuelve a claro: queda guardado «light»
  ventana.consulta.cambiar(true);
  assert.equal(documento.documentElement.dataset.theme, 'light');
});

test('interruptor: funciona aunque localStorage falle (no recuerda, pero alterna)', () => {
  const { documento, boton } = montar({ falla: true, prefiereOscuro: true });
  assert.equal(documento.documentElement.dataset.theme, 'dark');
  boton.click();
  assert.equal(documento.documentElement.dataset.theme, 'light');
});

// js/tema-inicial.js es un script clásico: se corre en un contexto aislado.
const CODIGO_INICIAL = readFileSync(new URL('../js/tema-inicial.js', import.meta.url), 'utf8');

function correrInicial({ guardado = null, prefiereOscuro = false, falla = false }) {
  const documentElement = { dataset: {} };
  vm.runInNewContext(CODIGO_INICIAL, {
    localStorage: new AlmacenFalso(guardado ? { [CLAVE_TEMA]: guardado } : {}, { falla }),
    matchMedia: () => ({ matches: prefiereOscuro }),
    document: { documentElement },
  });
  return documentElement.dataset.theme;
}

test('tema-inicial: usa la misma clave y la misma regla que tema.js', () => {
  assert.ok(CODIGO_INICIAL.includes(`'${CLAVE_TEMA}'`));
  assert.equal(correrInicial({ guardado: 'dark' }), 'dark');
  assert.equal(correrInicial({ guardado: 'light', prefiereOscuro: true }), 'light');
  assert.equal(correrInicial({ prefiereOscuro: true }), 'dark');
  assert.equal(correrInicial({ prefiereOscuro: false }), 'light');
  assert.equal(correrInicial({ guardado: 'violeta', prefiereOscuro: true }), 'dark');
});

test('tema-inicial: sin localStorage, sigue al sistema sin lanzar', () => {
  assert.equal(correrInicial({ falla: true, prefiereOscuro: true }), 'dark');
});
