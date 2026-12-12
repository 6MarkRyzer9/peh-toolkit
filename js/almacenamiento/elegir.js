// almacenamiento/elegir.js — decide dónde guardar, una sola vez, al abrir la
// app (lo llama app.js). Es el único lugar que conoce las implementaciones
// concretas: almacen.js recibe la elegida con usarAlmacenamiento() (DIP).
//
// Orden de preferencia:
//   1. IndexedDB (ERS §3.3.2), copiando los datos de localStorage si es la
//      primera vez que se abre esta versión.
//   2. localStorage, si el navegador no permite IndexedDB (algunos modos
//      privados lo bloquean).
//   3. Memoria, si el navegador bloquea los dos: la sesión en curso funciona,
//      pero no sobrevive a recargar. La app lo avisa.

import { AlmacenamientoPersistente } from './persistente.js';
import { abrirBaseDeDatos, FondoIndexedDB } from './indexeddb.js';
import { AlmacenamientoEnMemoria } from './memoria.js';

// alFallar(error): ver AlmacenamientoPersistente (solo aplica a IndexedDB).
export async function elegirAlmacenamiento({ alFallar = null } = {}) {
  const local = localStorageDisponible();
  if (globalThis.indexedDB) {
    try {
      const base = await abrirBaseDeDatos();
      const almacenamiento = await AlmacenamientoPersistente.abrir(new FondoIndexedDB(base), {
        migrarDesde: local,
        alFallar,
      });
      return { almacenamiento, tipo: 'indexeddb' };
    } catch {
      // Se sigue con la siguiente opción.
    }
  }
  if (local) {
    return { almacenamiento: local, tipo: 'localstorage' };
  }
  return { almacenamiento: new AlmacenamientoEnMemoria(), tipo: 'memoria' };
}

// Leer localStorage puede lanzar una excepción si el navegador lo bloquea.
function localStorageDisponible() {
  try {
    const local = globalThis.localStorage;
    local?.getItem('peh.prueba');
    return local ?? null;
  } catch {
    return null;
  }
}
