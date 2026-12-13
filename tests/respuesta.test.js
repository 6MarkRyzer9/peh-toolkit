// Pruebas de la respuesta del evaluado (RF-14): las tres estrategias con
// dobles (sin cámara ni micrófono), el guardado en el almacén con RN4 y RN5,
// y la exportación con la columna nueva y la protección contra fórmulas.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  TextoStrategy,
  ImagenOcrStrategy,
  VozTranscripcionStrategy,
  ProcesamientoNoDisponible,
  crearProcesadores,
  leerResultadosVoz,
  normalizarRespuesta,
  LIMITE_RESPUESTA,
} from '../js/respuesta/procesadores.js';
import {
  usarAlmacenamiento,
  crearSesion,
  guardarMarca,
  guardarRespuesta,
  obtenerSesionActiva,
  pausarSesion,
  cerrarSesion,
  listarSesiones,
} from '../js/almacen.js';
import { AlmacenamientoEnMemoria } from '../js/almacenamiento/memoria.js';
import { generarCsv, generarJson, neutralizarFormula, COLUMNAS_CSV } from '../js/exportar.js';

const RUT_VALIDO = '12.345.678-5';
const IMAGEN = { type: 'image/png', name: 'respuesta.png' };

// Doble de SpeechRecognition: la prueba dispara los eventos a mano.
class ReconocimientoFalso {
  static ultimo = null;

  constructor() {
    ReconocimientoFalso.ultimo = this;
    this.iniciado = false;
    this.detenido = false;
  }

  start() {
    this.iniciado = true;
  }

  stop() {
    this.detenido = true;
    queueMicrotask(() => this.onend());
  }

  oir(fragmentos, resultIndex = 0) {
    const results = fragmentos.map(([transcript, isFinal]) =>
      Object.assign([{ transcript }], { isFinal }),
    );
    this.onresult({ resultIndex, results });
  }

  fallar(error) {
    this.onerror({ error });
    this.onend();
  }
}

function reconocedorFalso(texto, registro = {}) {
  return async () => {
    registro.cargas = (registro.cargas ?? 0) + 1;
    return {
      async reconocer(imagen, { alProgreso } = {}) {
        alProgreso?.(0.5);
        alProgreso?.(1);
        registro.imagen = imagen;
        return texto;
      },
    };
  };
}

// Estrategia escrita

test('Escrita: está disponible y normaliza saltos de línea y espacios', async () => {
  const escrita = new TextoStrategy();
  assert.equal(escrita.disponible(), true);
  const { texto, avisos } = await escrita.procesar('  Primero   \r\nluego\r\n\r\n ');
  assert.equal(texto, 'Primero\nluego');
  assert.deepEqual(avisos, []);
});

test(`Escrita: corta en ${LIMITE_RESPUESTA} caracteres`, async () => {
  const { texto } = await new TextoStrategy().procesar('a'.repeat(LIMITE_RESPUESTA + 5));
  assert.equal(texto.length, LIMITE_RESPUESTA);
});

test('Escrita: avisa si hay un RUT, un correo o un teléfono (RN5)', async () => {
  const escrita = new TextoStrategy();
  const casos = [
    [`Mi RUT es ${RUT_VALIDO}`, /RUT/],
    ['escríbeme a ana@correo.cl', /correo/],
    ['llámame al +56 9 1234 5678', /teléfono/],
  ];
  for (const [texto, patron] of casos) {
    const { avisos } = await escrita.procesar(texto);
    assert.equal(avisos.length, 1, texto);
    assert.match(avisos[0], patron);
  }
});

test('Escrita: un texto con números comunes no da aviso', async () => {
  const { avisos } = await new TextoStrategy().procesar(
    'En 2026 se citaron 3 autores y la página 145; el resultado fue 0,75.',
  );
  assert.deepEqual(avisos, []);
});

// Estrategia de foto (OCR)

test('Foto: rechaza un archivo que no es imagen', async () => {
  const foto = new ImagenOcrStrategy({ cargarReconocedor: reconocedorFalso('x') });
  await assert.rejects(foto.procesar({ type: 'application/pdf' }), TypeError);
  await assert.rejects(foto.procesar(null), TypeError);
});

test('Foto: extrae y normaliza el texto, informa el avance y carga el OCR una sola vez', async () => {
  const registro = {};
  const foto = new ImagenOcrStrategy({
    cargarReconocedor: reconocedorFalso('  La premisa  \nsostiene la tesis ', registro),
  });
  const avances = [];
  const primero = await foto.procesar(IMAGEN, { alProgreso: (a) => avances.push(a) });
  await foto.procesar(IMAGEN);

  assert.equal(primero.texto, 'La premisa\nsostiene la tesis');
  assert.deepEqual(avances, [0.5, 1]);
  assert.equal(registro.imagen, IMAGEN);
  assert.equal(registro.cargas, 1);
});

test('Foto: sin OCR instalado, avisa para escribir a mano', async () => {
  const sinInstalar = new ImagenOcrStrategy({ cargarReconocedor: async () => null });
  await assert.rejects(sinInstalar.procesar(IMAGEN), (error) => {
    assert.ok(error instanceof ProcesamientoNoDisponible);
    assert.match(error.message, /a mano/);
    return true;
  });

  const sinCargador = new ImagenOcrStrategy();
  assert.equal(sinCargador.disponible(), false);
  await assert.rejects(sinCargador.procesar(IMAGEN), ProcesamientoNoDisponible);
});

test('Foto: si la carga falla, avisa y lo vuelve a intentar la próxima vez', async () => {
  let intentos = 0;
  const foto = new ImagenOcrStrategy({
    cargarReconocedor: async () => {
      intentos += 1;
      if (intentos === 1) {
        throw new Error('sin red');
      }
      return reconocedorFalso('segunda vez')();
    },
  });
  await assert.rejects(foto.procesar(IMAGEN), ProcesamientoNoDisponible);
  assert.equal((await foto.procesar(IMAGEN)).texto, 'segunda vez');
});

test('Foto: si el reconocimiento falla, avisa sin perder el campo', async () => {
  const foto = new ImagenOcrStrategy({
    cargarReconocedor: async () => ({
      reconocer: async () => {
        throw new Error('imagen ilegible');
      },
    }),
  });
  await assert.rejects(foto.procesar(IMAGEN), /Escríbelo a mano/);
});

test('Foto: el texto extraído también pasa por el aviso de datos personales', async () => {
  const foto = new ImagenOcrStrategy({ cargarReconocedor: reconocedorFalso(`RUT ${RUT_VALIDO}`) });
  const { avisos } = await foto.procesar(IMAGEN);
  assert.match(avisos[0], /RUT/);
});

// Estrategia de voz

test('Voz: sin Web Speech API no está disponible y lo dice', async () => {
  const voz = new VozTranscripcionStrategy();
  assert.equal(voz.disponible(), false);
  await assert.rejects(voz.procesar(null), /no puede transcribir voz/);
});

test('Voz: escucha en español de Chile, con resultados provisionales y continuos', async () => {
  const voz = new VozTranscripcionStrategy({ ClaseReconocimiento: ReconocimientoFalso });
  const control = new AbortController();
  const promesa = voz.procesar(null, { senal: control.signal });
  const r = ReconocimientoFalso.ultimo;
  assert.equal(r.lang, 'es-CL');
  assert.equal(r.continuous, true);
  assert.equal(r.interimResults, true);
  assert.equal(r.iniciado, true);
  control.abort();
  await promesa;
});

test('Voz: transcribe en tiempo real y al detener entrega el texto confirmado', async () => {
  const voz = new VozTranscripcionStrategy({ ClaseReconocimiento: ReconocimientoFalso });
  const control = new AbortController();
  const parciales = [];
  const promesa = voz.procesar(null, { senal: control.signal, alParcial: (t) => parciales.push(t) });
  const r = ReconocimientoFalso.ultimo;

  r.oir([['la premisa', false]]);
  r.oir([['la premisa principal', true]]);
  r.oir([['la premisa principal', true], ['implica', false]], 1);
  control.abort();
  const { texto, avisos } = await promesa;

  assert.deepEqual(parciales, ['la premisa', 'la premisa principal', 'la premisa principal implica']);
  assert.equal(texto, 'la premisa principal');
  assert.deepEqual(avisos, []);
  assert.equal(r.detenido, true);
});

test('Voz: si la señal ya estaba detenida, para de inmediato', async () => {
  const voz = new VozTranscripcionStrategy({ ClaseReconocimiento: ReconocimientoFalso });
  const control = new AbortController();
  control.abort();
  const { texto } = await voz.procesar(null, { senal: control.signal });
  assert.equal(texto, '');
  assert.equal(ReconocimientoFalso.ultimo.detenido, true);
});

test('Voz: sin permiso de micrófono o sin red, avisa para escribir a mano', async () => {
  const voz = new VozTranscripcionStrategy({ ClaseReconocimiento: ReconocimientoFalso });
  const casos = [
    ['not-allowed', /permiso/],
    ['network', /internet/],
    ['algo-raro', /interrumpió/],
  ];
  for (const [error, patron] of casos) {
    const promesa = voz.procesar(null);
    ReconocimientoFalso.ultimo.fallar(error);
    await assert.rejects(promesa, (e) => e instanceof ProcesamientoNoDisponible && patron.test(e.message));
  }
});

test('Voz: si no se dijo nada, termina sin error y con texto vacío', async () => {
  const voz = new VozTranscripcionStrategy({ ClaseReconocimiento: ReconocimientoFalso });
  const promesa = voz.procesar(null);
  ReconocimientoFalso.ultimo.fallar('no-speech');
  assert.equal((await promesa).texto, '');
});

test('leerResultadosVoz: separa lo confirmado de lo provisional desde resultIndex', () => {
  const evento = {
    resultIndex: 1,
    results: [
      Object.assign([{ transcript: 'ya contado' }], { isFinal: true }),
      Object.assign([{ transcript: 'nuevo' }], { isFinal: true }),
      Object.assign([{ transcript: 'quizás' }], { isFinal: false }),
    ],
  };
  assert.deepEqual(leerResultadosVoz(evento, 'antes'), { final: 'antes nuevo', provisional: 'quizás' });
});

test('crearProcesadores: entrega las tres estrategias por modo', () => {
  const procesadores = crearProcesadores({ ClaseReconocimiento: ReconocimientoFalso });
  assert.deepEqual(Object.keys(procesadores), ['escrita', 'foto', 'voz']);
  assert.ok(procesadores.escrita instanceof TextoStrategy);
  assert.equal(procesadores.foto.modo, 'foto');
  assert.equal(procesadores.voz.disponible(), true);
  assert.ok(Object.isFrozen(procesadores));
});

// Guardado en el almacén

beforeEach(() => {
  usarAlmacenamiento(new AlmacenamientoEnMemoria());
});

function sesionNueva() {
  return crearSesion({ contexto: 'catedra', codigoEvaluado: 'A7K2' });
}

test('Almacén: una sesión nueva no tiene respuesta', () => {
  assert.equal(sesionNueva().respuestaRegistrada, null);
});

test('Almacén: guarda la respuesta normalizada y un texto vacío la borra', () => {
  const { id } = sesionNueva();
  guardarRespuesta(id, '  Explica la premisa \r\ny la conclusión  ');
  assert.equal(obtenerSesionActiva().respuestaRegistrada, 'Explica la premisa\ny la conclusión');

  guardarRespuesta(id, '   ');
  assert.equal(obtenerSesionActiva().respuestaRegistrada, null);
});

test('Almacén: no guarda una respuesta con datos personales y conserva la anterior (RN5)', () => {
  const { id } = sesionNueva();
  guardarRespuesta(id, 'Primera versión');
  assert.throws(() => guardarRespuesta(id, `Su RUT es ${RUT_VALIDO}`), /RUT.*RN5/);
  assert.throws(() => guardarRespuesta(id, 'correo: ana@correo.cl'), /correo/);
  assert.equal(obtenerSesionActiva().respuestaRegistrada, 'Primera versión');
});

test('Almacén: rechaza un texto demasiado largo o que no es texto', () => {
  const { id } = sesionNueva();
  assert.throws(() => guardarRespuesta(id, 'a'.repeat(LIMITE_RESPUESTA + 1)), /supera/);
  assert.throws(() => guardarRespuesta(id, 42), /debe ser un texto/);
  assert.equal(guardarRespuesta(id, 'a'.repeat(LIMITE_RESPUESTA)).respuestaRegistrada.length, LIMITE_RESPUESTA);
});

test('Almacén: solo con la sesión abierta; cerrada es inmutable (RN4)', () => {
  const { id } = sesionNueva();
  pausarSesion(id);
  assert.throws(() => guardarRespuesta(id, 'en pausa'), /retómala/);

  const otra = sesionNueva();
  for (const c of ['C1', 'C2', 'C3', 'C4']) {
    guardarMarca(otra.id, c, 1);
  }
  guardarRespuesta(otra.id, 'antes de cerrar');
  cerrarSesion(otra.id);
  assert.throws(() => guardarRespuesta(otra.id, 'después'), /RN4/);
  const cerrada = listarSesiones().find((s) => s.id === otra.id);
  assert.equal(cerrada.respuestaRegistrada, 'antes de cerrar');
});

test('Almacén: la respuesta nunca cambia el veredicto (RN1)', () => {
  const { id } = sesionNueva();
  guardarMarca(id, 'C1', 1);
  guardarMarca(id, 'C2', 1);
  guardarMarca(id, 'C3', 0);
  guardarMarca(id, 'C4', 1);
  guardarRespuesta(id, 'Una respuesta excelente y completa');
  const cerrada = cerrarSesion(id);
  assert.equal(cerrada.peh, 0);
  assert.deepEqual(cerrada.criteriosFallidos, ['C3']);
});

// Exportación

const CERRADA = {
  id: 'r-1',
  codigoEvaluado: 'Q8M3',
  contexto: 'aula',
  fechaInicio: '2026-12-13T10:00:00-03:00',
  fechaCierre: '2026-12-13T10:08:00-03:00',
  marcas: { C1: 1, C2: 1, C3: 1, C4: 1 },
  peh: 1,
  criteriosFallidos: [],
  justificaciones: { C1: null, C2: null, C3: null, C4: null },
  versionCatalogo: null,
  respuestaRegistrada: 'Primero; luego "esto"\ny al final',
};

test('CSV: la respuesta es la última columna, entre comillas si hace falta', () => {
  assert.equal(COLUMNAS_CSV.at(-1), 'respuesta_registrada');
  const csv = generarCsv([CERRADA]).slice(1);
  assert.ok(csv.endsWith(';"Primero; luego ""esto""\ny al final"'));
});

test('CSV: neutraliza textos que Excel ejecutaría como fórmula', () => {
  for (const peligroso of ['=HYPERLINK("x")', '+1', '-1+1', '@SUMA(A1)', '\tcmd', '\rcmd']) {
    assert.equal(neutralizarFormula(peligroso), `'${peligroso}`, JSON.stringify(peligroso));
  }
  assert.equal(neutralizarFormula('Respuesta normal = ok'), 'Respuesta normal = ok');
  const csv = generarCsv([{ ...CERRADA, respuestaRegistrada: '=1+1' }]);
  assert.ok(csv.endsWith(";'=1+1"));
});

test('Exportación: una sesión anterior a RF-14 sale con la respuesta vacía', () => {
  const { respuestaRegistrada, ...antigua } = CERRADA;
  assert.ok(respuestaRegistrada);
  assert.ok(generarCsv([antigua]).endsWith(';'));
  assert.equal(JSON.parse(generarJson([antigua]))[0].respuesta_registrada, null);
});

test('JSON: trae la respuesta con sus saltos de línea', () => {
  const [registro] = JSON.parse(generarJson([CERRADA]));
  assert.equal(registro.respuesta_registrada, CERRADA.respuestaRegistrada);
  assert.equal(normalizarRespuesta(registro.respuesta_registrada), CERRADA.respuestaRegistrada);
});
