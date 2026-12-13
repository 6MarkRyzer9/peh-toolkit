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
export const COLOR_BARRA = Object.freeze({ light: '#3b6ea5', dark: '#0f172a' });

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

// El botón es un interruptor (aria-pressed): presionado = modo oscuro. Su
// nombre accesible no cambia; el estado lo anuncia aria-pressed.
function pintarBoton(boton, tema) {
  boton.setAttribute('aria-pressed', String(tema === 'dark'));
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
