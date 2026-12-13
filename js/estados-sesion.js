// estados-sesion.js — ciclo de vida de una sesión con el patrón State
// (GoF, de comportamiento).
//
// Problema que resuelve: las reglas de qué se puede hacer en cada estado
// (RN4: una sesión cerrada es inmutable; las marcas se corrigen solo con la
// sesión abierta) estaban repetidas como `if (sesion.estado === ...)` en seis
// funciones de almacen.js, cada una con su propia variante. Agregar un estado
// (por ejemplo, «derivada» para que otro evaluador resuelva C3) obligaba a
// revisar todas.
//
// Solución: un objeto por estado. Cada uno responde a las mismas operaciones
// (marcar, pausar, retomar, cerrar, descartar): devuelve el estado siguiente
// o lanza un error que explica por qué no se puede. almacen.js solo pregunta
// `estadoDe(sesion).cerrar()` y ya no conoce las reglas.
//
// Principios: SRP (las transiciones viven en un solo lugar) y OCP (un estado
// nuevo es una clase nueva; las operaciones de almacen.js no cambian).
//
//   abierta ──pausar──▶ pausada ──retomar──▶ abierta
//   abierta ──cerrar──▶ cerrada   (final: no admite ninguna operación)

export class TransicionInvalida extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'TransicionInvalida';
  }
}

// Comportamiento por defecto: ninguna operación está permitida. Cada estado
// concreto habilita solo las suyas. Así, olvidar una regla en un estado nuevo
// la deja prohibida, que es el lado seguro.
class EstadoSesion {
  constructor(nombre) {
    this.nombre = nombre;
  }

  marcar() {
    throw new TransicionInvalida('Las marcas se corrigen solo con la sesión abierta: retómala primero');
  }

  pausar() {
    throw new TransicionInvalida('Solo se puede pausar una sesión abierta');
  }

  retomar() {
    throw new TransicionInvalida(`No se puede retomar una sesión ${this.nombre}`);
  }

  cerrar() {
    throw new TransicionInvalida('Retoma la sesión antes de cerrarla');
  }

  descartar() {
    throw new TransicionInvalida(`No se puede descartar una sesión ${this.nombre}`);
  }
}

class Abierta extends EstadoSesion {
  constructor() {
    super('abierta');
  }
  marcar() {
    return 'abierta';
  }
  pausar() {
    return 'pausada';
  }
  // Una abierta que dejó de estar en curso (otra pestaña) también se retoma.
  retomar() {
    return 'abierta';
  }
  cerrar() {
    return 'cerrada';
  }
  descartar() {
    return null; // la sesión deja de existir
  }
}

class Pausada extends EstadoSesion {
  constructor() {
    super('pausada');
  }
  retomar() {
    return 'abierta';
  }
  descartar() {
    return null;
  }
}

// Estado final (RN4): cada operación explica que el registro es inmutable.
class Cerrada extends EstadoSesion {
  constructor() {
    super('cerrada');
  }
  marcar() {
    throw new TransicionInvalida('La sesión está cerrada y no se puede modificar (RN4)');
  }
  pausar() {
    throw new TransicionInvalida('Solo se puede pausar una sesión abierta; esta está cerrada (RN4)');
  }
  retomar() {
    throw new TransicionInvalida('Una sesión cerrada no se puede retomar (RN4)');
  }
  cerrar() {
    throw new TransicionInvalida('La sesión ya está cerrada (RN4)');
  }
  descartar() {
    throw new TransicionInvalida('Una sesión cerrada no se puede descartar (RN4)');
  }
}

// Una instancia por estado: no guardan datos, así que se comparten.
const ESTADOS = Object.freeze({
  abierta: new Abierta(),
  pausada: new Pausada(),
  cerrada: new Cerrada(),
});

export const NOMBRES_ESTADO = Object.freeze(Object.keys(ESTADOS));

// Devuelve el objeto de estado de una sesión. Un estado desconocido (datos
// corruptos) se trata como cerrado: no se modifica nada que no se entiende.
export function estadoDe(sesion) {
  return ESTADOS[sesion?.estado] ?? ESTADOS.cerrada;
}
