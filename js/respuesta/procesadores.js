// respuesta/procesadores.js — cómo se obtiene el texto de la respuesta del
// evaluado (RF-14): escrita, desde una foto (OCR) o dictada (voz).
//
// Patrón Strategy (GoF de comportamiento). Las tres modalidades alimentan un
// único texto editable, `respuesta_registrada`; cada una es una estrategia
// con el mismo contrato, y la pantalla elige una por su modo.
//
//   Contrato IProcesadorRespuesta:
//     modo                     'escrita' | 'foto' | 'voz'
//     disponible()             true si se puede usar en este navegador
//     procesar(entrada, op)    Promise<{ texto, avisos }>
//
// Ninguna estrategia toca el navegador directamente: reciben por el
// constructor lo que necesitan (el reconocedor de OCR, la clase de
// reconocimiento de voz). Así se prueban en Node con dobles, sin cámara ni
// micrófono, y la sesión no depende de esas APIs (SRP, DIP). Una modalidad
// nueva es una clase más con este contrato (OCP).
//
// Privacidad (RN5 ampliada): todo texto que sale de una estrategia pasa por
// el detector de datos personales. Si encuentra un RUT, un correo o un
// teléfono, lo informa en `avisos`; el almacén no guarda la respuesta
// hasta que se borre (almacen.guardarRespuesta).

import { detectarDatoPersonal } from '../privacidad.js';
import { cargarScriptEnPagina, elegirFuenteOcr } from './navegador.js';

export const LIMITE_RESPUESTA = 10000;

// Una modalidad que no se puede usar en este navegador o que falló. La
// pantalla muestra el mensaje y deja escribir a mano: el campo editable
// funciona siempre.
export class ProcesamientoNoDisponible extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ProcesamientoNoDisponible';
  }
}

// Saltos de línea uniformes, sin espacios colgando y con un largo máximo.
export function normalizarRespuesta(texto) {
  return String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
    .slice(0, LIMITE_RESPUESTA);
}

// Aviso de privacidad para un texto, o null si no parece tener datos personales.
export function avisoDatoPersonal(texto) {
  const dato = detectarDatoPersonal(texto);
  return dato ? `La respuesta parece contener ${dato}. Bórralo antes de guardar (RN5).` : null;
}

function resultado(texto) {
  const limpio = normalizarRespuesta(texto);
  const aviso = avisoDatoPersonal(limpio);
  return { texto: limpio, avisos: aviso ? [aviso] : [] };
}

// Escrita: el texto tal como se escribió o pegó.
export class TextoStrategy {
  modo = 'escrita';

  disponible() {
    return true;
  }

  async procesar(texto) {
    return resultado(texto);
  }
}

// Foto o escaneo: extrae el texto en español de una imagen.
// `cargarReconocedor()` devuelve { reconocer(imagen, { alProgreso }) } o null
// si el OCR no está instalado. Se llama una sola vez y el reconocedor se
// reutiliza. La imagen no se guarda: solo el texto que el evaluador revisa.
export class ImagenOcrStrategy {
  modo = 'foto';
  #cargarReconocedor;
  #reconocedor = null;

  constructor({ cargarReconocedor } = {}) {
    this.#cargarReconocedor = cargarReconocedor;
  }

  disponible() {
    return typeof this.#cargarReconocedor === 'function';
  }

  async procesar(imagen, { alProgreso } = {}) {
    if (!String(imagen?.type ?? '').startsWith('image/')) {
      throw new TypeError('El archivo elegido no es una imagen.');
    }
    const reconocedor = await this.#obtenerReconocedor(alProgreso);
    let texto;
    try {
      texto = await reconocedor.reconocer(imagen, { alProgreso });
    } catch {
      throw new ProcesamientoNoDisponible(
        'No se pudo leer el texto de la imagen. Escríbelo a mano en el campo.',
      );
    }
    return resultado(texto);
  }

  // El reconocedor se guarda solo si cargó bien: si falló (sin conexión, CDN
  // caído), la próxima vez se vuelve a intentar.
  async #obtenerReconocedor(alProgreso) {
    if (this.#reconocedor) {
      return this.#reconocedor;
    }
    if (!this.disponible()) {
      throw new ProcesamientoNoDisponible(MENSAJE_SIN_OCR);
    }
    let reconocedor;
    try {
      reconocedor = await this.#cargarReconocedor({ alProgreso });
    } catch {
      throw new ProcesamientoNoDisponible(MENSAJE_OCR_NO_CARGO);
    }
    if (!reconocedor) {
      throw new ProcesamientoNoDisponible(MENSAJE_SIN_OCR);
    }
    this.#reconocedor = reconocedor;
    return reconocedor;
  }
}

const MENSAJE_SIN_OCR =
  'El escaneo de texto no está disponible en este navegador. Escribe la respuesta a mano.';
const MENSAJE_OCR_NO_CARGO =
  'No se pudo cargar el escaneo de texto: revisa la conexión y vuelve a intentarlo, o escribe la respuesta a mano.';

// OCR con Tesseract.js v5 en español, cargado bajo demanda (RF-14).
//
// Se carga recién al primer «Extraer texto», nunca al abrir la app. Primero
// se usa la copia del propio sitio (vendor/tesseract/, si el servidor la
// instaló); si no está, la del CDN jsDelivr, que es lo que funciona en GitHub
// Pages. Desde el CDN, Tesseract descarga además su worker y su núcleo
// WebAssembly (jsDelivr) y el modelo de español (tessdata, unos 10 MB la
// primera vez; después queda en IndexedDB). La foto NUNCA sale del
// dispositivo: el reconocimiento corre en el navegador.
//
// Es un cargador con sus dependencias inyectables (cargar un script, leer
// window.Tesseract, elegir la fuente): las pruebas le pasan dobles y corren
// en Node sin internet. Por omisión usa los adaptadores de navegador.js.
export const IDIOMA_OCR = 'spa';
export const LIMITE_CARGA_OCR_MS = 90_000;


// Etapas de Tesseract (su «status») que se muestran en pantalla.
const ETAPAS_OCR = {
  'loading tesseract core': 'preparando',
  'initializing tesseract': 'preparando',
  'loading language traineddata': 'descargando',
  'loading language traineddata (from cache)': 'preparando',
  'initializing api': 'preparando',
  'recognizing text': 'reconociendo',
};

// Traduce un mensaje de Tesseract a (avance de 0 a 1, etapa) para la pantalla.
export function traducirProgresoOcr(mensaje) {
  const etapa = ETAPAS_OCR[mensaje?.status];
  if (!etapa || typeof mensaje.progress !== 'number') {
    return null;
  }
  return { avance: Math.min(Math.max(mensaje.progress, 0), 1), etapa };
}

export function crearCargadorTesseract({
  cargarScript = cargarScriptEnPagina,
  obtenerTesseract = () => globalThis.Tesseract,
  elegirFuente = elegirFuenteOcr,
  idioma = IDIOMA_OCR,
  limiteMs = LIMITE_CARGA_OCR_MS,
} = {}) {
  let promesa = null;
  let avisar = null;
  const logger = (mensaje) => {
    const progreso = traducirProgresoOcr(mensaje);
    if (progreso) {
      avisar?.(progreso.avance, progreso.etapa);
    }
  };

  async function crear() {
    const fuente = await elegirFuente();
    if (!obtenerTesseract()) {
      await cargarScript(fuente.script);
    }
    const Tesseract = obtenerTesseract();
    if (typeof Tesseract?.createWorker !== 'function') {
      throw new Error('Tesseract.js no quedó disponible');
    }
    const trabajador = await Tesseract.createWorker(idioma, 1, { ...fuente.opciones, logger });
    return {
      async reconocer(imagen, { alProgreso } = {}) {
        avisar = alProgreso;
        try {
          const { data } = await trabajador.recognize(imagen);
          return data.text;
        } finally {
          avisar = null;
        }
      },
    };
  }

  // Singleton por promesa: una sola carga aunque se toque dos veces. Si
  // falla o tarda demasiado, se olvida la promesa para poder reintentar.
  return function cargarReconocedor({ alProgreso } = {}) {
    avisar = alProgreso;
    promesa ??= conLimite(crear(), limiteMs).catch((error) => {
      promesa = null;
      throw error;
    });
    return promesa;
  };
}

function conLimite(promesa, ms) {
  let temporizador;
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('La carga del OCR tardó demasiado')), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
}

// Mensajes de los errores de la Web Speech API que el evaluador puede resolver.
const ERRORES_VOZ = {
  'not-allowed': 'No hay permiso para usar el micrófono. Revísalo en el navegador o escribe la respuesta.',
  'service-not-allowed': 'El navegador no permite el dictado aquí. Escribe la respuesta a mano.',
  network: 'El dictado de este navegador necesita internet. Sin conexión, escribe la respuesta a mano.',
  'audio-capture': 'No se encontró un micrófono. Escribe la respuesta a mano.',
  'language-not-supported': 'El navegador no reconoce español de Chile. Escribe la respuesta a mano.',
};

// Errores que no son fallas: se detuvo a propósito o no se dijo nada.
const FINALES_SIN_ERROR = new Set(['aborted', 'no-speech']);

// Junta el texto confirmado y el provisional de un evento de resultados.
export function leerResultadosVoz(evento, confirmado) {
  let final = confirmado;
  let provisional = '';
  for (let i = evento.resultIndex; i < evento.results.length; i += 1) {
    const fragmento = evento.results[i][0].transcript;
    if (evento.results[i].isFinal) {
      final = `${final} ${fragmento}`.trim();
    } else {
      provisional = `${provisional} ${fragmento}`.trim();
    }
  }
  return { final, provisional };
}

// Oral o nota de voz: dicta y transcribe en español de Chile con la Web
// Speech API. `ClaseReconocimiento` es SpeechRecognition o
// webkitSpeechRecognition, o null si el navegador no la tiene. El audio no
// se graba ni se guarda: solo el texto.
export class VozTranscripcionStrategy {
  modo = 'voz';
  #Clase;
  #idioma;

  constructor({ ClaseReconocimiento = null, idioma = 'es-CL' } = {}) {
    this.#Clase = ClaseReconocimiento;
    this.#idioma = idioma;
  }

  disponible() {
    return typeof this.#Clase === 'function';
  }

  // Termina cuando el navegador deja de escuchar: al detenerla con `senal`
  // (AbortSignal), tras un silencio largo o por un error. Mientras tanto,
  // `alParcial(texto)` recibe lo transcrito hasta ese momento.
  procesar(_entrada, { alParcial, senal } = {}) {
    if (!this.disponible()) {
      return Promise.reject(
        new ProcesamientoNoDisponible(
          'Este navegador no puede transcribir voz. Escribe la respuesta a mano.',
        ),
      );
    }
    return new Promise((resolver, rechazar) => {
      const reconocimiento = this.#crear();
      const estado = { final: '', error: null };
      reconocimiento.onresult = (evento) => {
        const { final, provisional } = leerResultadosVoz(evento, estado.final);
        estado.final = final;
        alParcial?.(normalizarRespuesta(`${final} ${provisional}`));
      };
      reconocimiento.onerror = (evento) => {
        estado.error = evento.error;
      };
      reconocimiento.onend = () => terminarVoz(estado, resolver, rechazar);
      escucharDetencion(senal, reconocimiento);
      reconocimiento.start();
    });
  }

  #crear() {
    const reconocimiento = new this.#Clase();
    reconocimiento.lang = this.#idioma;
    reconocimiento.continuous = true;
    reconocimiento.interimResults = true;
    return reconocimiento;
  }
}

function terminarVoz({ final, error }, resolver, rechazar) {
  if (error && !FINALES_SIN_ERROR.has(error)) {
    rechazar(
      new ProcesamientoNoDisponible(
        ERRORES_VOZ[error] ?? 'El dictado se interrumpió. Revisa el texto o escríbelo a mano.',
      ),
    );
    return;
  }
  resolver(resultado(final));
}

function escucharDetencion(senal, reconocimiento) {
  if (!senal) {
    return;
  }
  if (senal.aborted) {
    queueMicrotask(() => reconocimiento.stop());
    return;
  }
  senal.addEventListener('abort', () => reconocimiento.stop(), { once: true });
}

// Las tres estrategias, listas para la pantalla. Lo que dependa del
// navegador llega desde afuera (respuesta/navegador.js).
export function crearProcesadores({
  cargarReconocedor = crearCargadorTesseract(),
  ClaseReconocimiento,
} = {}) {
  return Object.freeze({
    escrita: new TextoStrategy(),
    foto: new ImagenOcrStrategy({ cargarReconocedor }),
    voz: new VozTranscripcionStrategy({ ClaseReconocimiento }),
  });
}
