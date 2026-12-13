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
    const reconocedor = await this.#obtenerReconocedor();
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

  async #obtenerReconocedor() {
    if (this.#reconocedor) {
      return this.#reconocedor;
    }
    let reconocedor = null;
    if (this.disponible()) {
      try {
        reconocedor = await this.#cargarReconocedor();
      } catch {
        reconocedor = null;
      }
    }
    if (!reconocedor) {
      throw new ProcesamientoNoDisponible(
        'El escaneo de texto no está instalado en este servidor. Escribe la respuesta a mano.',
      );
    }
    this.#reconocedor = reconocedor;
    return reconocedor;
  }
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
export function crearProcesadores({ cargarReconocedor, ClaseReconocimiento } = {}) {
  return Object.freeze({
    escrita: new TextoStrategy(),
    foto: new ImagenOcrStrategy({ cargarReconocedor }),
    voz: new VozTranscripcionStrategy({ ClaseReconocimiento }),
  });
}
