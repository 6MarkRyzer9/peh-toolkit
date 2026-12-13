// tema.js — modo claro y modo oscuro.
//
// Por omisión la app sigue la preferencia del sistema (prefers-color-scheme).
// Si la persona usa el interruptor de la cabecera, su elección se guarda en
// localStorage y manda desde entonces. Solo se guarda 'light' o 'dark': nada
// de la evaluación.
//
// La clave no empieza con «peh.» a propósito: esas claves se migran a
// IndexedDB (almacenamiento/persistente.js) y la preferencia de tema no es
// un dato de sesiones.
//
// js/tema-inicial.js fija el tema antes del primer pintado (script clásico
// en <head>, sin script en línea por la CSP); este módulo conecta el botón.

export const CLAVE_TEMA = 'pehToolkit:tema';
export const TEMAS = Object.freeze(['light', 'dark']);

// Color de la barra del navegador para cada tema.
export const COLOR_BARRA = Object.freeze({ light: '#3b6ea5', dark: '#121214' });

// El botón dice la acción que hace: con el tema oscuro activo, «Modo claro».
export const TEXTO_BOTON = Object.freeze({ light: 'Modo oscuro', dark: 'Modo claro' });

// Nombre accesible: la acción completa, que contiene el texto visible
// (WCAG 2.5.3, la etiqueta forma parte del nombre).
export function etiquetaBoton(tema) {
  return `Cambiar a ${TEXTO_BOTON[tema].toLowerCase()}`;
}

const CONSULTA_OSCURO = '(prefers-color-scheme: dark)';

export function temaValido(valor) {
  return TEMAS.includes(valor) ? valor : null;
}

// La elección guardada manda; si no hay, la del sistema.
export function resolverTema(guardado, prefiereOscuro) {
  return temaValido(guardado) ?? (prefiereOscuro ? 'dark' : 'light');
}

export function siguienteTema(actual) {
  return actual === 'dark' ? 'light' : 'dark';
}

// localStorage puede no existir o lanzar (modo privado, cuota): sin
// preferencia guardada, se sigue al sistema.
export function leerTemaGuardado(almacen) {
  try {
    return temaValido(almacen?.getItem(CLAVE_TEMA) ?? null);
  } catch {
    return null;
  }
}

export function guardarTema(tema, almacen) {
  if (!temaValido(tema)) {
    throw new Error(`Tema desconocido: ${tema}`);
  }
  try {
    almacen?.setItem(CLAVE_TEMA, tema);
    return true;
  } catch {
    return false;
  }
}

export function aplicarTema(tema, documento) {
  documento.documentElement.dataset.theme = tema;
  documento.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[tema]);
}

// Botón de acción, no interruptor: su texto cambia con el tema, así que no
// lleva aria-pressed. La guía de patrones de ARIA (APG) pide que un botón con
// aria-pressed nunca cambie su etiqueta; si cambiara, un lector de pantalla
// diría «Modo claro, presionado» con el modo claro apagado.
export function pintarBoton(boton, tema) {
  boton.querySelector('.texto-tema').textContent = TEXTO_BOTON[tema];
  boton.setAttribute('aria-label', etiquetaBoton(tema));
  boton.removeAttribute('aria-pressed');
}

export function iniciarInterruptorTema({
  boton,
  documento = globalThis.document,
  almacen = globalThis.localStorage,
  ventana = globalThis,
}) {
  const consulta = ventana.matchMedia?.(CONSULTA_OSCURO);
  let tema = resolverTema(leerTemaGuardado(almacen), consulta?.matches);
  aplicarTema(tema, documento);
  pintarBoton(boton, tema);

  boton.addEventListener('click', () => {
    tema = siguienteTema(tema);
    guardarTema(tema, almacen);
    aplicarTema(tema, documento);
    pintarBoton(boton, tema);
  });

  // Sin elección propia, el tema sigue los cambios del sistema en vivo.
  consulta?.addEventListener?.('change', (evento) => {
    if (leerTemaGuardado(almacen)) {
      return;
    }
    tema = evento.matches ? 'dark' : 'light';
    aplicarTema(tema, documento);
    pintarBoton(boton, tema);
  });

  return { temaActual: () => tema };
}
