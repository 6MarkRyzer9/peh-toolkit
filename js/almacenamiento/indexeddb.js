// almacenamiento/indexeddb.js — la parte que habla con IndexedDB (ERS §3.3.2).
// Se mantiene delgada a propósito: solo abre la base y lee o escribe
// pares clave-valor. Las reglas (caché, orden, deshacer) están en
// persistente.js, que se prueba en Node con un fondo falso.

const NOMBRE_BASE = 'peh-toolkit';
const VERSION_BASE = 1;
const TABLA = 'claves';

// Conexión única a la base (patrón Singleton, GoF creacional).
// Problema: abrir IndexedDB es asíncrono y caro, y dos conexiones abiertas
// a la vez bloquean una futura actualización del esquema («onblocked»).
// Solución: la primera llamada abre la base y guarda la promesa; las demás
// reciben esa misma promesa. Se usa un módulo y no una clase porque un
// módulo ES ya se evalúa una sola vez por página.
let conexion = null;

export function abrirBaseDeDatos(fabrica = globalThis.indexedDB) {
  conexion ??= new Promise((resolver, rechazar) => {
    const pedido = fabrica.open(NOMBRE_BASE, VERSION_BASE);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(TABLA);
    };
    pedido.onsuccess = () => {
      const base = pedido.result;
      // Si otra pestaña abre una versión nueva, se cierra esta conexión para
      // no bloquearla; la próxima llamada vuelve a abrir.
      base.onversionchange = () => {
        base.close();
        conexion = null;
      };
      resolver(base);
    };
    pedido.onerror = () => {
      conexion = null; // permitir reintentar
      rechazar(pedido.error);
    };
  });
  return conexion;
}

// Fondo para AlmacenamientoPersistente. Cada escritura es su propia
// transacción y se confirma cuando IndexedDB la termina («complete»), no
// antes: recién ahí el dato sobrevive a cerrar el navegador.
export class FondoIndexedDB {
  constructor(base) {
    this.base = base;
  }

  leerTodo() {
    return new Promise((resolver, rechazar) => {
      const datos = new Map();
      const transaccion = this.base.transaction(TABLA, 'readonly');
      const cursor = transaccion.objectStore(TABLA).openCursor();
      cursor.onsuccess = () => {
        const actual = cursor.result;
        if (actual) {
          datos.set(actual.key, actual.value);
          actual.continue();
        }
      };
      transaccion.oncomplete = () => resolver(datos);
      transaccion.onerror = () => rechazar(transaccion.error);
    });
  }

  escribir(clave, valor) {
    return this.#modificar((tabla) => tabla.put(valor, clave));
  }

  borrar(clave) {
    return this.#modificar((tabla) => tabla.delete(clave));
  }

  #modificar(accion) {
    return new Promise((resolver, rechazar) => {
      const transaccion = this.base.transaction(TABLA, 'readwrite');
      accion(transaccion.objectStore(TABLA));
      transaccion.oncomplete = () => resolver();
      // Almacenamiento lleno (QuotaExceededError) o bloqueado.
      transaccion.onabort = () => rechazar(transaccion.error ?? new Error('Escritura cancelada'));
      transaccion.onerror = () => rechazar(transaccion.error);
    });
  }
}
