// Pruebas de integración: recorren historias de usuario completas con los
// módulos reales trabajando juntos (almacén, motor, catálogo de
// justificaciones y exportación), en el mismo orden en que los usa la pantalla
// de sesión, pero sin el DOM. Lo único falso es el almacenamiento, porque
// Node no tiene localStorage; los datos del catálogo son los reales de
// data/justificaciones.json.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  usarAlmacenamiento,
  crearSesion,
  obtenerSesionActiva,
  guardarMarca,
  guardarJustificacion,
  guardarNoEvaluable,
  causaNoEvaluable,
  cerrarSesion,
  listarSesiones,
  filtrarHistorial,
} from '../js/almacen.js';
import { calcularVeredicto } from '../js/motor.js';
import { validarJustificaciones, textoJustificacion } from '../js/banco.js';
import { prepararExportacion, COLUMNAS_CSV } from '../js/exportar.js';

// Almacenamiento en memoria con la interfaz de localStorage.
class AlmacenamientoEnMemoria {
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

const revision = validarJustificaciones(
  JSON.parse(readFileSync(new URL('../data/justificaciones.json', import.meta.url), 'utf8')),
);
const CATALOGO = revision.catalogo;

let almacenamiento;
beforeEach(() => {
  almacenamiento = new AlmacenamientoEnMemoria();
  usarAlmacenamiento(almacenamiento);
});

// Cierra como lo hace la pantalla de sesión: el motor calcula el veredicto
// con las marcas guardadas y el almacén lo registra.
function cerrarConVeredicto(idSesion) {
  const sesion = listarSesiones().find((s) => s.id === idSesion);
  const veredicto = calcularVeredicto(sesion.marcas);
  return cerrarSesion(idSesion, { peh: veredicto.peh, criteriosFallidos: veredicto.fallidos });
}

// Lee la fila de una sesión del CSV como objeto { columna: valor }.
function filaCsv(csv, indice = 0) {
  const [, ...filas] = csv.slice(1).split('\r\n'); // sin BOM ni encabezado
  const valores = filas[indice].split(';');
  return Object.fromEntries(COLUMNAS_CSV.map((columna, i) => [columna, valores[i]]));
}

test('el catálogo real se carga sin errores (lo usan las pruebas siguientes)', () => {
  assert.equal(revision.ok, true, revision.errores.join(' '));
});

test('HU-04 y HU-05: una defensa con C3 en 0 se cierra, se diagnostica y se exporta', () => {
  // Crear la sesión (RF-01) y marcar los cuatro criterios (RF-04).
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'T8SG' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 1);
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I01', CATALOGO.version); // causa opcional (punto 2.1)
  guardarMarca(id, 'C4', 1);

  // Recargar la página no pierde nada (RNF-08): se vuelve a leer del almacenamiento.
  const recargada = obtenerSesionActiva();
  assert.deepEqual(recargada.marcas, { C1: 1, C2: 1, C3: 0, C4: 1 });

  // Cerrar: el motor aplica la regla conjuntiva y el almacén la deja inmutable.
  const cerrada = cerrarConVeredicto(id);
  assert.equal(cerrada.estado, 'cerrada');
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C3']); // «Falló: C3» (HU-04)
  assert.notEqual(textoJustificacion(CATALOGO, 'C3-I01'), 'C3-I01'); // la causa tiene texto
  assert.equal(obtenerSesionActiva(), null);

  // Historial (RF-10): la sesión aparece al filtrar por su código.
  const historial = filtrarHistorial(listarSesiones(), { codigo: 't8' });
  assert.deepEqual(
    historial.map((s) => s.id),
    [id],
  );

  // Exportar a CSV (HU-05): una fila con código, marcas, veredicto, fallidos y causa.
  const csv = prepararExportacion('csv', historial, 'peh-sesiones');
  const fila = filaCsv(csv.contenido);
  assert.equal(fila.codigo_evaluado, 'T8SG');
  assert.deepEqual([fila.c1, fila.c2, fila.c3, fila.c4, fila.peh], ['1', '1', '0', '1', '0']);
  assert.equal(fila.criterios_fallidos, 'C3');
  assert.equal(fila.justificaciones, 'C3-I01');
  assert.equal(fila.version_catalogo, String(CATALOGO.version));
  assert.match(fila.fecha_cierre, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);

  // El JSON trae lo mismo.
  const [registro] = JSON.parse(prepararExportacion('json', historial, 'peh').contenido);
  assert.equal(registro.peh, 0);
  assert.deepEqual(registro.justificaciones, ['C3-I01']);
});

test('flujo de error (RN3): un criterio «no evaluable» impide cerrar hasta reinterrogar', () => {
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'K4PX' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 1);
  guardarMarca(id, 'C4', 1);
  const [primeraCausa] = CATALOGO.criterios.C3.noEvaluable;
  guardarNoEvaluable(id, 'C3', primeraCausa.codigo, CATALOGO.version);

  // El veredicto queda pendiente: «sin evaluar» no es 0.
  const pendiente = calcularVeredicto(obtenerSesionActiva().marcas);
  assert.equal(pendiente.completo, false);
  assert.deepEqual(pendiente.faltan, ['C3']);
  assert.equal(pendiente.peh, null);

  // El almacén rechaza el cierre y la sesión sigue abierta, con su causa.
  assert.throws(
    () => cerrarSesion(id, { peh: 0, criteriosFallidos: ['C3'] }),
    /falta evaluar algún criterio \(RN3\)/,
  );
  const sigueAbierta = obtenerSesionActiva();
  assert.equal(sigueAbierta.estado, 'abierta');
  assert.equal(causaNoEvaluable(sigueAbierta, 'C3'), primeraCausa.codigo);

  // Se reinterroga y se marca 1: la marca reemplaza la causa y ya se puede cerrar.
  guardarMarca(id, 'C3', 1);
  const cerrada = cerrarConVeredicto(id);
  assert.equal(cerrada.peh, 1);
  assert.deepEqual(cerrada.criteriosFallidos, []);

  // La exportación no lleva la causa de «no evaluable».
  const fila = filaCsv(prepararExportacion('csv', [cerrada], 'peh').contenido);
  assert.equal(fila.justificaciones, '');
  assert.equal(fila.peh, '1');
});

test('flujo de error (RN4): una sesión cerrada no cambia aunque se intente marcar', () => {
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'R2D9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  cerrarConVeredicto(id);
  const antes = almacenamiento.getItem('peh.sesiones');

  assert.throws(() => guardarMarca(id, 'C2', 0), /cerrada|RN4/);
  assert.throws(() => cerrarConVeredicto(id), /RN4/);
  assert.equal(almacenamiento.getItem('peh.sesiones'), antes, 'el registro guardado no cambia');
});
