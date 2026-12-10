// Pruebas del código del evaluado generado solo (node --test, sin dependencias).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarCodigo, ALFABETO_CODIGO, LARGO_CODIGO } from '../js/codigo.js';

// Azar falso: entrega los índices dados, en orden y en ciclo, para saber de
// antemano qué código va a salir.
function azarFijo(...indices) {
  let siguiente = 0;
  return (n) => {
    const indice = indices[siguiente % indices.length];
    siguiente += 1;
    assert.ok(indice < n, 'el azar debe dar un índice dentro del alfabeto');
    return indice;
  };
}

test('el alfabeto tiene 30 símbolos, sin I, L, O, U, 0 ni 1 (punto 2.4)', () => {
  assert.equal(ALFABETO_CODIGO.length, 30);
  assert.equal(new Set(ALFABETO_CODIGO).size, 30, 'ningún símbolo se repite');
  for (const ambiguo of 'ILOU01') {
    assert.ok(!ALFABETO_CODIGO.includes(ambiguo), `no debe incluir ${ambiguo}`);
  }
  assert.equal(ALFABETO_CODIGO.length ** LARGO_CODIGO, 810_000);
});

test('genera códigos de 4 caracteres, todos del alfabeto', () => {
  const formato = new RegExp(`^[${ALFABETO_CODIGO}]{${LARGO_CODIGO}}$`);
  for (let i = 0; i < 1000; i += 1) {
    assert.match(generarCodigo(), formato);
  }
});

test('cada símbolo sale del azar: el índice elige la letra o el número', () => {
  assert.equal(generarCodigo([], azarFijo(0, 9, 22, 29)), 'AK29');
});

test('cualquier símbolo puede salir en cualquier posición', () => {
  // Con 3.000 códigos, la probabilidad de que falte un símbolo por puro azar
  // es menor que 1 en 10⁴⁰: si falta, es un error del generador.
  const vistos = Array.from({ length: LARGO_CODIGO }, () => new Set());
  for (let i = 0; i < 3000; i += 1) {
    [...generarCodigo()].forEach((simbolo, posicion) => vistos[posicion].add(simbolo));
  }
  for (const simbolos of vistos) {
    assert.equal(simbolos.size, ALFABETO_CODIGO.length);
  }
});

test('nunca repite un código ya guardado en el dispositivo', () => {
  // El primer intento da AAAA, que ya está usado; el segundo, BBBB.
  const azar = azarFijo(0, 0, 0, 0, 1, 1, 1, 1);
  assert.equal(generarCodigo(new Set(['AAAA', 'K7PX']), azar), 'BBBB');
});

test('compara con los usados sin distinguir mayúsculas', () => {
  const azar = azarFijo(0, 0, 0, 0, 1, 1, 1, 1);
  assert.equal(generarCodigo(['aaaa'], azar), 'BBBB');
});

test('1.000 códigos seguidos, sin ninguno repetido', () => {
  // Sin la revisión de los usados, esta prueba fallaría cerca de la mitad de
  // las veces (paradoja del cumpleaños: 1.000 de 810.000 da un 46 %).
  const usados = new Set();
  for (let i = 0; i < 1000; i += 1) {
    const codigo = generarCodigo(usados);
    assert.ok(!usados.has(codigo), `${codigo} se repitió`);
    usados.add(codigo);
  }
});

test('si no queda ningún código libre, avisa en vez de seguir para siempre', () => {
  assert.throws(() => generarCodigo(['AAAA'], () => 0), /código libre/);
});
