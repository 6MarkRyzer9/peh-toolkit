// Pruebas de las fechas con la hora local y su desfase (punto 2.6 b del
// cliente). No dependen de la zona horaria del computador que las corre:
// los casos fijos indican el desfase, y el resto se compara con el reloj
// del propio computador.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechaHoraLocal, diaLocal, compararFechas } from '../js/fechas.js';

// AAAA-MM-DDTHH:MM:SS±HH:MM
const FORMATO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;

// 01:30 del 25 de noviembre en UTC: en Chile todavía es el 24, a las 22:30.
const INSTANTE = new Date('2026-11-25T01:30:00Z');

test('escribe la hora local con su desfase, como el ejemplo del cliente', () => {
  assert.equal(fechaHoraLocal(new Date('2026-12-01T13:15:30Z'), -180), '2026-12-01T10:15:30-03:00');
});

test('una sesión de noche en Chile queda en su día, no en el siguiente', () => {
  assert.equal(fechaHoraLocal(INSTANTE, -180), '2026-11-24T22:30:00-03:00');
  assert.equal(diaLocal(INSTANTE, -180), '2026-11-24');
});

test('sirve con cualquier desfase: invierno en Chile, UTC, positivo y con media hora', () => {
  assert.equal(fechaHoraLocal(new Date('2026-07-15T16:00:00Z'), -240), '2026-07-15T12:00:00-04:00');
  assert.equal(fechaHoraLocal(INSTANTE, 0), '2026-11-25T01:30:00+00:00');
  assert.equal(fechaHoraLocal(INSTANTE, 330), '2026-11-25T07:00:00+05:30');
  assert.equal(fechaHoraLocal(INSTANTE, -210), '2026-11-24T22:00:00-03:30');
});

test('la fecha escrita es el mismo instante, al segundo', () => {
  const conMilisegundos = new Date('2026-11-25T01:30:00.999Z');
  for (const desfase of [-240, -180, 0, 330, 840]) {
    assert.equal(Date.parse(fechaHoraLocal(conMilisegundos, desfase)), INSTANTE.getTime());
  }
});

test('sin desfase indicado usa la zona horaria del dispositivo', () => {
  const ahora = new Date();
  const escrita = fechaHoraLocal(ahora);

  assert.match(escrita, FORMATO);
  // La hora y el día escritos son los que marca el reloj del dispositivo...
  assert.equal(Number(escrita.slice(11, 13)), ahora.getHours());
  assert.equal(Number(escrita.slice(8, 10)), ahora.getDate());
  assert.equal(diaLocal(ahora), escrita.slice(0, 10));
  // ...y corresponden al mismo instante.
  assert.equal(Date.parse(escrita), Math.floor(ahora.getTime() / 1000) * 1000);
  // Sin argumentos, es la fecha de este momento.
  assert.ok(Math.abs(Date.parse(fechaHoraLocal()) - Date.now()) < 2000);
});

test('el día local es el mismo para una fecha vieja con «Z» y una nueva con desfase', () => {
  // Las dos son el mismo instante, escrito de dos formas.
  const vieja = '2026-11-25T01:30:00.000Z';
  const nueva = '2026-11-24T22:30:00-03:00';

  assert.equal(diaLocal(vieja, -180), '2026-11-24');
  assert.equal(diaLocal(nueva, -180), '2026-11-24');
  assert.equal(diaLocal(vieja), diaLocal(nueva));
  assert.equal(compararFechas(vieja, nueva), 0);
});

test('ordena por instante aunque se mezclen fechas con «Z» y con desfase', () => {
  const vieja = '2026-11-24T23:00:00.000Z'; // 20:00 en Chile
  const nueva = '2026-11-24T21:30:00-03:00'; // 00:30 del 25 en UTC
  const anterior = '2026-11-24T12:00:00.000Z';

  const masRecientesPrimero = [vieja, anterior, nueva].sort((a, b) => compararFechas(b, a));
  assert.deepEqual(masRecientesPrimero, [nueva, vieja, anterior]);

  // Contraste: comparando el texto, como antes, la vieja quedaba primero.
  assert.deepEqual([vieja, anterior, nueva].sort().reverse(), [vieja, nueva, anterior]);
});
