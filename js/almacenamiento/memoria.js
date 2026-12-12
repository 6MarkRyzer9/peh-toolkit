// almacenamiento/memoria.js — almacenamiento en memoria con la misma
// interfaz que localStorage (getItem, setItem, removeItem).
// Lo usan las pruebas (Node no tiene localStorage ni IndexedDB) y la app como
// último recurso si el navegador bloquea los dos: así la evaluación en curso
// funciona igual, aunque no sobreviva a recargar la página.

export class AlmacenamientoEnMemoria {
  constructor(datos = new Map()) {
    this.datos = datos;
  }

  getItem(clave) {
    return this.datos.has(clave) ? this.datos.get(clave) : null;
  }

  // Igual que localStorage, guarda todo como texto.
  setItem(clave, valor) {
    this.datos.set(clave, String(valor));
  }

  removeItem(clave) {
    this.datos.delete(clave);
  }
}
