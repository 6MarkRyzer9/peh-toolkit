// pantallas/crear-sesion.js — pantalla «Crear sesión»: elegir contexto y el
// código del evaluado (RF-01). El código se genera solo al elegir el
// contexto, «Otro código» lo cambia y también se puede escribir uno a mano
// (punto 2.4 del cliente). También muestra las sesiones pausadas, con
// «Retomar» y «Descartar», y tiene respuesta táctil inspirada en Liquid
// Glass (js/tactil.js) sin cambiar el diseño en reposo.

import {
  crearSesion,
  listarSesiones,
  retomarSesion,
  descartarSesion,
  codigosUsados,
  PATRON_CODIGO,
  ErrorAlmacenamiento,
} from '../almacen.js';
import { generarCodigo } from '../codigo.js';
import {
  superficieTactil,
  campoVivo,
  gota,
  halo,
  entradaEscalonada,
  RESORTE_BOTON,
} from '../tactil.js';

export const NOMBRES_CONTEXTO = {
  aula: 'Aula escolar',
  catedra: 'Cátedra universitaria',
  rrhh: 'Entrevista técnica de RRHH',
};

let avisarRetomar = () => {};

export function iniciarCrearSesion({ alCrear, alRetomar }) {
  avisarRetomar = alRetomar;
  const formulario = document.querySelector('#form-crear-sesion');
  const campoCodigo = document.querySelector('#codigo-evaluado');
  const botonOtroCodigo = document.querySelector('#boton-otro-codigo');
  const avisoRepetido = document.querySelector('#aviso-codigo-repetido');
  const botonCrear = document.querySelector('#boton-crear');

  function leerContexto() {
    const marcado = formulario.querySelector('input[name="contexto"]:checked');
    return marcado ? marcado.value : null;
  }

  // Habilita «Crear sesión» y avisa si el código ya está en una sesión de
  // este dispositivo. El aviso no bloquea, porque la misma persona puede
  // tener varias sesiones (figura 5 de la ERS); falta que el cliente lo
  // confirme. Un código generado nunca lo activa: no repite ninguno.
  function actualizarEstado() {
    const codigo = campoCodigo.value.trim().toUpperCase();
    const codigoOk = PATRON_CODIGO.test(codigo);
    botonCrear.disabled = !(leerContexto() && codigoOk);
    avisoRepetido.classList.toggle('oculto', !(codigoOk && codigosUsados().has(codigo)));
  }

  // Pone en el campo un código nuevo, distinto de los guardados y también
  // del que ya estaba en el campo, para que «Otro código» siempre lo cambie.
  function ponerCodigoNuevo() {
    const usados = codigosUsados();
    usados.add(campoCodigo.value.trim().toUpperCase());
    campoCodigo.value = generarCodigo(usados);
    actualizarEstado();
  }

  formulario.addEventListener('input', actualizarEstado);
  botonOtroCodigo.addEventListener('click', ponerCodigoNuevo);

  // Respuesta táctil: las tarjetas de contexto y los botones se comprimen al
  // presionar y rebotan al soltar (los botones, más profundo); el campo de
  // código responde al enfocar y al escribir.
  for (const opcion of formulario.querySelectorAll('.opcion')) {
    superficieTactil(opcion);
  }
  for (const boton of [botonOtroCodigo, botonCrear]) {
    superficieTactil(boton, { compresion: 0.96, profundidad: 0.25, resorte: RESORTE_BOTON });
  }
  campoVivo(campoCodigo);

  // Al elegir un contexto: «gota» en el botón de radio y brillo en el borde.
  // Si el campo está vacío, el código se llena solo: crear una sesión toma
  // dos toques, el contexto y «Crear sesión» (punto 2.4). Cambiar de contexto
  // no pisa un código que ya esté escrito o generado.
  formulario.addEventListener('change', (evento) => {
    if (evento.target.name === 'contexto') {
      gota(evento.target);
      halo(evento.target.closest('.opcion'));
      if (campoCodigo.value.trim() === '') {
        ponerCodigoNuevo();
      }
    }
  });

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    let sesion;
    try {
      sesion = crearSesion({
        contexto: leerContexto(),
        codigoEvaluado: campoCodigo.value,
      });
    } catch (error) {
      avisarSiNoSeGuardo(error, 'No se creó la sesión.');
      return;
    }
    formulario.reset();
    actualizarEstado();
    alCrear(sesion);
  });

  // «Retomar» y «Descartar» de las sesiones pausadas, por delegación.
  document.querySelector('#lista-pausadas').addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) {
      return;
    }
    const id = boton.closest('[data-id]').dataset.id;
    if (boton.dataset.accion === 'retomar') {
      let retomada;
      try {
        retomada = retomarSesion(id);
      } catch (error) {
        avisarSiNoSeGuardo(error, 'La sesión sigue en pausa.');
        return;
      }
      avisarRetomar(retomada);
      return;
    }
    const seguro = window.confirm('¿Descartar esta sesión pausada y todas sus marcas?');
    if (seguro) {
      try {
        descartarSesion(id);
      } catch (error) {
        avisarSiNoSeGuardo(error, 'La sesión sigue en pausa.');
      }
      pintarPausadas();
    }
  });

  actualizarEstado();
}

// Si el navegador no deja guardar, lo avisa sin perder nada de lo que ya
// estaba guardado (CU-07, flujo 6a). Cualquier otro error se deja pasar.
function avisarSiNoSeGuardo(error, consecuencia) {
  if (!(error instanceof ErrorAlmacenamiento)) {
    throw error;
  }
  window.alert(`${error.message} ${consecuencia}`);
}

// Se llama cada vez que se vuelve a esta pantalla, para que la lista
// de pausadas esté siempre al día. Sus elementos entran escalonados.
export function abrirCrearSesion() {
  pintarPausadas();
  entradaEscalonada(elementosDeEntrada());
}

// Elementos que aparecen uno tras otro al mostrar la pantalla, de arriba abajo.
function elementosDeEntrada() {
  const pantalla = document.querySelector('#pantalla-crear');
  return [
    ...pantalla.querySelectorAll(':scope > h1, :scope > .subtitulo'),
    pantalla.querySelector('legend'),
    ...pantalla.querySelectorAll('.opcion'),
    document.querySelector('#codigo-evaluado').closest('.campo'),
    document.querySelector('#boton-crear'),
    ...document.querySelectorAll('#lista-pausadas > *'),
    ...pantalla.querySelectorAll(':scope > .boton-enlace'),
  ].filter(Boolean);
}

function pintarPausadas() {
  const pausadas = listarSesiones().filter((sesion) => sesion.estado === 'pausada');
  const contenedor = document.querySelector('#lista-pausadas');

  if (pausadas.length === 0) {
    contenedor.innerHTML = '';
    return;
  }

  const items = pausadas
    .map((sesion) => {
      const inicio = new Date(sesion.fechaInicio).toLocaleString('es-CL', {
        dateStyle: 'short',
        timeStyle: 'short',
      });
      const marcados = Object.values(sesion.marcas).filter(
        (valor) => valor === 1 || valor === 0,
      ).length;
      return `
      <div class="tarjeta sesion-item" data-id="${sesion.id}">
        <div class="sesion-item-info">
          <strong>${sesion.codigoEvaluado}</strong> · ${NOMBRES_CONTEXTO[sesion.contexto]}
          <span class="sesion-item-detalle">Iniciada ${inicio} · ${marcados} de 4 criterios marcados</span>
        </div>
        <div class="pausada-acciones">
          <button type="button" data-accion="retomar">Retomar</button>
          <button type="button" data-accion="descartar" class="boton-enlace enlace-en-tarjeta">
            Descartar
          </button>
        </div>
      </div>`;
    })
    .join('');

  contenedor.innerHTML = `<h2 class="titulo-pausadas">Sesiones en pausa</h2>${items}`;
}
