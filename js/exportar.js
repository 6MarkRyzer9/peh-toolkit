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
  };
}

// Encierra el valor en comillas solo si contiene separador, comillas o
// saltos de línea (regla estándar de CSV).
function escaparCsv(valor) {
  const texto = String(valor ?? '');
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

// Formatos de exportación (patrón Estrategia). Cada formato sabe generar su
// contenido y con qué extensión y tipo se descarga. Las pantallas no conocen
// los formatos: cada botón dice el suyo con `data-formato`. Así, agregar uno
// nuevo (por ejemplo, TSV) es sumar una entrada aquí y un botón en
// index.html, sin tocar resultado.js ni historial.js (principio abierto/cerrado).
export const FORMATOS = Object.freeze({
  csv: Object.freeze({ extension: 'csv', tipoMime: 'text/csv;charset=utf-8', generar: generarCsv }),
  json: Object.freeze({
    extension: 'json',
    tipoMime: 'application/json;charset=utf-8',
    generar: generarJson,
  }),
});

// Arma el archivo de un formato sin tocar el navegador (por eso se prueba con
// Node). `nombreBase` va sin extensión: la pone el formato.
export function prepararExportacion(formato, sesiones, nombreBase) {
  const estrategia = Object.hasOwn(FORMATOS, formato) ? FORMATOS[formato] : null;
  if (!estrategia) {
    throw new Error(`Formato de exportación desconocido: ${String(formato)}`);
  }
  return {
    nombre: `${nombreBase}.${estrategia.extension}`,
    contenido: estrategia.generar(sesiones),
    tipoMime: estrategia.tipoMime,
  };
}

// Exporta y descarga en el formato pedido.
export function exportarSesiones(formato, sesiones, nombreBase) {
  const { nombre, contenido, tipoMime } = prepararExportacion(formato, sesiones, nombreBase);
  descargarArchivo(nombre, contenido, tipoMime);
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
