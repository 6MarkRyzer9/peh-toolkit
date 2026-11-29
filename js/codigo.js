// codigo.js — código del evaluado generado solo (punto 2.4 del cliente).
// Cuatro caracteres de un alfabeto de 30 símbolos, sin los que se confunden
// al leerlos o dictarlos (I, L, O, U, 0 y 1): 30⁴ = 810.000 códigos.
// generarCodigo no toca el DOM ni el almacenamiento: los códigos ya usados y
// el azar llegan como parámetros, para probarla con Node. Solo activarCopiar
// toca el navegador.

export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const LARGO_CODIGO = 4;

// Tope de intentos para no quedar en un ciclo sin fin si algún día no
// quedara un código libre. Con las 500 sesiones de RNF-03, cada intento
// choca con probabilidad 500 / 810.000: casi siempre basta el primero.
const INTENTOS_MAXIMOS = 1000;

// Entero al azar entre 0 y n - 1, con el generador del navegador
// (crypto.getRandomValues), que funciona sin internet. 2³² no es múltiplo
// de 30, así que algunos símbolos tienen un caso más entre 143 millones:
// una diferencia que no se nota.
function enteroAlAzar(n) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}

// Devuelve un código que no está entre los usados (los códigos guardados en
// este dispositivo). Sin esa revisión, con 500 sesiones la probabilidad de
// que dos compartan código ronda el 14 %.
export function generarCodigo(usados = [], azar = enteroAlAzar) {
  const ocupados = new Set([...usados].map((codigo) => String(codigo).toUpperCase()));
  for (let intento = 0; intento < INTENTOS_MAXIMOS; intento += 1) {
    let codigo = '';
    for (let posicion = 0; posicion < LARGO_CODIGO; posicion += 1) {
      codigo += ALFABETO_CODIGO[azar(ALFABETO_CODIGO.length)];
    }
    if (!ocupados.has(codigo)) {
      return codigo;
    }
  }
  throw new Error('No se encontró un código libre: escribe uno a mano.');
}

// «Copiar» del código destacado, en la sesión y en el resultado (punto 2.5).
// El portapapeles funciona sin internet, pero el navegador lo permite solo en
// páginas seguras (https, como GitHub Pages, o localhost). Si no se puede, el
// botón lo dice y el código sigue a la vista para anotarlo a mano.
export function activarCopiar(boton, leerCodigo) {
  const textoOriginal = boton.textContent.trim();
  let temporizador = null;

  boton.addEventListener('click', async () => {
    const codigo = leerCodigo();
    if (!codigo) {
      return;
    }
    let copiado = true;
    try {
      await navigator.clipboard.writeText(codigo);
    } catch {
      copiado = false;
    }
    // El resultado se indica con texto, no solo con color (RNF-14).
    boton.textContent = copiado ? 'Copiado' : 'No se pudo copiar';
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      boton.textContent = textoOriginal;
    }, 2000);
  });
}
