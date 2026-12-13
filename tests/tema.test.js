// Pruebas del modo claro / oscuro (js/tema.js y js/tema-inicial.js), con un
// DOM, un localStorage y un matchMedia falsos: sin navegador.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  CLAVE_TEMA,
  COLOR_BARRA,
  TEXTO_BOTON,
  etiquetaBoton,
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

// El botón trae aria-pressed para comprobar que se quita: con una etiqueta
// que cambia, la guía de ARIA pide un botón de acción, no un interruptor.
function botonFalso() {
  const texto = { textContent: 'Modo oscuro' };
  return {
    texto,
    atributos: { 'aria-pressed': 'false' },
    oyentes: {},
    querySelector: (selector) => (selector === '.texto-tema' ? texto : null),
    setAttribute(nombre, valor) { this.atributos[nombre] = valor; },
    removeAttribute(nombre) { delete this.atributos[nombre]; },
    addEventListener(tipo, fn) { this.oyentes[tipo] = fn; },
    click() { this.oyentes.click(); },
  };
}

// Lo que ve y oye quien usa el botón.
function rotulo(boton) {
  return { visible: boton.texto.textContent, accesible: boton.atributos['aria-label'] };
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

test('botón: dice la acción, y su nombre accesible contiene el texto visible', () => {
  assert.deepEqual(TEXTO_BOTON, { light: 'Modo oscuro', dark: 'Modo claro' });
  assert.equal(etiquetaBoton('light'), 'Cambiar a modo oscuro');
  assert.equal(etiquetaBoton('dark'), 'Cambiar a modo claro');
  for (const tema of ['light', 'dark']) {
    // WCAG 2.5.3: quien dicta «Modo claro» debe poder activarlo por voz.
    assert.ok(etiquetaBoton(tema).toLowerCase().includes(TEXTO_BOTON[tema].toLowerCase()));
  }
});

test('interruptor: sin elección, arranca con el tema del sistema y su rótulo', () => {
  const claro = montar({ prefiereOscuro: false });
  assert.equal(claro.documento.documentElement.dataset.theme, 'light');
  assert.deepEqual(rotulo(claro.boton), { visible: 'Modo oscuro', accesible: 'Cambiar a modo oscuro' });

  const oscuro = montar({ prefiereOscuro: true });
  assert.equal(oscuro.documento.documentElement.dataset.theme, 'dark');
  assert.deepEqual(rotulo(oscuro.boton), { visible: 'Modo claro', accesible: 'Cambiar a modo claro' });
  assert.equal(oscuro.documento.meta.content, COLOR_BARRA.dark);
});

test('botón: no queda aria-pressed, porque su etiqueta cambia', () => {
  const { boton } = montar({ prefiereOscuro: true });
  assert.equal('aria-pressed' in boton.atributos, false);
  boton.click();
  assert.equal('aria-pressed' in boton.atributos, false);
});

test('interruptor: la elección guardada gana al sistema', () => {
  const { documento, boton } = montar({ guardado: 'light', prefiereOscuro: true });
  assert.equal(documento.documentElement.dataset.theme, 'light');
  assert.equal(rotulo(boton).visible, 'Modo oscuro');
});

test('interruptor: cada clic alterna el tema, el rótulo «Modo claro» / «Modo oscuro», lo guardado y la barra', () => {
  const { documento, boton, almacen, control } = montar();
  assert.equal(rotulo(boton).visible, 'Modo oscuro');
  boton.click();
  assert.equal(control.temaActual(), 'dark');
  assert.equal(documento.documentElement.dataset.theme, 'dark');
  assert.deepEqual(rotulo(boton), { visible: 'Modo claro', accesible: 'Cambiar a modo claro' });
  assert.equal(almacen.getItem(CLAVE_TEMA), 'dark');
  assert.equal(documento.meta.content, COLOR_BARRA.dark);

  boton.click();
  assert.equal(documento.documentElement.dataset.theme, 'light');
  assert.deepEqual(rotulo(boton), { visible: 'Modo oscuro', accesible: 'Cambiar a modo oscuro' });
  assert.equal(almacen.getItem(CLAVE_TEMA), 'light');
  assert.equal(documento.meta.content, COLOR_BARRA.light);
});

test('interruptor: sin elección propia, sigue los cambios del sistema en vivo', () => {
  const { documento, boton, ventana } = montar({ prefiereOscuro: false });
  ventana.consulta.cambiar(true);
  assert.equal(documento.documentElement.dataset.theme, 'dark');
  assert.equal(rotulo(boton).visible, 'Modo claro');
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
