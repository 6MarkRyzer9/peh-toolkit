// respuesta/navegador.js — adaptadores de las APIs del navegador para las
// estrategias de respuesta (procesadores.js). Es el único archivo que toca
// el DOM, la red y la Web Speech API para RF-14; se verifica en el
// navegador, no en Node. La lógica del OCR (carga única, reintento, límite
// de tiempo, progreso) vive en procesadores.js, que se prueba con dobles.
//
// OCR: Tesseract.js v5 se busca primero en el propio sitio
// (vendor/tesseract/, si el servidor lo instaló) y, si no está, en el CDN
// jsDelivr, que es lo que funciona en GitHub Pages. La foto nunca sale del
// dispositivo: solo se descargan el programa y el modelo de español.

export const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

const CARPETA_LOCAL = 'vendor/tesseract/';

export const FUENTE_CDN = Object.freeze({ script: TESSERACT_CDN, opciones: {} });
export const FUENTE_LOCAL = Object.freeze({
  script: `${CARPETA_LOCAL}tesseract.min.js`,
  opciones: {
    workerPath: `${CARPETA_LOCAL}worker.min.js`,
    corePath: `${CARPETA_LOCAL}core/`,
    langPath: `${CARPETA_LOCAL}lang/`,
  },
});

// La copia local manda si el servidor la instaló (vendor/tesseract/disponible.json).
export async function elegirFuenteOcr() {
  try {
    const respuesta = await fetch(`${CARPETA_LOCAL}disponible.json`, { cache: 'no-cache' });
    if (respuesta.ok && (await respuesta.json()).instalado === true) {
      return FUENTE_LOCAL;
    }
  } catch {
    // Sin el indicador (o sin red): se intenta el CDN.
  }
  return FUENTE_CDN;
}

// Inserta un <script> y espera a que cargue. «crossorigin» pide la respuesta
// con CORS, para que el service worker pueda guardarla y servirla sin
// conexión (una respuesta opaca no se guarda). Si falla, el elemento se
// quita para que un reintento lo vuelva a pedir.
export function cargarScriptEnPagina(ruta) {
  return new Promise((resolver, rechazar) => {
    const script = document.createElement('script');
    script.src = ruta;
    script.async = true;
    if (/^https?:/.test(ruta)) {
      script.crossOrigin = 'anonymous';
    }
    script.onload = () => resolver();
    script.onerror = () => {
      script.remove();
      rechazar(new Error(`No se pudo cargar ${ruta}`));
    };
    document.head.append(script);
  });
}

// SpeechRecognition o su versión con prefijo, o null si no existe.
export function claseReconocimientoVoz() {
  return globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
}
