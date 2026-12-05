// banco.js — carga de datos desde data/: las preguntas del banco
// (data/banco.json, RF-02), las micro-guías (data/microguias.json, RF-06) y
// el catálogo de justificaciones (data/justificaciones.json, punto 2.1).
// No toca la pantalla: así se puede probar con node --test.
// El banco se amplía editando el JSON, sin tocar código (RNF-09), o
// importando un archivo con el mismo formato desde la app (RF-13).
// Cada pregunta puede traer su marco (punto 2.3): el autor, la disciplina, el
// currículo, la postura o el código al que se acota. Es opcional, pero sin él
// no se puede resolver C3, así que al importar se avisa cuáles no lo tienen.

import { CRITERIOS } from './motor.js';
import { CONTEXTOS, leerBancoImportado } from './almacen.js';

export const TIPOS_LIPMAN = {
  proceso: 'Proceso',
  contrafactual: 'Contrafactual',
  justificacion: 'Justificación',
  clarificacion: 'Clarificación semántica',
};

export const LARGO_MAXIMO_TEXTO = 500;
export const LARGO_MAXIMO_MARCO = 200;

let bancoIncluido = null;
let microguias = null;
let justificaciones = null;

// Las dos familias de cada criterio en el catálogo (punto 2.1), con la letra
// que llevan sus códigos: C3-I01 es de incumplimiento y C3-N01, no evaluable.
const FAMILIAS = { incumplimiento: 'I', noEvaluable: 'N' };

// Banco incluido en la app. Se descarga una sola vez y queda en memoria.
async function cargarBancoIncluido() {
  if (!bancoIncluido) {
    const respuesta = await fetch('data/banco.json');
    if (!respuesta.ok) {
      throw new Error(`No se pudo cargar el banco de preguntas (HTTP ${respuesta.status})`);
    }
    bancoIncluido = (await respuesta.json()).preguntas;
  }
  return bancoIncluido;
}

// Banco en uso: el importado en este dispositivo (RF-13) o, si no hay
// ninguno o está dañado, el incluido en la app.
export async function obtenerBancoEnUso() {
  const importado = leerBancoImportado();
  const revision = importado ? validarBanco(importado) : null;
  if (revision?.ok) {
    return {
      origen: 'importado',
      preguntas: revision.preguntas,
      nombreArchivo: importado.nombreArchivo,
      importadoEl: importado.importadoEl,
    };
  }
  return { origen: 'incluido', preguntas: await cargarBancoIncluido() };
}

// Devuelve las preguntas activas del contexto pedido.
export async function cargarPreguntas(contexto) {
  const { preguntas } = await obtenerBancoEnUso();
  return preguntas.filter((p) => p.activa && p.contexto === contexto);
}

// Marco de una pregunta (punto 2.3), recortado, o null si no tiene: falta,
// es null o está en blanco.
export function marcoDe(pregunta) {
  const marco = pregunta?.marco;
  return typeof marco === 'string' && marco.trim() !== '' ? marco.trim() : null;
}

// Revisa un banco antes de importarlo (RF-13). Acepta el mismo formato que
// data/banco.json: { "preguntas": [ { id, contexto, tipo, texto, marco, activa } ] }.
// Función pura: devuelve los errores encontrados, numerados por pregunta, o
// las preguntas listas para usar (texto y marco recortados; «activa» vale
// true si falta; «marco» no aparece si la pregunta no tiene) junto con avisos
// que no impiden importar: contextos sin preguntas activas y preguntas
// activas sin marco.
export function validarBanco(datos) {
  const lista = datos?.preguntas;
  if (!Array.isArray(lista)) {
    return rechazo([
      'El archivo debe tener la forma { "preguntas": [ … ] }, igual que data/banco.json.',
    ]);
  }
  if (lista.length === 0) {
    return rechazo(['El banco no tiene preguntas.']);
  }

  const errores = [];
  const ids = new Set();
  const preguntas = lista.map((pregunta, indice) => {
    const n = `Pregunta ${indice + 1}`;
    if (typeof pregunta !== 'object' || pregunta === null || Array.isArray(pregunta)) {
      errores.push(`${n}: debe ser un objeto con id, contexto, tipo, texto y activa.`);
      return null;
    }
    const { contexto, tipo, activa } = pregunta;
    const id = typeof pregunta.id === 'string' ? pregunta.id.trim() : '';
    const texto = typeof pregunta.texto === 'string' ? pregunta.texto.trim() : '';
    const marco = marcoDe(pregunta);

    if (!id) {
      errores.push(`${n}: falta el «id».`);
    } else if (ids.has(id)) {
      errores.push(`${n}: el id «${id}» está repetido.`);
    }
    ids.add(id);
    if (!CONTEXTOS.includes(contexto)) {
      errores.push(`${n}: contexto «${String(contexto)}» no válido (usa aula, catedra o rrhh).`);
    }
    if (!Object.hasOwn(TIPOS_LIPMAN, tipo)) {
      errores.push(
        `${n}: tipo «${String(tipo)}» no válido ` +
          '(usa proceso, contrafactual, justificacion o clarificacion).',
      );
    }
    if (!texto) {
      errores.push(`${n}: falta el «texto».`);
    } else if (texto.length > LARGO_MAXIMO_TEXTO) {
      errores.push(`${n}: el texto supera los ${LARGO_MAXIMO_TEXTO} caracteres.`);
    }
    // Sin marco (o con null) se acepta: se avisa más abajo.
    if (typeof (pregunta.marco ?? '') !== 'string') {
      errores.push(`${n}: «marco» debe ser un texto.`);
    } else if (marco !== null && marco.length > LARGO_MAXIMO_MARCO) {
      errores.push(`${n}: el marco supera los ${LARGO_MAXIMO_MARCO} caracteres.`);
    }
    if (activa !== undefined && typeof activa !== 'boolean') {
      errores.push(`${n}: «activa» debe ser true o false.`);
    }
    return { id, contexto, tipo, texto, ...(marco ? { marco } : {}), activa: activa ?? true };
  });

  if (errores.length > 0) {
    return rechazo(errores);
  }

  const avisos = CONTEXTOS.filter(
    (contexto) => !preguntas.some((p) => p.activa && p.contexto === contexto),
  ).map(
    (contexto) =>
      `No hay preguntas activas para «${contexto}»: ahí la sesión empezará sin pregunta sugerida.`,
  );
  const activas = preguntas.filter((p) => p.activa);
  const sinMarco = activas.filter((p) => !p.marco).map((p) => p.id);
  if (sinMarco.length > 0) {
    avisos.push(avisoSinMarco(sinMarco, activas.length));
  }
  return { ok: true, errores: [], avisos, preguntas };
}

function rechazo(errores) {
  return { ok: false, errores, avisos: [], preguntas: [] };
}

// Una sola línea con las preguntas activas sin marco, para no llenar el
// mensaje con una por pregunta. Si ninguna lo tiene, no hace falta listarlas.
function avisoSinMarco(ids, totalActivas) {
  const consecuencia = 'Sin marco no se puede resolver C3: dilo en voz alta al preguntar.';
  if (ids.length === totalActivas) {
    return `Ninguna pregunta activa tiene «marco». ${consecuencia}`;
  }
  return (
    `Preguntas activas sin «marco» (${ids.length} de ${totalActivas}): ` +
    `${ids.join(', ')}. ${consecuencia}`
  );
}

// Cuenta las preguntas activas por contexto y tipo Lipman, para mostrar
// qué tiene el banco en uso (por ejemplo, 3 contextos × 4 tipos × 3).
export function resumirBanco(preguntas) {
  const resumen = {};
  for (const contexto of CONTEXTOS) {
    const porTipo = Object.fromEntries(Object.keys(TIPOS_LIPMAN).map((tipo) => [tipo, 0]));
    resumen[contexto] = { total: 0, porTipo };
  }
  for (const pregunta of preguntas) {
    const grupo = resumen[pregunta.contexto];
    if (pregunta.activa && grupo && Object.hasOwn(grupo.porTipo, pregunta.tipo)) {
      grupo.total += 1;
      grupo.porTipo[pregunta.tipo] += 1;
    }
  }
  return resumen;
}

// Devuelve { C1: { nombre, parrafos, ampliada }, ... }: cada párrafo es
// { etiqueta, texto }, con etiqueta opcional, y «ampliada» solo existe en
// los criterios que tienen versión ampliada (hoy, C3).
// Se descarga una sola vez y queda en memoria.
export async function cargarMicroguias() {
  if (!microguias) {
    const respuesta = await fetch('data/microguias.json');
    if (!respuesta.ok) {
      throw new Error(`No se pudieron cargar las micro-guías (HTTP ${respuesta.status})`);
    }
    microguias = (await respuesta.json()).criterios;
  }
  return microguias;
}

// Junta los párrafos de una micro-guía en una sola línea, para la pantalla
// de resultado: «Vale 1: … Vale 0: …» o, en C3, la pregunta guía seguida
// de «Contenido: …» y «Forma: …».
export function microguiaEnLinea(parrafos) {
  return parrafos
    .map(({ etiqueta, texto }) => (etiqueta ? `${etiqueta}: ${texto}` : texto))
    .join(' ');
}

// Catálogo de justificaciones (punto 2.1 del cliente). Se revisa al cargarlo,
// porque sus códigos quedan en registros que ya no se pueden cambiar (RN4).
// Si el archivo tiene errores, se rechaza con la lista de qué corregir, y la
// app sigue funcionando sin la lista de causas.
// Se descarga una sola vez y queda en memoria.
export async function cargarJustificaciones() {
  if (!justificaciones) {
    const respuesta = await fetch('data/justificaciones.json');
    if (!respuesta.ok) {
      throw new Error(`No se pudo cargar el catálogo de justificaciones (HTTP ${respuesta.status})`);
    }
    const revision = validarJustificaciones(await respuesta.json());
    if (!revision.ok) {
      throw new Error(`El catálogo de justificaciones tiene errores: ${revision.errores.join(' ')}`);
    }
    justificaciones = revision.catalogo;
  }
  return justificaciones;
}

// Revisa el catálogo: «version» es un entero mayor que 0, y C1 a C4 tienen
// sus dos familias, cada una con al menos una opción. Cada opción tiene un
// código único con su criterio, la letra de su familia y dos dígitos
// (C3-I01), un texto y, si quiere, un detalle.
// Función pura: devuelve los errores encontrados o el catálogo listo.
export function validarJustificaciones(datos) {
  const errores = [];
  if (!Number.isInteger(datos?.version) || datos.version < 1) {
    errores.push('«version» debe ser un número entero mayor que 0.');
  }

  const codigos = new Set();
  for (const criterio of CRITERIOS) {
    for (const [familia, letra] of Object.entries(FAMILIAS)) {
      const opciones = datos?.criterios?.[criterio]?.[familia];
      if (!Array.isArray(opciones) || opciones.length === 0) {
        errores.push(`${criterio}: falta la lista «${familia}» o está vacía.`);
        continue;
      }
      const forma = new RegExp(`^${criterio}-${letra}\\d{2}$`);
      opciones.forEach((opcion, indice) => {
        const donde = `${criterio}, ${familia}, opción ${indice + 1}`;
        const { codigo, texto, detalle } = opcion ?? {};
        if (typeof codigo !== 'string' || !forma.test(codigo)) {
          errores.push(`${donde}: el código debe tener la forma ${criterio}-${letra}01.`);
        } else if (codigos.has(codigo)) {
          errores.push(`${donde}: el código ${codigo} está repetido.`);
        }
        codigos.add(codigo);
        if (typeof texto !== 'string' || texto.trim() === '') {
          errores.push(`${donde}: falta el «texto».`);
        }
        if (detalle !== undefined && (typeof detalle !== 'string' || detalle.trim() === '')) {
          errores.push(`${donde}: «detalle» es opcional, pero si está debe tener texto.`);
        }
      });
    }
  }

  return errores.length > 0
    ? { ok: false, errores, catalogo: null }
    : { ok: true, errores: [], catalogo: datos };
}

// Texto de una causa a partir de su código. Si el catálogo no cargó o ya no
// trae ese código (por ejemplo, porque una versión nueva lo retiró), devuelve
// el mismo código: así el resultado muestra igual qué se eligió.
export function textoJustificacion(catalogo, codigo) {
  if (!catalogo) {
    return codigo;
  }
  for (const criterio of CRITERIOS) {
    for (const familia of Object.keys(FAMILIAS)) {
      const opcion = catalogo.criterios[criterio][familia].find((o) => o.codigo === codigo);
      if (opcion) {
        return opcion.texto;
      }
    }
  }
  return codigo;
}
