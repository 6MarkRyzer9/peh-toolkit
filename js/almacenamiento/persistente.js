// almacenamiento/persistente.js — adaptador con la interfaz de localStorage
// sobre un fondo asíncrono como IndexedDB (patrón Adapter, GoF estructural).
//
// Problema que resuelve: la ERS (§3.3.2) pide IndexedDB, que es asíncrono,
// pero almacen.js y las pantallas usan la interfaz síncrona de localStorage
// (getItem, setItem, removeItem). Reescribir todo como async habría tocado
// las seis pantallas a días de la entrega.
//
// Solución: una caché en memoria responde al instante (lectura y escritura
// síncronas, como localStorage) y cada cambio se guarda en el fondo en orden.
// confirmarEscrituras() espera a que todo quede guardado; si algo falló, lo
// informa y devuelve la caché a lo último que sí se guardó, así la pantalla
// nunca muestra como guardado algo que no lo está (CU-07, flujo 6a).
//
// Principios: DIP (almacen.js depende de la interfaz getItem/setItem/
// removeItem, no de IndexedDB) y LSP (este adaptador se puede usar en lugar
// de localStorage sin que almacen.js note la diferencia).
//
// El fondo es cualquier objeto con:
//   leerTodo(): Promise<Map<clave, valor>>
//   escribir(clave, valor): Promise
//   borrar(clave): Promise
// En el navegador es FondoIndexedDB (indexeddb.js); en las pruebas, uno falso.

export class AlmacenamientoPersistente {
  #fondo;
  #cache;
  #confirmado; // lo último que el fondo confirmó, por clave
  #turno = new Map(); // número de la última escritura pedida, por clave
  #cola = Promise.resolve();
  #error = null;
  #pendientes = 0; // escrituras pedidas que el fondo aún no termina
  #esperando = 0; // llamadas a confirmarEscrituras() en curso
  #alFallar = null;

  // alFallar(error): se llama si una escritura falla y nadie la estaba
  // esperando con confirmarEscrituras() (por ejemplo, al marcar). Así la app
  // puede avisar enseguida en vez de enterarse recién al cerrar.
  constructor(fondo, datosIniciales = new Map(), { alFallar = null } = {}) {
    this.#fondo = fondo;
    this.#alFallar = alFallar;
    this.#cache = new Map(datosIniciales);
    this.#confirmado = new Map(datosIniciales);
  }

  // Lee todo lo guardado una vez, al abrir la app. Si el fondo está vacío y
  // hay datos de la versión anterior (localStorage), los copia: así nadie
  // pierde sus sesiones al actualizar. La copia original no se borra.
  static async abrir(fondo, { migrarDesde = null, prefijo = 'peh.', alFallar = null } = {}) {
    const datos = await fondo.leerTodo();
    const almacenamiento = new AlmacenamientoPersistente(fondo, datos, { alFallar });
    if (datos.size === 0 && migrarDesde) {
      for (const clave of clavesConPrefijo(migrarDesde, prefijo)) {
        almacenamiento.setItem(clave, migrarDesde.getItem(clave));
      }
      await almacenamiento.confirmarEscrituras();
    }
    return almacenamiento;
  }

  getItem(clave) {
    return this.#cache.has(clave) ? this.#cache.get(clave) : null;
  }

  setItem(clave, valor) {
    this.#encolar(clave, String(valor));
  }

  removeItem(clave) {
    this.#encolar(clave, null);
  }

  // Espera a que el fondo guarde todo lo pedido. Si una escritura falló,
  // lanza ese error (una sola vez) con la caché ya devuelta a lo guardado.
  async confirmarEscrituras() {
    this.#esperando += 1;
    try {
      await this.#cola;
    } finally {
      this.#esperando -= 1;
    }
    if (this.#error) {
      const error = this.#error;
      this.#error = null;
      throw error;
    }
  }

  // valor null = borrar la clave.
  #encolar(clave, valor) {
    const turno = (this.#turno.get(clave) ?? 0) + 1;
    this.#turno.set(clave, turno);
    ponerEn(this.#cache, clave, valor);
    this.#pendientes += 1;

    this.#cola = this.#cola.then(async () => {
      // Después de una falla, las escrituras siguientes (hasta confirmar) no
      // se hacen: una operación de almacen.js escribe varias claves seguidas
      // y debe quedar entera o no quedar.
      try {
        if (this.#error) {
          this.#deshacer(clave, turno);
          return;
        }
        await (valor === null ? this.#fondo.borrar(clave) : this.#fondo.escribir(clave, valor));
        ponerEn(this.#confirmado, clave, valor);
      } catch (error) {
        this.#error = error;
        this.#deshacer(clave, turno);
      } finally {
        this.#pendientes -= 1;
        this.#avisarSiNadieEspera();
      }
    });
  }

  // Solo cuando terminó todo lo pedido (la operación completa ya se deshizo)
  // y nadie está esperando con confirmarEscrituras(), que ya lo informaría.
  #avisarSiNadieEspera() {
    if (this.#error && this.#pendientes === 0 && this.#esperando === 0 && this.#alFallar) {
      const error = this.#error;
      this.#error = null;
      this.#alFallar(error);
    }
  }

  // Devuelve la clave a lo último guardado, salvo que ya se haya pedido una
  // escritura más nueva de esa clave (esa decidirá su propio valor).
  #deshacer(clave, turno) {
    if (this.#turno.get(clave) === turno) {
      ponerEn(this.#cache, clave, this.#confirmado.has(clave) ? this.#confirmado.get(clave) : null);
    }
  }
}

function ponerEn(mapa, clave, valor) {
  if (valor === null) {
    mapa.delete(clave);
  } else {
    mapa.set(clave, valor);
  }
}

// Las claves de la app en un almacenamiento con la interfaz de localStorage.
function clavesConPrefijo(almacenamiento, prefijo) {
  const claves = [];
  for (let i = 0; i < (almacenamiento.length ?? 0); i += 1) {
    const clave = almacenamiento.key(i);
    if (clave?.startsWith(prefijo)) {
      claves.push(clave);
    }
  }
  return claves;
}
