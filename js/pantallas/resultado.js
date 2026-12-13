// pantallas/resultado.js — pantalla de resultado: el código del evaluado
// destacado con «Copiar» (punto 2.5), el veredicto, el criterio o los
// criterios fallidos con su causa (punto 2.1) y su micro-guía, las cuatro
// marcas y la exportación a CSV y JSON (RF-08, RF-11, CU-09).

import { CRITERIOS } from '../motor.js';
import {
  cargarMicroguias,
  microguiaEnLinea,
  cargarJustificaciones,
  textoJustificacion,
} from '../banco.js';
import { activarBotonesExportar } from '../exportar.js';
import { diaLocal } from '../fechas.js';
import { activarCopiar } from '../codigo.js';
import { NOMBRES_CONTEXTO } from './crear-sesion.js';
import { NOMBRES_CRITERIOS, crearVersionAmpliada } from './sesion.js';

let sesionMostrada = null;

export function iniciarPantallaResultado({ alNuevaSesion }) {
  document.querySelector('#boton-nueva-sesion').addEventListener('click', alNuevaSesion);

  activarCopiar(
    document.querySelector('#boton-copiar-resultado'),
    () => sesionMostrada?.codigoEvaluado,
  );

  // Un botón por formato (data-exportar en index.html), patrón Strategy.
  activarBotonesExportar(document.querySelector('#pantalla-resultado'), () => ({
    sesiones: [sesionMostrada],
    nombreBase: nombreBase(),
  }));
}

// El nombre lleva el día local del cierre. Antes tomaba el día en UTC, y una
// sesión cerrada de noche en Chile (desde las 21:00) salía con el día siguiente.
function nombreBase() {
  const fecha = diaLocal(sesionMostrada.fechaCierre);
  return `peh-sesion-${sesionMostrada.codigoEvaluado}-${fecha}`;
}

export async function mostrarResultado(sesion) {
  sesionMostrada = sesion;
  const fecha = new Date(sesion.fechaCierre).toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  // El código va destacado en su tarjeta, así que no se repite en el subtítulo.
  document.querySelector('#resultado-info').textContent =
    `${NOMBRES_CONTEXTO[sesion.contexto]} · Cerrada ${fecha}`;
  document.querySelector('#resultado-codigo').textContent = sesion.codigoEvaluado;

  const tarjeta = document.querySelector('#veredicto-tarjeta');
  const aprobada = sesion.peh === 1;
  tarjeta.classList.toggle('veredicto-aprobado', aprobada);
  tarjeta.classList.toggle('veredicto-rechazado', !aprobada);
  tarjeta.querySelector('.veredicto-titulo').textContent = `Veredicto PEH = ${sesion.peh}`;
  tarjeta.querySelector('.veredicto-detalle').textContent = aprobada
    ? 'Explicabilidad demostrada'
    : 'No se demuestra explicabilidad';

  document.querySelector('#resultado-marcas').textContent = CRITERIOS.map(
    (criterio) => `${criterio} = ${sesion.marcas[criterio]}`,
  ).join('  ·  ');
  pintarRespuesta(sesion.respuestaRegistrada);

  // Micro-guía (CU-09) y texto de la causa (punto 2.1) de cada criterio
  // fallido. Si un archivo no carga, se muestran igual los criterios: sin la
  // guía, o con el código de la causa en vez de su texto.
  const [microguias, catalogo] = await Promise.all([
    cargarMicroguias().catch(avisarEnConsola),
    cargarJustificaciones().catch(avisarEnConsola),
  ]);

  const tarjetas = sesion.criteriosFallidos.map((criterio) =>
    tarjetaFallido(criterio, sesion.justificaciones?.[criterio], microguias, catalogo),
  );
  document.querySelector('#lista-fallidos').replaceChildren(...tarjetas);
}

// Respuesta del evaluado (RF-14), solo si se registró. textContent: el texto
// es libre y nunca se interpreta como HTML.
function pintarRespuesta(respuesta) {
  document.querySelector('#resultado-respuesta-texto').textContent = respuesta ?? '';
  document.querySelector('#resultado-respuesta').classList.toggle('oculto', !respuesta);
}

function avisarEnConsola(error) {
  console.warn(error);
  return null;
}

// Tarjeta de un criterio fallido: su nombre, la causa si se eligió una, la
// micro-guía en una línea y, si la tiene (hoy C3), la versión ampliada que se
// abre con un toque.
function tarjetaFallido(criterio, codigoCausa, microguias, catalogo) {
  const tarjeta = document.createElement('div');
  tarjeta.className = 'tarjeta fallido';
  const titulo = document.createElement('strong');
  titulo.textContent = `Falló: ${criterio} · ${NOMBRES_CRITERIOS[criterio]}`;
  tarjeta.append(titulo);

  // La causa es opcional: un 0 sin causa muestra solo el título y la guía.
  if (codigoCausa) {
    const causa = document.createElement('p');
    causa.className = 'causa-elegida';
    const etiqueta = document.createElement('strong');
    etiqueta.textContent = 'Causa:';
    causa.append(etiqueta, ' ', textoJustificacion(catalogo, codigoCausa));
    tarjeta.append(causa);
  }

  const guia = microguias?.[criterio];
  if (guia) {
    const detalle = document.createElement('p');
    detalle.className = 'microguia';
    detalle.textContent = `Micro-guía · ${microguiaEnLinea(guia.parrafos)}`;
    tarjeta.append(detalle);
    if (guia.ampliada) {
      tarjeta.append(crearVersionAmpliada(guia));
    }
  }
  return tarjeta;
}
