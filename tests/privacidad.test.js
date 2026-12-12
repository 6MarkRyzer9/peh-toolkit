// Pruebas de la detección de datos personales (RN5) y de los valores límite
// del código del evaluado.
// Correr con: node --test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { detectarDatoPersonal, digitoVerificador } from '../js/privacidad.js';
import { usarAlmacenamiento, crearSesion } from '../js/almacen.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';
import { generarCodigo } from '../js/codigo.js';

beforeEach(() => {
  usarAlmacenamiento(new AlmacenamientoEnMemoria());
});

test('dígito verificador del RUT (módulo 11), incluidos los casos 0 y K', () => {
  assert.equal(digitoVerificador('12345678'), '5');
  assert.equal(digitoVerificador('11111111'), '1');
  assert.equal(digitoVerificador('10000013'), 'K');
  assert.equal(digitoVerificador('10000004'), '0');
});

// Partición «es un RUT»: con y sin puntos y guion, 7 u 8 dígitos, verificador K.
test('detecta RUT válidos en cualquier formato', () => {
  for (const rut of ['12.345.678-5', '12345678-5', '123456785', '1.000.001-7', '10000013K', '10000013-k']) {
    assert.equal(detectarDatoPersonal(rut), 'un RUT', rut);
  }
});

// Partición «se parece, pero no es»: verificador incorrecto. No se rechaza,
// para no bloquear códigos legítimos por parecido.
test('no confunde con un RUT un número con verificador incorrecto', () => {
  assert.equal(detectarDatoPersonal('123456789'), null);
  assert.equal(detectarDatoPersonal('12.345.678-9'), null);
});

test('detecta celulares y fijos chilenos, con o sin +56', () => {
  for (const telefono of ['912345678', '+56912345678', '56 9 1234 5678', '223456789']) {
    assert.equal(detectarDatoPersonal(telefono), 'un teléfono', telefono);
  }
});

// Valores límite del teléfono: 8 y 10 dígitos no son un número chileno.
test('teléfono: 8 o 10 dígitos no cuentan; un 9 inicial con 9 dígitos sí', () => {
  assert.equal(detectarDatoPersonal('91234567'), null); // 8
  assert.equal(detectarDatoPersonal('9123456780'), null); // 10
  assert.equal(detectarDatoPersonal('912345678'), 'un teléfono'); // 9
});

test('detecta correos', () => {
  assert.equal(detectarDatoPersonal('ana.perez@alumnos.uah.cl'), 'un correo');
});

test('los códigos anónimos normales no son datos personales', () => {
  for (const codigo of ['A7K2', 'T8SG', 'B9X1', 'GRUPO7', 'ABCDEF123456', '', null]) {
    assert.equal(detectarDatoPersonal(codigo), null, String(codigo));
  }
});

test('ningún código generado (4 caracteres) parece un dato personal', () => {
  const usados = new Set();
  for (let i = 0; i < 2000; i += 1) {
    const codigo = generarCodigo(usados);
    usados.add(codigo);
    assert.equal(detectarDatoPersonal(codigo), null, codigo);
  }
});

test('crearSesion rechaza un código que es un RUT o un teléfono (RN5)', () => {
  assert.throws(() => crearSesion({ contexto: 'aula', codigoEvaluado: '123456785' }), /parece un RUT/);
  assert.throws(() => crearSesion({ contexto: 'aula', codigoEvaluado: '912345678' }), /parece un teléfono/);
  assert.equal(crearSesion({ contexto: 'aula', codigoEvaluado: '123456789' }).codigoEvaluado, '123456789');
});

// RN5: código de 3 a 12 letras o números. Bordes: 2, 3, 12 y 13.
test('código: 2 caracteres se rechaza y 3 se acepta (borde inferior)', () => {
  assert.throws(() => crearSesion({ contexto: 'aula', codigoEvaluado: 'A7' }), /Código inválido/);
  assert.equal(crearSesion({ contexto: 'aula', codigoEvaluado: 'A7K' }).codigoEvaluado, 'A7K');
});

test('código: 12 caracteres se acepta y 13 se rechaza (borde superior)', () => {
  assert.equal(crearSesion({ contexto: 'rrhh', codigoEvaluado: 'ABCDEF123456' }).codigoEvaluado, 'ABCDEF123456');
  assert.throws(() => crearSesion({ contexto: 'rrhh', codigoEvaluado: 'ABCDEF1234567' }), /Código inválido/);
});
