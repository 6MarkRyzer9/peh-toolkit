// respuesta/navegador.js — adaptadores de las APIs del navegador para las
// estrategias de respuesta (procesadores.js). Es el único archivo que toca
// Tesseract.js y la Web Speech API; se verifica en el navegador, no en Node.
//
// OCR: Tesseract.js se sirve SOLO desde el propio sitio (vendor/tesseract/),
// nunca desde un CDN: así no hay llamadas a otros dominios durante la sesión
// (RNF-04) y el service worker lo guarda para usarlo sin conexión (RNF-08).
// Si no está instalado (vendor/tesseract/disponible.json dice
// "instalado": false), la estrategia lo informa y se escribe a mano.

const CARPETA_OCR = 'vendor/tesseract/';

let promesaReconocedor = null;

// Devuelve { reconocer(imagen, { alProgreso }) } o null si no está instalado.
// Carga Tesseract una sola vez por página (Singleton por promesa).
export function cargarTesseractLocal() {
  promesaReconocedor ??= crearReconocedor().catch((error) => {
    promesaReconocedor = null;
    throw error;
  });
  return promesaReconocedor;
}

async function crearReconocedor() {
  if (!(await ocrInstalado())) {
    return null;
  }
  await cargarScript(`${CARPETA_OCR}tesseract.min.js`);
  let avisarProgreso = null;
  const trabajador = await globalThis.Tesseract.createWorker('spa', 1, {
    workerPath: `${CARPETA_OCR}worker.min.js`,
    corePath: `${CARPETA_OCR}core/`,
    langPath: `${CARPETA_OCR}lang/`,
    logger: (mensaje) => {
      if (mensaje.status === 'recognizing text') {
        avisarProgreso?.(mensaje.progress);
      }
    },
  });
  return {
    async reconocer(imagen, { alProgreso } = {}) {
      avisarProgreso = alProgreso;
      try {
        const { data } = await trabajador.recognize(imagen);
        return data.text;
      } finally {
        avisarProgreso = null;
      }
    },
  };
}

// Lee el indicador de instalación, que siempre existe, para no pedir un
// archivo que no está (evita errores 404 en la consola).
async function ocrInstalado() {
  try {
    const respuesta = await fetch(`${CARPETA_OCR}disponible.json`, { cache: 'no-cache' });
    return respuesta.ok && (await respuesta.json()).instalado === true;
  } catch {
    return false;
  }
}

function cargarScript(ruta) {
  return new Promise((resolver, rechazar) => {
    const script = document.createElement('script');
    script.src = ruta;
    script.onload = resolver;
    script.onerror = () => rechazar(new Error(`No se pudo cargar ${ruta}`));
    document.head.append(script);
  });
}

// SpeechRecognition o su versión con prefijo, o null si no existe.
export function claseReconocimientoVoz() {
  return globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
}
