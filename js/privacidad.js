// privacidad.js — detecta datos personales en un texto (RN5, RNF-11).
// La app guarda solo un código anónimo del evaluado. Antes, un código escrito
// a mano como 123456785 (un RUT sin puntos ni guion) o 912345678 (un
// celular) pasaba la validación de «letras y números». Esta función lo
// detecta para rechazarlo. La reutilizará la etiqueta contextual (tarea 10)
// cuando el cliente apruebe la RN8.
// Funciones puras, sin red: se prueban con Node.

// Devuelve 'un RUT', 'un teléfono', 'un correo' o null.
export function detectarDatoPersonal(texto) {
  if (typeof texto !== 'string' || texto.trim() === '') {
    return null;
  }
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(texto)) {
    return 'un correo';
  }
  if (contieneRut(texto)) {
    return 'un RUT';
  }
  if (contieneTelefono(texto)) {
    return 'un teléfono';
  }
  return null;
}

// RUT chileno: 7 u 8 dígitos y un dígito verificador (0-9 o K), con o sin
// puntos y guion. Solo cuenta si el verificador es correcto (módulo 11), para
// no rechazar códigos que solo se parecen.
function contieneRut(texto) {
  const candidatos = texto.match(/(?<![\d.])\d{1,2}\.?\d{3}\.?\d{3}\s*-?\s*[\dkK](?![\dkK])/g) ?? [];
  return candidatos.some((candidato) => {
    const limpio = candidato.replace(/[.\s-]/g, '').toUpperCase();
    return /^\d{7,8}[\dK]$/.test(limpio) && digitoVerificador(limpio.slice(0, -1)) === limpio.at(-1);
  });
}

export function digitoVerificador(cuerpo) {
  let suma = 0;
  let factor = 2;
  for (const digito of [...cuerpo].reverse()) {
    suma += Number(digito) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) {
    return '0';
  }
  return resto === 10 ? 'K' : String(resto);
}

// Teléfono chileno: 9 dígitos que empiezan con 9 (celular) o 2 (fijo de
// Santiago), con o sin +56 y espacios. Sin otros dígitos pegados: 10
// dígitos seguidos no son un teléfono chileno.
function contieneTelefono(texto) {
  const candidatos = texto.match(/(?<!\d)(?:\+?56[\s-]?)?[29](?:[\s-]?\d){8}(?!\d)/g) ?? [];
  return candidatos.some((candidato) => {
    const digitos = candidato.replace(/\D/g, '');
    const nacional = digitos.startsWith('56') && digitos.length === 11 ? digitos.slice(2) : digitos;
    return /^[29]\d{8}$/.test(nacional);
  });
}
