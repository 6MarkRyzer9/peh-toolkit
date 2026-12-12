// Pruebas del módulo de almacenamiento (node --test, sin dependencias).
// Se usa un almacenamiento falso en memoria porque Node no tiene localStorage.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { calcularVeredicto } from '../js/motor.js';
import {
  usarAlmacenamiento,
  crearSesion,
  obtenerSesionActiva,
  guardarMarca,
  guardarJustificacion,
  guardarNoEvaluable,
  causaNoEvaluable,
  cerrarSesion,
  pausarSesion,
  retomarSesion,
  descartarSesion,
  listarSesiones,
  listarRetomables,
  codigosUsados,
  filtrarHistorial,
  guardarBancoImportado,
  ErrorAlmacenamiento,
} from '../js/almacen.js';

// Imita la interfaz de localStorage que usa almacen.js.
class AlmacenamientoFalso {
  constructor() {
    this.datos = new Map();
  }
  getItem(clave) {
    return this.datos.has(clave) ? this.datos.get(clave) : null;
  }
  setItem(clave, valor) {
    this.datos.set(clave, String(valor));
  }
  removeItem(clave) {
    this.datos.delete(clave);
  }
}

beforeEach(() => {
  usarAlmacenamiento(new AlmacenamientoFalso());
});

test('crearSesion guarda la sesión abierta, activa, sin evaluar y sin causas', () => {
  const sesion = crearSesion({ contexto: 'catedra', codigoEvaluado: 'a7k2' });

  assert.equal(sesion.estado, 'abierta');
  assert.equal(sesion.codigoEvaluado, 'A7K2'); // se normaliza a mayúsculas
  assert.deepEqual(sesion.marcas, { C1: null, C2: null, C3: null, C4: null });
  assert.deepEqual(sesion.justificaciones, { C1: null, C2: null, C3: null, C4: null });
  assert.equal(sesion.versionCatalogo, null);
  assert.equal(sesion.peh, null);
  assert.equal(obtenerSesionActiva().id, sesion.id);
  assert.equal(listarSesiones().length, 1);
});

test('crearSesion rechaza contexto o código inválidos', () => {
  assert.throws(() => crearSesion({ contexto: 'oficina', codigoEvaluado: 'A7K2' }), /Contexto/);
  assert.throws(() => crearSesion({ contexto: 'aula', codigoEvaluado: 'ab' }), /Código/);
  assert.throws(() => crearSesion({ contexto: 'aula', codigoEvaluado: 'con espacio' }), /Código/);
});

// Valores límite de RN5: el código tiene de 3 a 12 letras y números.
// Particiones: muy corto (2), los dos bordes válidos (3 y 12), muy largo (13),
// y caracteres que no son letras ni números (un RUT, un correo, una tilde).
test('el código acepta de 3 a 12 letras y números: valores límite y particiones (RN5)', () => {
  for (const valido of ['A7K', 'A7K2B9C3D4E5', '  t8s  ']) {
    assert.equal(crearSesion({ contexto: 'aula', codigoEvaluado: valido }).estado, 'abierta');
  }
  for (const invalido of ['A7', 'A7K2B9C3D4E5F', '12.345.678-5', 'ana@uah.cl', 'ÑANDÚ', '', 42]) {
    assert.throws(
      () => crearSesion({ contexto: 'aula', codigoEvaluado: invalido }),
      /Código inválido/,
      `debería rechazar ${JSON.stringify(invalido)}`,
    );
  }
});

test('guardarMarca persiste: la marca sigue ahí al volver a leer (RNF-08)', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });

  guardarMarca(id, 'C2', 0);
  guardarMarca(id, 'C4', 1);

  // Simula una recarga: se vuelve a leer todo desde el almacenamiento.
  const recargada = obtenerSesionActiva();
  assert.deepEqual(recargada.marcas, { C1: null, C2: 0, C3: null, C4: 1 });
});

test('guardarMarca permite corregir una marca mientras la sesión está abierta (RF-05)', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });

  guardarMarca(id, 'C1', 0);
  const corregida = guardarMarca(id, 'C1', 1);

  assert.equal(corregida.marcas.C1, 1);
});

test('guardarMarca rechaza criterios o valores inválidos', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });

  assert.throws(() => guardarMarca(id, 'C5', 1), /Criterio inválido/);
  assert.throws(() => guardarMarca(id, 'C1', 2), /Valor inválido/);
  assert.throws(() => guardarMarca('no-existe', 'C1', 1), /No existe/);
});

test('cerrarSesion guarda veredicto y fecha, y la sesión deja de estar activa', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const criterio of ['C1', 'C2', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  guardarMarca(id, 'C3', 0);

  const cerrada = cerrarSesion(id, { peh: 0, criteriosFallidos: ['C3'] });

  assert.equal(cerrada.estado, 'cerrada');
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C3']);
  assert.ok(cerrada.fechaCierre);
  assert.equal(obtenerSesionActiva(), null);
});

test('las fechas se guardan con la hora local y su desfase (punto 2.6 b)', () => {
  const formato = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;
  const antes = Date.now();

  const { id, fechaInicio } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  const { fechaCierre } = cerrarSesion(id, { peh: 1, criteriosFallidos: [] });
  const { importadoEl } = guardarBancoImportado({ preguntas: [], nombreArchivo: 'banco.json' });

  for (const fecha of [fechaInicio, fechaCierre, importadoEl]) {
    assert.match(fecha, formato);
    // Es el momento en que se guardó, al segundo.
    assert.ok(Date.parse(fecha) >= antes - 1000 && Date.parse(fecha) <= Date.now());
  }
});

test('cerrarSesion exige los cuatro criterios con valor (RN3)', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  guardarMarca(id, 'C1', 1);

  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), /RN3/);
});

test('una sesión cerrada es inmutable (RN4)', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  cerrarSesion(id, { peh: 1, criteriosFallidos: [] });

  assert.throws(() => guardarMarca(id, 'C1', 0), /RN4/);
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), /RN4/);
  assert.throws(() => descartarSesion(id), /RN4/);
});

test('un doble toque al cerrar deja un solo registro, sin cambios (punto 2.6 a)', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const criterio of ['C1', 'C2', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  guardarMarca(id, 'C3', 0);
  const primera = cerrarSesion(id, { peh: 0, criteriosFallidos: ['C3'] });

  // El segundo cierre (con otros datos, para notar cualquier cambio) se rechaza.
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), /RN4/);

  const registros = listarSesiones().filter((sesion) => sesion.id === id);
  assert.equal(registros.length, 1);
  assert.equal(registros[0].peh, 0);
  assert.deepEqual(registros[0].criteriosFallidos, ['C3']);
  assert.equal(registros[0].fechaCierre, primera.fechaCierre);
});

test('pausarSesion conserva las marcas y la sesión deja de estar en curso', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  guardarMarca(id, 'C1', 1);

  const pausada = pausarSesion(id);

  assert.equal(pausada.estado, 'pausada');
  assert.equal(pausada.marcas.C1, 1);
  // Al recargar la app no se retoma sola: se vuelve a «Crear sesión».
  assert.equal(obtenerSesionActiva(), null);
});

test('retomarSesion reabre la sesión pausada y vuelve a estar en curso', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });
  guardarMarca(id, 'C2', 0);
  pausarSesion(id);

  const retomada = retomarSesion(id);

  assert.equal(retomada.estado, 'abierta');
  assert.equal(retomada.marcas.C2, 0);
  assert.equal(obtenerSesionActiva().id, id);
});

test('una sesión pausada no se marca ni se pausa de nuevo', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  pausarSesion(id);

  assert.throws(() => guardarMarca(id, 'C1', 1), /retómala/);
  assert.throws(() => pausarSesion(id), /abierta/);
});

// Punto 2.1, paso 7: toda sesión sin cerrar se puede retomar desde «Crear sesión».
test('listarRetomables trae las pausadas y las abiertas que no están en curso', () => {
  const pausada = crearSesion({ contexto: 'aula', codigoEvaluado: 'A7K2' });
  pausarSesion(pausada.id);
  const cerrada = crearSesion({ contexto: 'catedra', codigoEvaluado: 'B1Z9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(cerrada.id, criterio, 1);
  }
  cerrarSesion(cerrada.id, { peh: 1, criteriosFallidos: [] });
  // Dos sesiones creadas seguidas, como desde dos pestañas: la primera queda
  // abierta, pero ya no está en curso.
  crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });
  crearSesion({ contexto: 'aula', codigoEvaluado: 'ZZ99' });

  const codigos = listarRetomables().map((sesion) => sesion.codigoEvaluado);

  assert.deepEqual(codigos, ['A7K2', 'XK21']); // ni la cerrada ni la que está en curso
});

test('retomarSesion también deja en curso una abierta que no lo estaba', () => {
  const olvidada = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });
  guardarMarca(olvidada.id, 'C2', 1);
  const enCurso = crearSesion({ contexto: 'aula', codigoEvaluado: 'ZZ99' });

  const retomada = retomarSesion(olvidada.id);

  assert.equal(retomada.estado, 'abierta');
  assert.equal(retomada.marcas.C2, 1);
  assert.equal(obtenerSesionActiva().id, olvidada.id);
  // La otra no se pierde: ahora es ella la que se ofrece para retomar.
  assert.deepEqual(
    listarRetomables().map((sesion) => sesion.id),
    [enCurso.id],
  );
});

test('una sesión cerrada no se puede pausar ni retomar', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  cerrarSesion(id, { peh: 1, criteriosFallidos: [] });

  assert.throws(() => pausarSesion(id), /abierta/);
  assert.throws(() => retomarSesion(id), /cerrada/);
});

test('descartarSesion también elimina una sesión pausada', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  pausarSesion(id);

  descartarSesion(id);

  assert.equal(listarSesiones().length, 0);
});

test('descartarSesion elimina una sesión abierta y deja de estar activa', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });

  descartarSesion(id);

  assert.equal(obtenerSesionActiva(), null);
  assert.equal(listarSesiones().length, 0);
});

// Punto 2.4: el código generado no debe repetir ninguno de los guardados,
// esté la sesión abierta, en pausa o cerrada.
test('codigosUsados reúne los códigos de las sesiones abiertas, pausadas y cerradas', () => {
  const pausada = crearSesion({ contexto: 'aula', codigoEvaluado: 'a7k2' });
  pausarSesion(pausada.id);
  const cerrada = crearSesion({ contexto: 'catedra', codigoEvaluado: 'B1Z9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(cerrada.id, criterio, 1);
  }
  cerrarSesion(cerrada.id, { peh: 1, criteriosFallidos: [] });
  crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });

  assert.deepEqual([...codigosUsados()].sort(), ['A7K2', 'B1Z9', 'XK21']);
});

// Punto 2.1, paso 4: al marcar 0 se puede elegir, con un toque, una causa del
// catálogo de «incumplimiento demostrado». Es opcional.

test('guardarJustificacion guarda, cambia y quita la causa de un 0', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  guardarMarca(id, 'C3', 0);

  guardarJustificacion(id, 'C3', 'C3-I01', 1);
  // Simula una recarga: la causa sigue ahí (RNF-08).
  let recargada = obtenerSesionActiva();
  assert.equal(recargada.justificaciones.C3, 'C3-I01');
  assert.equal(recargada.versionCatalogo, 1);

  guardarJustificacion(id, 'C3', 'C3-I04', 1);
  assert.equal(obtenerSesionActiva().justificaciones.C3, 'C3-I04');

  guardarJustificacion(id, 'C3', null);
  recargada = obtenerSesionActiva();
  assert.equal(recargada.justificaciones.C3, null);
  assert.equal(recargada.marcas.C3, 0); // quitar la causa no cambia la marca
  assert.equal(recargada.versionCatalogo, null); // sin causas, la versión no aplica
});

test('marcar 1 después de un 0 borra su causa, y repetir el 0 la conserva', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  guardarMarca(id, 'C1', 0);
  guardarJustificacion(id, 'C1', 'C1-I02', 1);
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I01', 1);

  // Un segundo 0 (por ejemplo, Shift+1 dos veces) no borra la causa.
  assert.equal(guardarMarca(id, 'C1', 0).justificaciones.C1, 'C1-I02');

  const corregida = guardarMarca(id, 'C1', 1);
  assert.deepEqual(corregida.justificaciones, { C1: null, C2: null, C3: 'C3-I01', C4: null });
  assert.equal(corregida.versionCatalogo, 1); // C3 conserva la suya

  // Volver a marcar 0 no recupera la causa borrada.
  assert.equal(guardarMarca(id, 'C1', 0).justificaciones.C1, null);
  assert.equal(guardarMarca(id, 'C3', 1).versionCatalogo, null);
});

test('la causa es opcional y no bloquea el cierre; la elegida queda en el registro', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 0); // sin causa
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I05', 1);
  guardarMarca(id, 'C4', 1);

  const cerrada = cerrarSesion(id, { peh: 0, criteriosFallidos: ['C2', 'C3'] });

  assert.equal(cerrada.estado, 'cerrada');
  assert.deepEqual(cerrada.justificaciones, { C1: null, C2: null, C3: 'C3-I05', C4: null });
  assert.equal(cerrada.versionCatalogo, 1);
});

test('con la sesión cerrada, la causa no se cambia ni se quita (RN4)', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const criterio of ['C1', 'C2', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I01', 1);
  cerrarSesion(id, { peh: 0, criteriosFallidos: ['C3'] });

  assert.throws(() => guardarJustificacion(id, 'C3', 'C3-I02', 1), /RN4/);
  assert.throws(() => guardarJustificacion(id, 'C3', null), /RN4/);
  assert.equal(listarSesiones()[0].justificaciones.C3, 'C3-I01');
});

test('guardarJustificacion acepta solo una causa de incumplimiento del criterio, en un 0', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  guardarMarca(id, 'C3', 1);
  assert.throws(() => guardarJustificacion(id, 'C3', 'C3-I01', 1), /solo un 0/);
  assert.throws(() => guardarJustificacion(id, 'C4', 'C4-I01', 1), /solo un 0/); // sin evaluar

  guardarMarca(id, 'C3', 0);
  assert.throws(() => guardarJustificacion(id, 'C3', 'C2-I01', 1), /Causa inválida/);
  // Una causa de «no evaluable» no es un 0 (punto 2.1, tarea 8).
  assert.throws(() => guardarJustificacion(id, 'C3', 'C3-N05', 1), /Causa inválida/);
  assert.throws(() => guardarJustificacion(id, 'C3', 'C3-I01'), /versión/);
  assert.throws(() => guardarJustificacion(id, 'C5', 'C5-I01', 1), /Criterio inválido/);

  // Con la sesión en pausa, primero hay que retomarla.
  pausarSesion(id);
  assert.throws(() => guardarJustificacion(id, 'C3', 'C3-I01', 1), /retómala/);
  assert.equal(listarSesiones()[0].justificaciones.C3, null);
});

test('una sesión guardada antes de las justificaciones también acepta causas', () => {
  const falso = new AlmacenamientoFalso();
  const antigua = {
    id: 'antigua-1',
    codigoEvaluado: 'V1EJ',
    contexto: 'aula',
    estado: 'pausada',
    fechaInicio: '2026-11-20T15:00:00.000Z',
    fechaCierre: null,
    marcas: { C1: 0, C2: 0, C3: null, C4: null },
    peh: null,
    criteriosFallidos: [],
  };
  falso.setItem('peh.sesiones', JSON.stringify([antigua]));
  usarAlmacenamiento(falso);

  retomarSesion('antigua-1');
  guardarMarca('antigua-1', 'C1', 1); // sin el campo, corregir un 0 no falla
  const conCausa = guardarJustificacion('antigua-1', 'C2', 'C2-I03', 1);

  assert.deepEqual(conCausa.justificaciones, { C1: null, C2: 'C2-I03', C3: null, C4: null });
  assert.equal(conCausa.versionCatalogo, 1);
});

// Punto 2.1, pasos 1 a 3: «No evaluable» no es un 0. El criterio queda sin
// evaluar, con una causa de «evidencia insuficiente», y la sesión no se
// cierra hasta reinterrogar o derivar ese criterio.

test('«No evaluable» deja el criterio sin evaluar, guarda la causa y no deja cerrar (RN3)', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  for (const criterio of ['C1', 'C2', 'C4']) {
    guardarMarca(id, criterio, 1);
  }

  guardarNoEvaluable(id, 'C3', 'C3-N05', 1);
  // Simula una recarga: la causa sigue ahí (RNF-08).
  const recargada = obtenerSesionActiva();
  assert.equal(recargada.marcas.C3, null);
  assert.equal(recargada.justificaciones.C3, 'C3-N05');
  assert.equal(recargada.versionCatalogo, 1);
  assert.equal(causaNoEvaluable(recargada, 'C3'), 'C3-N05');

  // El motor no cambia: C3 cuenta como sin evaluar y no hay veredicto.
  const veredicto = calcularVeredicto(recargada.marcas);
  assert.equal(veredicto.peh, null);
  assert.deepEqual(veredicto.faltan, ['C3']);
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), /RN3/);
});

test('«No evaluable» deja sin marca un criterio que ya la tenía, y reemplaza su causa', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I01', 1);

  assert.equal(guardarNoEvaluable(id, 'C1', 'C1-N02', 1).marcas.C1, null);
  const sesion = guardarNoEvaluable(id, 'C3', 'C3-N01', 1);
  assert.deepEqual(sesion.marcas, { C1: null, C2: null, C3: null, C4: null });
  assert.deepEqual(sesion.justificaciones, { C1: 'C1-N02', C2: null, C3: 'C3-N01', C4: null });
  assert.equal(causaNoEvaluable(sesion, 'C3'), 'C3-N01');
});

test('marcar 1 o 0 después de reinterrogar reemplaza la causa de «no evaluable»', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'XK21' });
  guardarNoEvaluable(id, 'C2', 'C2-N01', 1);
  guardarNoEvaluable(id, 'C3', 'C3-N02', 1);

  let sesion = guardarMarca(id, 'C2', 1);
  assert.equal(sesion.justificaciones.C2, null);
  assert.equal(sesion.versionCatalogo, 1); // C3 conserva la suya

  // Un 0 tampoco la conserva: si corresponde, se elige una de incumplimiento.
  sesion = guardarMarca(id, 'C3', 0);
  assert.equal(sesion.justificaciones.C3, null);
  assert.equal(sesion.versionCatalogo, null); // sin causas, la versión no aplica
  assert.equal(guardarJustificacion(id, 'C3', 'C3-I07', 1).justificaciones.C3, 'C3-I07');
});

test('quitar la causa de «no evaluable» deja el criterio sin evaluar, sin tocar la de un 0', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  guardarNoEvaluable(id, 'C4', 'C4-N01', 1);
  guardarMarca(id, 'C2', 0);
  guardarJustificacion(id, 'C2', 'C2-I03', 1);

  // Dejarlo sin marca no cambia nada: ya estaba sin evaluar.
  assert.equal(guardarMarca(id, 'C4', null).justificaciones.C4, 'C4-N01');

  let sesion = guardarNoEvaluable(id, 'C4', null);
  assert.equal(sesion.marcas.C4, null);
  assert.equal(sesion.justificaciones.C4, null);
  assert.equal(causaNoEvaluable(sesion, 'C4'), null);

  // Con null, la causa de un 0 queda igual: no es de «no evaluable».
  sesion = guardarNoEvaluable(id, 'C2', null);
  assert.equal(sesion.marcas.C2, 0);
  assert.equal(sesion.justificaciones.C2, 'C2-I03');
  assert.equal(causaNoEvaluable(sesion, 'C2'), null);
});

test('guardarNoEvaluable acepta solo una causa de «no evaluable» del criterio, con la sesión abierta', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'B1Z9' });
  // Una causa de incumplimiento sí es un 0: va con guardarJustificacion.
  assert.throws(() => guardarNoEvaluable(id, 'C3', 'C3-I01', 1), /Causa inválida/);
  assert.throws(() => guardarNoEvaluable(id, 'C3', 'C2-N01', 1), /Causa inválida/);
  assert.throws(() => guardarNoEvaluable(id, 'C3', 'C3-N05'), /versión/);
  assert.throws(() => guardarNoEvaluable(id, 'C5', 'C5-N01', 1), /Criterio inválido/);

  // Con la sesión en pausa, primero hay que retomarla.
  pausarSesion(id);
  assert.throws(() => guardarNoEvaluable(id, 'C3', 'C3-N05', 1), /retómala/);
  assert.equal(listarSesiones()[0].justificaciones.C3, null);
});

test('una sesión cerrada no guarda causas de «no evaluable» ni acepta nuevas (RN4)', () => {
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
  guardarNoEvaluable(id, 'C3', 'C3-N05', 1);
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  const cerrada = cerrarSesion(id, { peh: 1, criteriosFallidos: [] });

  // Para cerrar, C3 se marcó, y esa marca reemplazó la causa.
  assert.deepEqual(cerrada.justificaciones, { C1: null, C2: null, C3: null, C4: null });
  assert.equal(cerrada.versionCatalogo, null);

  assert.throws(() => guardarNoEvaluable(id, 'C3', 'C3-N05', 1), /RN4/);
  assert.throws(() => guardarNoEvaluable(id, 'C3', null), /RN4/);
  assert.equal(listarSesiones()[0].marcas.C3, 1);
});

test('una sesión guardada antes de las justificaciones también puede quedar «no evaluable»', () => {
  const falso = new AlmacenamientoFalso();
  const antigua = {
    id: 'antigua-2',
    codigoEvaluado: 'V1EJ',
    contexto: 'catedra',
    estado: 'abierta',
    fechaInicio: '2026-11-20T15:00:00.000Z',
    fechaCierre: null,
    marcas: { C1: 1, C2: 1, C3: 0, C4: 1 },
    peh: null,
    criteriosFallidos: [],
  };
  falso.setItem('peh.sesiones', JSON.stringify([antigua]));
  usarAlmacenamiento(falso);

  assert.equal(causaNoEvaluable(listarSesiones()[0], 'C3'), null);
  const sesion = guardarNoEvaluable('antigua-2', 'C3', 'C3-N05', 1);
  assert.equal(sesion.marcas.C3, null);
  assert.deepEqual(sesion.justificaciones, { C1: null, C2: null, C3: 'C3-N05', C4: null });
  assert.equal(sesion.versionCatalogo, 1);
});

// Sesiones de ejemplo para los filtros del historial (RF-10).
// Mediodía UTC para que la fecha local coincida en cualquier zona horaria.
function sesionCerrada(codigo, contexto, fechaCierre, peh = 1) {
  return {
    id: `id-${codigo}-${fechaCierre}`,
    codigoEvaluado: codigo,
    contexto,
    estado: 'cerrada',
    fechaInicio: `${fechaCierre}T11:50:00.000Z`,
    fechaCierre: `${fechaCierre}T12:00:00.000Z`,
    marcas: { C1: 1, C2: 1, C3: peh, C4: 1 },
    peh,
    criteriosFallidos: peh === 1 ? [] : ['C3'],
  };
}

const HISTORIAL = [
  sesionCerrada('A7K2', 'catedra', '2026-11-10'),
  sesionCerrada('B1Z9', 'aula', '2026-11-12', 0),
  sesionCerrada('XK21', 'rrhh', '2026-11-14'),
  { ...sesionCerrada('ZZ99', 'aula', '2026-11-14'), estado: 'abierta' },
];

test('filtrarHistorial solo incluye sesiones cerradas', () => {
  const resultado = filtrarHistorial(HISTORIAL);
  assert.deepEqual(resultado.map((s) => s.codigoEvaluado), ['A7K2', 'B1Z9', 'XK21']);
});

test('filtrarHistorial por rango de fechas de cierre, inclusive', () => {
  const resultado = filtrarHistorial(HISTORIAL, { desde: '2026-11-12', hasta: '2026-11-14' });
  assert.deepEqual(resultado.map((s) => s.codigoEvaluado), ['B1Z9', 'XK21']);
});

test('filtrarHistorial por contexto exacto', () => {
  const resultado = filtrarHistorial(HISTORIAL, { contexto: 'aula' });
  assert.deepEqual(resultado.map((s) => s.codigoEvaluado), ['B1Z9']);
});

test('filtrarHistorial por código: contiene y sin distinguir mayúsculas', () => {
  const resultado = filtrarHistorial(HISTORIAL, { codigo: ' k2' });
  assert.deepEqual(resultado.map((s) => s.codigoEvaluado), ['A7K2', 'XK21']);
});

test('filtrarHistorial combina filtros', () => {
  const resultado = filtrarHistorial(HISTORIAL, {
    desde: '2026-11-11',
    contexto: 'rrhh',
    codigo: 'XK',
  });
  assert.deepEqual(resultado.map((s) => s.codigoEvaluado), ['XK21']);
});

test('datos corruptos en el almacenamiento no rompen la lectura', () => {
  const falso = new AlmacenamientoFalso();
  falso.setItem('peh.sesiones', '{esto no es JSON válido');
  usarAlmacenamiento(falso);

  assert.deepEqual(listarSesiones(), []);
  assert.equal(obtenerSesionActiva(), null);
});

// Almacenamiento lleno: rechaza las escrituras de las claves indicadas,
// igual que el navegador cuando se acaba el espacio (QuotaExceededError).
class AlmacenamientoLleno extends AlmacenamientoFalso {
  constructor() {
    super();
    this.clavesRechazadas = new Set();
  }
  setItem(clave, valor) {
    if (this.clavesRechazadas.has(clave)) {
      throw new DOMException('Cuota excedida', 'QuotaExceededError');
    }
    super.setItem(clave, valor);
  }
}

test('almacenamiento lleno al cerrar: avisa y la sesión sigue abierta con sus marcas (CU-07, 6a)', () => {
  const lleno = new AlmacenamientoLleno();
  usarAlmacenamiento(lleno);
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'L1EN' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }

  lleno.clavesRechazadas.add('peh.sesiones');
  assert.throws(() => cerrarSesion(id, { peh: 1, criteriosFallidos: [] }), ErrorAlmacenamiento);

  const sigue = obtenerSesionActiva();
  assert.equal(sigue.id, id);
  assert.equal(sigue.estado, 'abierta');
  assert.deepEqual(sigue.marcas, { C1: 1, C2: 1, C3: 1, C4: 1 });
});

test('almacenamiento lleno al marcar: la marca anterior queda intacta', () => {
  const lleno = new AlmacenamientoLleno();
  usarAlmacenamiento(lleno);
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'M4RK' });
  guardarMarca(id, 'C1', 1);

  lleno.clavesRechazadas.add('peh.sesiones');
  assert.throws(() => guardarMarca(id, 'C1', 0), ErrorAlmacenamiento);
  assert.equal(obtenerSesionActiva().marcas.C1, 1);
});

test('almacenamiento lleno al crear: no queda ninguna sesión a medias', () => {
  const lleno = new AlmacenamientoLleno();
  usarAlmacenamiento(lleno);
  lleno.clavesRechazadas.add('peh.sesiones');

  assert.throws(
    () => crearSesion({ contexto: 'catedra', codigoEvaluado: 'N0VA' }),
    ErrorAlmacenamiento,
  );
  assert.equal(obtenerSesionActiva(), null);
  assert.deepEqual(listarSesiones(), []);
  // La marca de «sesión en curso» también se deshizo.
  assert.equal(lleno.getItem('peh.sesionActiva'), null);
});

test('almacenamiento lleno al retomar: la sesión sigue en pausa y nada queda en curso', () => {
  const lleno = new AlmacenamientoLleno();
  usarAlmacenamiento(lleno);
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'P4US' });
  guardarMarca(id, 'C2', 0);
  pausarSesion(id);

  lleno.clavesRechazadas.add('peh.sesiones');
  assert.throws(() => retomarSesion(id), ErrorAlmacenamiento);
  assert.equal(obtenerSesionActiva(), null);
  assert.equal(lleno.getItem('peh.sesionActiva'), null);
  const [pausada] = listarSesiones();
  assert.equal(pausada.estado, 'pausada');
  assert.equal(pausada.marcas.C2, 0);
});
