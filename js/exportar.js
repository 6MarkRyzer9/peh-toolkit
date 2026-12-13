// exportar.js — exportación de sesiones a CSV y JSON (RF-11).
// CSV en UTF-8 con BOM y separador «;», para que Excel con configuración
// regional chilena lo abra directo (HU-05). Fechas en ISO 8601, tal como se
// guardaron: las nuevas, con la hora local y su desfase (fechas.js).
// Las funciones que generan el contenido son puras, para probarlas con Node;
// solo descargarArchivo toca el navegador.

import { CRITERIOS } from './motor.js';

export const COLUMNAS_CSV = [
  'id_sesion',
  'codigo_evaluado',
  'contexto',
  'fecha_inicio',
  'fecha_cierre',
  'c1',
  'c2',
  'c3',
  'c4',
  'peh',
  'criterios_fallidos',
  // Columnas nuevas: siempre al final, para no mover las anteriores (punto 2.6 b).
  'justificaciones',
  'version_catalogo',
  // Respuesta del evaluado (RF-14): texto libre, siempre la última columna.
  'respuesta_registrada',
];

// Convierte una sesión del almacén a los campos de exportación (tabla 1 de
// la ERS). Nunca incluye nombre, RUT ni contacto: solo el código (RNF-11).
function aRegistro(sesion) {
  return {
    id_sesion: sesion.id,
    codigo_evaluado: sesion.codigoEvaluado,
    contexto: sesion.contexto,
    fecha_inicio: sesion.fechaInicio,
    fecha_cierre: sesion.fechaCierre,
    c1: sesion.marcas.C1,
    c2: sesion.marcas.C2,
    c3: sesion.marcas.C3,
    c4: sesion.marcas.C4,
    peh: sesion.peh,
    criterios_fallidos: sesion.criteriosFallidos,
    // Causas de los 0 (punto 2.1), en orden de criterio. Solo viajan los
    // códigos del catálogo, nunca texto libre (RNF-11). Las sesiones sin
    // causas, o guardadas antes de esta función, salen vacías.
    justificaciones: CRITERIOS.map((c) => sesion.justificaciones?.[c]).filter(Boolean),
    version_catalogo: sesion.versionCatalogo ?? null,
    // Las sesiones guardadas antes de RF-14 no la tienen: sale vacía (null).
    respuesta_registrada: sesion.respuestaRegistrada ?? null,
  };
}

// Inyección de fórmulas: Excel ejecuta como fórmula un texto que empieza con
// =, +, -, @, tabulación o retorno de carro. Con un apóstrofo delante se
// muestra como texto. Importa desde RF-14, la primera columna de texto libre;
// las demás nunca empiezan así, pero se protegen igual.
export function neutralizarFormula(texto) {
  return /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
}

// Encierra el valor en comillas solo si contiene separador, comillas o
// saltos de línea (regla estándar de CSV).
function escaparCsv(valor) {
  const texto = neutralizarFormula(String(valor ?? ''));
  return /[";\n\r]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function generarCsv(sesiones) {
  const filas = sesiones.map((sesion) => {
    const registro = aRegistro(sesion);
    registro.criterios_fallidos = registro.criterios_fallidos.join(',');
    registro.justificaciones = registro.justificaciones.join(',');
    return COLUMNAS_CSV.map((columna) => escaparCsv(registro[columna])).join(';');
  });
  // '﻿' es el BOM: le indica a Excel que el archivo viene en UTF-8.
  return `﻿${[COLUMNAS_CSV.join(';'), ...filas].join('\r\n')}`;
}

export function generarJson(sesiones) {
  return JSON.stringify(sesiones.map(aRegistro), null, 2);
}

// Formatos de exportación (patrón Strategy, GoF de comportamiento).
// Problema que resolvía: cada pantalla (resultado e historial) tenía un
// botón y un bloque de código por formato, con la extensión y el tipo MIME
// repetidos; agregar uno (por ejemplo, Excel, que pidió el formulario P6)
// obligaba a modificar las dos pantallas.
// Solución: cada formato es un objeto con la misma interfaz y las pantallas
// eligen uno por su nombre. Un formato nuevo es una entrada aquí y un botón
// con data-exportar="<nombre>" en index.html; las pantallas no cambian (OCP).
//   Interfaz de cada estrategia: { extension, tipoMime, generar(sesiones) }
export const FORMATOS_EXPORTACION = Object.freeze({
  csv: { extension: 'csv', tipoMime: 'text/csv;charset=utf-8', generar: generarCsv },
  json: { extension: 'json', tipoMime: 'application/json;charset=utf-8', generar: generarJson },
});

// Arma el archivo con la estrategia elegida. Función pura: se prueba en Node.
export function prepararExportacion(formato, sesiones, nombreBase) {
  // Object.hasOwn: solo los formatos registrados, no lo que todo objeto
  // hereda de JavaScript (un botón con data-exportar="toString", por ejemplo).
  const estrategia = Object.hasOwn(FORMATOS_EXPORTACION, formato) ? FORMATOS_EXPORTACION[formato] : null;
  if (!estrategia) {
    throw new Error(`Formato de exportación desconocido: ${String(formato)}`);
  }
  return {
    nombre: `${nombreBase}.${estrategia.extension}`,
    contenido: estrategia.generar(sesiones),
    tipoMime: estrategia.tipoMime,
  };
}

// Conecta cada botón con data-exportar dentro de `contenedor` con su
// formato. `obtener()` devuelve { sesiones, nombreBase } al momento del clic.
export function activarBotonesExportar(contenedor, obtener) {
  for (const boton of contenedor.querySelectorAll('[data-exportar]')) {
    boton.addEventListener('click', () => {
      const { sesiones, nombreBase } = obtener();
      const archivo = prepararExportacion(boton.dataset.exportar, sesiones, nombreBase);
      descargarArchivo(archivo.nombre, archivo.contenido, archivo.tipoMime);
    });
  }
}

// Descarga el contenido como archivo desde el navegador.
export function descargarArchivo(nombre, contenido, tipoMime) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipoMime }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
