// servicio-evaluacion.js — punto de entrada único de las pantallas para
// el veredicto y el cierre (patrón Facade, GoF estructural).
//
// Problema que resuelve: cerrar una sesión (CU-07) involucra cuatro piezas:
// el motor (RN1, RN3), los estados de la sesión (RN4), el almacén y la
// confirmación del guardado en IndexedDB. Antes, la pantalla de sesión
// calculaba el veredicto, se lo pasaba al almacén y armaba el respaldo por
// su cuenta: la regla de negocio vivía en la interfaz, y si una pantalla se
// equivocaba podía guardar PEH = 1 con un criterio en 0.
//
// Solución: las pantallas llaman a estas tres funciones y no conocen el
// orden ni las piezas de abajo. Si mañana el cierre necesita, por ejemplo,
// pedir una segunda opinión para C3, se cambia aquí y no en la pantalla.
//
// Principios: SRP (la interfaz solo muestra; las reglas quedan abajo) y DIP
// (la pantalla depende de esta fachada, no del motor ni del almacenamiento).

import { calcularVeredicto } from './motor.js';
import { cerrarSesion, confirmarGuardado } from './almacen.js';
import { fechaHoraLocal } from './fechas.js';

// Veredicto según las marcas actuales, sin guardar nada: lo que la pantalla
// muestra mientras se evalúa («Falta: C4», «PEH: 0 · falló C3»).
export function veredictoProvisional(sesion) {
  return calcularVeredicto(sesion.marcas);
}

// Cierra la sesión con el veredicto que calcula el almacén (RN1) y espera a
// que quede guardada en el dispositivo. Si no se pudo guardar, lanza
// ErrorAlmacenamiento y la sesión sigue abierta, con sus marcas (CU-07, 6a).
export async function cerrarEvaluacion(idSesion) {
  const cerrada = cerrarSesion(idSesion);
  await confirmarGuardado();
  return cerrada;
}

// Copia de la sesión con el veredicto calculado, para descargarla como
// respaldo cuando el cierre no se pudo guardar. No modifica nada.
export function respaldoDeCierre(sesion) {
  const veredicto = calcularVeredicto(sesion.marcas);
  return {
    ...structuredClone(sesion),
    fechaCierre: fechaHoraLocal(),
    peh: veredicto.peh,
    criteriosFallidos: veredicto.fallidos,
  };
}
