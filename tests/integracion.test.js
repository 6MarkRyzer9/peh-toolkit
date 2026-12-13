// Pruebas de integración: recorren historias de usuario completas con los
// módulos reales trabajando juntos, en el orden en que los usan las
// pantallas: el almacén sobre el adaptador persistente (como con IndexedDB),
// los estados de la sesión, la fachada de evaluación con el motor, el
// catálogo real de justificaciones y la exportación. Lo único falso es el
// fondo de IndexedDB, porque Node no lo tiene; el de verdad se prueba en
// Chromium (scripts/verificar-navegador.py).

import { test } from 'node:test';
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
  listarSesiones,
  filtrarHistorial,
  confirmarGuardado,
} from '../js/almacen.js';
import { AlmacenamientoPersistente } from '../js/almacenamiento/persistente.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';
import { veredictoProvisional, cerrarEvaluacion } from '../js/servicio-evaluacion.js';
import { validarJustificaciones, textoJustificacion } from '../js/banco.js';
import { prepararExportacion, COLUMNAS_CSV } from '../js/exportar.js';

// Fondo asíncrono con la interfaz de FondoIndexedDB.
class FondoEnMemoria {
  constructor() {
    this.datos = new Map();
  }
  async leerTodo() {
    return new Map(this.datos);
  }
  async escribir(clave, valor) {
    this.datos.set(clave, valor);
  }
  async borrar(clave) {
    this.datos.delete(clave);
  }
}

// localStorage de la versión 1.0, con length y key() como el del navegador:
// la migración recorre las claves así.
class LocalStorageFalso extends AlmacenamientoEnMemoria {
  get length() {
    return this.datos.size;
  }
  key(indice) {
    return [...this.datos.keys()][indice] ?? null;
  }
}

const revision = validarJustificaciones(
  JSON.parse(readFileSync(new URL('../data/justificaciones.json', import.meta.url), 'utf8')),
);
const CATALOGO = revision.catalogo;

// Abre el almacenamiento como lo hace app.js al cargar la página.
async function abrirApp(fondo, migrarDesde = null) {
  const almacenamiento = await AlmacenamientoPersistente.abrir(fondo, { migrarDesde });
  usarAlmacenamiento(almacenamiento);
  return almacenamiento;
}

// Recargar la página: lo pedido termina de guardarse (en el navegador tarda
// milisegundos) y la app vuelve a abrir leyendo solo lo que quedó en el fondo.
async function recargar(fondo) {
  await confirmarGuardado();
  return abrirApp(fondo);
}

// La fila de una sesión del CSV como objeto { columna: valor }.
function filaCsv(csv, indice = 0) {
  const [, ...filas] = csv.slice(1).split('\r\n'); // sin BOM ni encabezado
  const valores = filas[indice].split(';');
  return Object.fromEntries(COLUMNAS_CSV.map((columna, i) => [columna, valores[i]]));
}

test('el catálogo real se carga sin errores (lo usan las pruebas siguientes)', () => {
  assert.equal(revision.ok, true, revision.errores.join(' '));
});

test('HU-04 y HU-05: una defensa con C3 en 0 se cierra, sobrevive a recargar y se exporta', async () => {
  const fondo = new FondoEnMemoria();
  await abrirApp(fondo);

  // Crear (RF-01) y marcar los cuatro criterios (RF-04), con la causa del 0.
  const { id } = crearSesion({ contexto: 'catedra', codigoEvaluado: 'T8SG' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 1);
  guardarMarca(id, 'C3', 0);
  guardarJustificacion(id, 'C3', 'C3-I01', CATALOGO.version);
  guardarMarca(id, 'C4', 1);
  assert.equal(veredictoProvisional(obtenerSesionActiva()).peh, 0);

  // Recargar la página: todo se vuelve a leer del fondo (RNF-08).
  await recargar(fondo);
  assert.deepEqual(obtenerSesionActiva().marcas, { C1: 1, C2: 1, C3: 0, C4: 1 });

  // Cerrar por la fachada: el almacén calcula el veredicto (RN1) y espera a
  // que quede guardado.
  const cerrada = await cerrarEvaluacion(id);
  assert.equal(cerrada.estado, 'cerrada');
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C3']);
  assert.notEqual(textoJustificacion(CATALOGO, 'C3-I01'), 'C3-I01');

  // Historial (RF-10) después de otra recarga, filtrando por código.
  await recargar(fondo);
  const historial = filtrarHistorial(listarSesiones(), { codigo: 't8' });
  assert.deepEqual(
    historial.map((s) => s.id),
    [id],
  );

  // Exportar (HU-05): la fila trae marcas, veredicto, fallidos y causa.
  const fila = filaCsv(prepararExportacion('csv', historial, 'peh').contenido);
  assert.equal(fila.codigo_evaluado, 'T8SG');
  assert.deepEqual([fila.c1, fila.c2, fila.c3, fila.c4, fila.peh], ['1', '1', '0', '1', '0']);
  assert.equal(fila.criterios_fallidos, 'C3');
  assert.equal(fila.justificaciones, 'C3-I01');
  assert.equal(fila.version_catalogo, String(CATALOGO.version));
  assert.match(fila.fecha_cierre, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
});

test('actualizar de la 1.0 a la 1.1: las sesiones de localStorage pasan a IndexedDB y se exportan igual', async () => {
  // La versión 1.0 guardaba todo en localStorage.
  const localStorageViejo = new LocalStorageFalso();
  usarAlmacenamiento(localStorageViejo);
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'V10A' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  await cerrarEvaluacion(id);

  // Primera apertura de la 1.1: el fondo está vacío y se copia lo anterior.
  const fondo = new FondoEnMemoria();
  await abrirApp(fondo, localStorageViejo);
  const [migrada] = listarSesiones();
  assert.equal(migrada.id, id);
  assert.equal(migrada.peh, 1);
  assert.ok(fondo.datos.size > 0, 'quedó guardada en el fondo');
  assert.equal(filaCsv(prepararExportacion('csv', [migrada], 'peh').contenido).peh, '1');
});

test('flujo de error (RN3): un criterio «no evaluable» impide cerrar hasta reinterrogar', async () => {
  await abrirApp(new FondoEnMemoria());
  const { id } = crearSesion({ contexto: 'aula', codigoEvaluado: 'K4PX' });
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 1);
  guardarMarca(id, 'C4', 1);
  const [primeraCausa] = CATALOGO.criterios.C3.noEvaluable;
  guardarNoEvaluable(id, 'C3', primeraCausa.codigo, CATALOGO.version);

  // «Sin evaluar» no es 0: el veredicto queda pendiente.
  const pendiente = veredictoProvisional(obtenerSesionActiva());
  assert.equal(pendiente.peh, null);
  assert.deepEqual(pendiente.faltan, ['C3']);

  await assert.rejects(cerrarEvaluacion(id), /RN3/);
  const sigueAbierta = obtenerSesionActiva();
  assert.equal(sigueAbierta.estado, 'abierta');
  assert.equal(causaNoEvaluable(sigueAbierta, 'C3'), primeraCausa.codigo);

  // Se reinterroga y se marca 1: la marca reemplaza la causa y ya se cierra.
  guardarMarca(id, 'C3', 1);
  const cerrada = await cerrarEvaluacion(id);
  assert.equal(cerrada.peh, 1);
  assert.equal(filaCsv(prepararExportacion('csv', [cerrada], 'peh').contenido).justificaciones, '');
});

test('flujo de error (RN4): una sesión cerrada no cambia aunque se intente marcar o cerrar otra vez', async () => {
  const fondo = new FondoEnMemoria();
  await abrirApp(fondo);
  const { id } = crearSesion({ contexto: 'rrhh', codigoEvaluado: 'R2D9' });
  for (const criterio of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(id, criterio, 1);
  }
  await cerrarEvaluacion(id);
  const antes = JSON.stringify([...fondo.datos]);

  assert.throws(() => guardarMarca(id, 'C2', 0), /RN4/);
  await assert.rejects(cerrarEvaluacion(id), /RN4/);
  assert.equal(JSON.stringify([...fondo.datos]), antes, 'lo guardado no cambia');
});
