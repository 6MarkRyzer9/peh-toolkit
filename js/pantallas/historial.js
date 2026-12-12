// pantallas/historial.js — historial de sesiones cerradas con filtros por
// fecha, contexto y código, y exportación de lo filtrado (RF-10, RF-11).

import { listarSesiones, filtrarHistorial } from '../almacen.js';
import { exportarSesiones } from '../exportar.js';
import { diaLocal, compararFechas } from '../fechas.js';
import { NOMBRES_CONTEXTO } from './crear-sesion.js';

let filtradas = [];

export function iniciarPantallaHistorial({ alVolver }) {
  document.querySelector('#boton-volver-historial').addEventListener('click', alVolver);

  const filtros = document.querySelector('#filtros-historial');
  filtros.addEventListener('submit', (evento) => evento.preventDefault());
  filtros.addEventListener('input', pintarHistorial);

  // Cada botón dice su formato (data-formato); exportar.js sabe cómo generarlo.
  for (const boton of document.querySelectorAll('#pantalla-historial [data-formato]')) {
    boton.addEventListener('click', () => {
      exportarSesiones(boton.dataset.formato, filtradas, nombreBase());
    });
  }
}

export function abrirHistorial() {
  pintarHistorial();
}

// Con el día local de hoy, no el de UTC (que de noche ya es mañana).
// Va sin extensión: la pone el formato.
function nombreBase() {
  return `peh-sesiones-${diaLocal()}`;
}

function leerFiltros() {
  return {
    desde: document.querySelector('#filtro-desde').value,
    hasta: document.querySelector('#filtro-hasta').value,
    contexto: document.querySelector('#filtro-contexto').value,
    codigo: document.querySelector('#filtro-codigo').value,
  };
}

function pintarHistorial() {
  // Más recientes primero, comparando el instante y no el texto: conviven
  // fechas viejas con «Z» y nuevas con desfase (punto 2.6 b del cliente).
  filtradas = filtrarHistorial(listarSesiones(), leerFiltros())
    .sort((a, b) => compararFechas(b.fechaCierre, a.fechaCierre));

  const resumen = document.querySelector('#historial-resumen');
  resumen.textContent =
    filtradas.length === 0
      ? 'No hay sesiones cerradas que coincidan con los filtros.'
      : `${filtradas.length} ${filtradas.length === 1 ? 'sesión cerrada' : 'sesiones cerradas'}.`;

  document.querySelector('#lista-historial').innerHTML = filtradas
    .map((sesion) => {
      const fecha = new Date(sesion.fechaCierre).toLocaleString('es-CL', {
        dateStyle: 'short',
        timeStyle: 'short',
      });
      const detalle =
        sesion.peh === 1
          ? 'Explicabilidad demostrada'
          : `Falló: ${sesion.criteriosFallidos.join(', ')}`;
      return `
      <div class="tarjeta sesion-item">
        <div class="sesion-item-info">
          <strong>${sesion.codigoEvaluado}</strong> · ${NOMBRES_CONTEXTO[sesion.contexto]}
          <span class="sesion-item-detalle">${fecha} · ${detalle}</span>
        </div>
        <span class="insignia ${sesion.peh === 1 ? 'insignia-1' : 'insignia-0'}">
          PEH = ${sesion.peh}
        </span>
      </div>`;
    })
    .join('');

  const sinDatos = filtradas.length === 0;
  for (const boton of document.querySelectorAll('#pantalla-historial [data-formato]')) {
    boton.disabled = sinDatos;
  }
}
