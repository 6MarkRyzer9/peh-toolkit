// fechas.js — fechas en ISO 8601 con la hora local y su desfase, como
// 2026-12-01T10:15:30-03:00 (punto 2.6 b del cliente). Se lee la hora que
// vio quien evaluaba y, a la vez, queda el instante exacto, aunque se
// crucen dispositivos o cambios de horario.
// Funciones puras, sin DOM, para probarlas con node --test.

const MS_POR_MINUTO = 60_000;

function dosDigitos(numero) {
  return String(numero).padStart(2, '0');
}

// Desfase del dispositivo en ese instante, en minutos. En Chile continental
// es -180 en verano y -240 en invierno. getTimezoneOffset lo entrega con el
// signo al revés.
function desfaseDelDispositivo(fecha) {
  return -fecha.getTimezoneOffset();
}

// Escribe un instante como hora local con su desfase, al segundo. El desfase
// (en minutos) se indica solo en las pruebas; si no, se usa el del
// dispositivo en ese instante, que ya considera el cambio de horario.
export function fechaHoraLocal(fecha = new Date(), desfase = desfaseDelDispositivo(fecha)) {
  // Se corre el instante según el desfase y se leen sus partes en UTC. Así
  // el resultado no depende de la zona horaria de quien corre el código.
  const local = new Date(fecha.getTime() + desfase * MS_POR_MINUTO);
  const dia = [local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()]
    .map(dosDigitos)
    .join('-');
  const hora = [local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds()]
    .map(dosDigitos)
    .join(':');
  const signo = desfase < 0 ? '-' : '+';
  const minutos = Math.abs(desfase);
  const zona = `${signo}${dosDigitos(Math.floor(minutos / 60))}:${dosDigitos(minutos % 60)}`;
  return `${dia}T${hora}${zona}`;
}

// Día local (AAAA-MM-DD) de una fecha guardada, tenga «Z» (las sesiones
// anteriores a este cambio) o desfase. Lo usan los filtros del historial y
// el nombre de los archivos exportados, para que coincida con la fecha que
// se ve en pantalla.
export function diaLocal(valor = new Date(), desfase) {
  return fechaHoraLocal(new Date(valor), desfase).slice(0, 10);
}

// Compara dos fechas guardadas por el instante que representan, para
// ordenar. Como texto no sirve, porque conviven fechas con «Z» y con
// desfase: 2026-11-24T23:00:00.000Z es anterior a 2026-11-24T21:30:00-03:00.
export function compararFechas(a, b) {
  return Date.parse(a) - Date.parse(b);
}
