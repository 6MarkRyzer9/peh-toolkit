// pantallas/sesion.js — pantalla de sesión: marcas C1-C4 con botones 1 y 0,
// corrección mientras la sesión está abierta, estado del veredicto (RF-04,
// RF-05, RN3) y cierre con confirmación (CU-07). Cada marca se guarda al
// instante (RNF-08). Incluye la pregunta sugerida con «Otra», «Editar» y
// «Agregar» (RF-02, RF-03): ediciones solo para la sesión, sin tocar el
// banco (RN7), las micro-guías con el botón «?» (RF-06), «Pausar» para
// retomar la sesión más tarde desde la pantalla «Crear sesión» y el código
// del evaluado con «Copiar», para anotarlo en la pauta (punto 2.5).
// Al marcar 0 aparece la lista opcional de causas del catálogo (punto 2.1).
// En pantalla se llaman «causas» y no «justificaciones», para no
// confundirlas con el tipo Lipman «Justificación» de la pregunta.

import { CRITERIOS, calcularVeredicto } from '../motor.js';
import {
  guardarMarca,
  guardarJustificacion,
  cerrarSesion,
  pausarSesion,
  ErrorAlmacenamiento,
} from '../almacen.js';
import {
  cargarPreguntas,
  cargarMicroguias,
  cargarJustificaciones,
  TIPOS_LIPMAN,
} from '../banco.js';
import { generarJson, descargarArchivo } from '../exportar.js';
import { fechaHoraLocal } from '../fechas.js';
import { activarCopiar } from '../codigo.js';
import { NOMBRES_CONTEXTO } from './crear-sesion.js';

export const NOMBRES_CRITERIOS = {
  C1: 'Apropiación del Lenguaje',
  C2: 'Reconstrucción Lógica',
  C3: 'Adecuación Disciplinar',
  C4: 'Responsabilidad Agéntica',
};

let sesion = null;
let avisarPausa = () => {};
let avisarCierre = () => {};

// Estado de la pregunta sugerida. Vive solo en memoria: la sesión no guarda
// qué se preguntó (requisito futuro) y las ediciones no tocan el banco (RN7).
let preguntas = [];
let indicePregunta = 0;
let textoPersonalizado = null;
let tipoPersonalizado = null; // tipo Lipman de la pregunta editada o agregada
let preguntaAgregada = false;
let modoEditor = null; // 'editar' | 'agregar' | null
let microguias = null; // micro-guías de los criterios (RF-06)
let catalogo = null; // catálogo de causas de un 0 (punto 2.1)

export function iniciarPantallaSesion({ alPausar, alCerrar }) {
  avisarPausa = alPausar;
  avisarCierre = alCerrar;
  construirCriterios();

  // Opciones del tipo Lipman para «Agregar», tomadas de banco.js para no
  // repetir la lista en el HTML.
  document.querySelector('#pregunta-tipo-campo').insertAdjacentHTML(
    'beforeend',
    Object.entries(TIPOS_LIPMAN)
      .map(([clave, nombre]) => `<option value="${clave}">${nombre}</option>`)
      .join(''),
  );

  document.querySelector('#lista-criterios').addEventListener('click', (evento) => {
    if (!sesion) {
      return;
    }
    const criterio = evento.target.closest('.criterio')?.dataset.criterio;
    const botonGuia = evento.target.closest('.boton-guia');
    if (botonGuia) {
      alternarGuia(criterio, botonGuia);
      return;
    }
    const botonMarca = evento.target.closest('.boton-marca');
    if (botonMarca) {
      marcar(criterio, Number(botonMarca.dataset.valor));
      return;
    }
    const botonCausa = evento.target.closest('.boton-causa');
    if (botonCausa) {
      elegirCausa(criterio, botonCausa.dataset.codigo);
    }
  });

  // Las micro-guías se cargan una vez al entrar a la pantalla (RF-06).
  cargarMicroguias()
    .then((guias) => {
      microguias = guias;
    })
    .catch((error) => console.warn(error));

  // El catálogo de causas, también una vez (punto 2.1). Si no carga o tiene
  // errores, marcar 0 funciona igual, solo que sin la lista.
  cargarJustificaciones()
    .then((cargado) => {
      catalogo = cargado;
      llenarCausas();
      if (sesion) {
        pintar();
      }
    })
    .catch((error) => console.warn(error));

  // Atajos de teclado (RNF-14): 1-4 marcan «cumple», Shift+1-4 «no cumple»
  // y C intenta cerrar la sesión.
  document.addEventListener('keydown', (evento) => {
    if (!sesion || pantallaOculta() || evento.target.matches('input, textarea, select')) {
      return;
    }
    if (evento.code === 'KeyC') {
      evento.preventDefault();
      intentarCerrar();
      return;
    }
    const digito = /^(?:Digit|Numpad)([1-4])$/.exec(evento.code);
    if (!digito) {
      return;
    }
    evento.preventDefault();
    marcar(`C${digito[1]}`, evento.shiftKey ? 0 : 1);
  });

  document.querySelector('#boton-cerrar').addEventListener('click', intentarCerrar);

  activarCopiar(document.querySelector('#boton-copiar-sesion'), () => sesion?.codigoEvaluado);

  // Pregunta sugerida (RF-02, RF-03).
  document.querySelector('#boton-otra').addEventListener('click', () => {
    textoPersonalizado = null;
    tipoPersonalizado = null;
    preguntaAgregada = false;
    if (preguntas.length > 0) {
      indicePregunta = (indicePregunta + 1) % preguntas.length;
    }
    cerrarEditor();
    mostrarPregunta();
  });

  document.querySelector('#boton-editar').addEventListener('click', () => {
    abrirEditor('editar', document.querySelector('#pregunta-texto').textContent);
  });

  document.querySelector('#boton-agregar').addEventListener('click', () => {
    abrirEditor('agregar', '');
  });

  document.querySelector('#boton-usar').addEventListener('click', () => {
    const texto = document.querySelector('#pregunta-campo').value.trim();
    if (!texto) {
      return;
    }
    // Al agregar, el tipo es el que se eligió (o ninguno); al editar, la
    // pregunta conserva el tipo que tenía.
    tipoPersonalizado =
      modoEditor === 'agregar'
        ? document.querySelector('#pregunta-tipo-campo').value || null
        : tipoMostrado();
    textoPersonalizado = texto;
    preguntaAgregada = modoEditor === 'agregar';
    cerrarEditor();
    mostrarPregunta();
  });

  document.querySelector('#boton-cancelar-edicion').addEventListener('click', cerrarEditor);

  // Pausar guarda la sesión tal como va para retomarla después. Es
  // reversible, así que no pide confirmación.
  document.querySelector('#boton-pausar').addEventListener('click', () => {
    if (!sesion) {
      return;
    }
    try {
      pausarSesion(sesion.id);
    } catch (error) {
      avisarSiNoSeGuardo(error, 'La sesión sigue abierta.');
      return;
    }
    sesion = null;
    avisarPausa();
  });
}

// Si el navegador no deja guardar, lo avisa sin perder nada de lo que ya
// estaba guardado (CU-07, flujo 6a). Cualquier otro error se deja pasar.
function avisarSiNoSeGuardo(error, consecuencia) {
  if (!(error instanceof ErrorAlmacenamiento)) {
    throw error;
  }
  window.alert(`${error.message} ${consecuencia}`);
}

export function abrirSesion(nueva) {
  sesion = nueva;
  pintar();
  prepararPreguntas();
}

async function prepararPreguntas() {
  preguntas = [];
  indicePregunta = 0;
  textoPersonalizado = null;
  tipoPersonalizado = null;
  preguntaAgregada = false;
  cerrarEditor();
  try {
    preguntas = await cargarPreguntas(sesion.contexto);
  } catch (error) {
    console.warn(error);
  }
  mostrarPregunta();
}

function mostrarPregunta() {
  const tipo = document.querySelector('#pregunta-tipo');
  const texto = document.querySelector('#pregunta-texto');

  if (textoPersonalizado) {
    const origen = preguntaAgregada ? 'Pregunta propia' : 'Pregunta editada';
    const nombreTipo = tipoPersonalizado ? ` · ${TIPOS_LIPMAN[tipoPersonalizado]}` : '';
    tipo.textContent = `${origen}${nombreTipo} · solo esta sesión`;
    texto.textContent = textoPersonalizado;
  } else if (preguntas.length > 0) {
    const pregunta = preguntas[indicePregunta];
    tipo.textContent = `Pregunta sugerida · ${TIPOS_LIPMAN[pregunta.tipo]}`;
    texto.textContent = pregunta.texto;
  } else {
    tipo.textContent = 'Banco de preguntas';
    texto.textContent =
      'No hay preguntas para este contexto. Puedes agregar una con «Agregar».';
  }
}

// Tipo Lipman de la pregunta que está en pantalla, o null si no tiene.
function tipoMostrado() {
  if (textoPersonalizado) {
    return tipoPersonalizado;
  }
  return preguntas[indicePregunta]?.tipo ?? null;
}

function abrirEditor(modo, textoInicial) {
  modoEditor = modo;
  const campo = document.querySelector('#pregunta-campo');
  campo.value = textoInicial;
  // El selector de tipo aparece solo al agregar (CU-03, flujo 1a).
  document.querySelector('#pregunta-tipo-elegir').classList.toggle('oculto', modo !== 'agregar');
  document.querySelector('#pregunta-tipo-campo').value = '';
  document.querySelector('#pregunta-editor').classList.remove('oculto');
  document.querySelector('#pregunta-acciones').classList.add('oculto');
  campo.focus();
}

function cerrarEditor() {
  modoEditor = null;
  document.querySelector('#pregunta-editor').classList.add('oculto');
  document.querySelector('#pregunta-acciones').classList.remove('oculto');
}

function pantallaOculta() {
  return document.querySelector('#pantalla-sesion').classList.contains('oculto');
}

function marcar(criterio, valor) {
  try {
    sesion = guardarMarca(sesion.id, criterio, valor);
  } catch (error) {
    avisarSiNoSeGuardo(error, `La marca de ${criterio} no se guardó.`);
    return;
  }
  pintar();
}

// Un toque elige la causa del 0; tocar la elegida la quita, porque es
// opcional (punto 2.1, paso 4). Nunca cambia la marca ni el veredicto.
function elegirCausa(criterio, codigo) {
  const nueva = sesion.justificaciones?.[criterio] === codigo ? null : codigo;
  try {
    sesion = guardarJustificacion(sesion.id, criterio, nueva, catalogo.version);
  } catch (error) {
    avisarSiNoSeGuardo(error, `La causa de ${criterio} no se guardó.`);
    return;
  }
  pintar();
}

// CU-07: pide confirmar, calcula el veredicto con el motor y guarda la
// sesión como registro inmutable. Solo procede con los cuatro criterios
// marcados (RN3): antes de eso el botón está deshabilitado.
// A prueba de doble toque (punto 2.6 a del cliente): si la sesión ya se
// cerró no hace nada, y el botón se deshabilita apenas se confirma. Además,
// el almacén rechaza un segundo cierre de la misma sesión (RN4).
function intentarCerrar() {
  if (!sesion) {
    return;
  }
  const resultado = calcularVeredicto(sesion.marcas);
  if (!resultado.completo) {
    return;
  }
  const seguro = window.confirm(
    'Se calculará el veredicto y el registro no se podrá modificar. ¿Cerrar la sesión?',
  );
  if (!seguro) {
    return;
  }
  const botonCerrar = document.querySelector('#boton-cerrar');
  botonCerrar.disabled = true;
  let cerrada;
  try {
    cerrada = cerrarSesion(sesion.id, {
      peh: resultado.peh,
      criteriosFallidos: resultado.fallidos,
    });
  } catch (error) {
    if (!(error instanceof ErrorAlmacenamiento)) {
      throw error;
    }
    // No se pudo guardar: la sesión sigue abierta y se puede volver a intentar.
    botonCerrar.disabled = false;
    ofrecerRespaldo(error, resultado);
    return;
  }
  sesion = null;
  avisarCierre(cerrada);
}

// CU-07, flujo 6a: si el cierre no se pudo guardar, la sesión sigue abierta
// y editable, y se ofrece descargar un respaldo JSON con las marcas y el
// veredicto para no perder la evaluación.
function ofrecerRespaldo(error, resultado) {
  const respaldar = window.confirm(
    `${error.message} La sesión sigue abierta y no se descartó.\n\n` +
      '¿Descargar ahora un respaldo JSON con las marcas y el veredicto?',
  );
  if (!respaldar) {
    return;
  }
  const respaldo = {
    ...sesion,
    fechaCierre: fechaHoraLocal(),
    peh: resultado.peh,
    criteriosFallidos: resultado.fallidos,
  };
  descargarArchivo(
    `peh-respaldo-${sesion.codigoEvaluado}.json`,
    generarJson([respaldo]),
    'application/json;charset=utf-8',
  );
}

function construirCriterios() {
  const contenedor = document.querySelector('#lista-criterios');
  contenedor.innerHTML = CRITERIOS.map(
    (criterio) => `
    <div class="tarjeta criterio" data-criterio="${criterio}">
      <div class="criterio-fila">
        <div class="criterio-info">
          <span class="criterio-codigo">${criterio}</span>
          <span class="criterio-nombre">${NOMBRES_CRITERIOS[criterio]}</span>
          <span class="criterio-estado" data-estado>sin evaluar</span>
        </div>
        <div class="botones-marca" role="group" aria-label="Marca de ${criterio}">
          <button type="button" class="boton-guia boton-suave" aria-expanded="false"
            aria-controls="guia-${criterio}" aria-label="Micro-guía de ${criterio}">?</button>
          <button type="button" class="boton-marca" data-valor="1"
            aria-pressed="false" aria-label="${criterio} cumple">1</button>
          <button type="button" class="boton-marca" data-valor="0"
            aria-pressed="false" aria-label="${criterio} no cumple">0</button>
        </div>
      </div>
      <div class="microguia-panel oculto" id="guia-${criterio}"></div>
      <div class="causas-panel oculto" role="group"
        aria-label="Causa del 0 en ${criterio}, opcional">
        <p class="causas-titulo">Causa del 0 (opcional)</p>
        <div class="causas-opciones"></div>
        <p class="ayuda oculto" data-ayuda-causa>Tócala otra vez para quitarla o elegir otra.</p>
      </div>
    </div>`,
  ).join('');
}

// Llena la lista de causas de cada criterio con su familia «incumplimiento
// demostrado» del catálogo (punto 2.1, paso 4). La familia «no evaluable»
// no va aquí: esas causas no son un 0.
function llenarCausas() {
  for (const criterio of CRITERIOS) {
    document
      .querySelector(`.criterio[data-criterio="${criterio}"] .causas-opciones`)
      .replaceChildren(...catalogo.criterios[criterio].incumplimiento.map(crearOpcionCausa));
  }
}

// Una causa: botón que se activa y desactiva con un toque, con su detalle
// opcional en letra más chica. Se arma con textContent, así el texto del
// JSON nunca se interpreta como HTML.
function crearOpcionCausa({ codigo, texto, detalle }) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'boton-causa';
  boton.dataset.codigo = codigo;
  boton.setAttribute('aria-pressed', 'false');
  boton.append(texto);
  if (detalle) {
    const aclaracion = document.createElement('span');
    aclaracion.className = 'causa-detalle';
    aclaracion.textContent = detalle;
    boton.append(aclaracion);
  }
  return boton;
}

// Muestra la lista solo con el criterio en 0 y el catálogo cargado. Con una
// causa elegida, se ve solo esa, para no alargar la pantalla; tocarla de
// nuevo la quita y vuelven todas. Si la causa guardada ya no está en el
// catálogo, se muestran todas.
function pintarCausas(fila, valor, elegida) {
  const panel = fila.querySelector('.causas-panel');
  panel.classList.toggle('oculto', valor !== 0 || !catalogo);
  const botones = [...panel.querySelectorAll('.boton-causa')];
  const hayElegida = botones.some((boton) => boton.dataset.codigo === elegida);
  for (const boton of botones) {
    const esLaElegida = boton.dataset.codigo === elegida;
    boton.setAttribute('aria-pressed', String(esLaElegida));
    boton.classList.toggle('oculto', hayElegida && !esLaElegida);
  }
  panel.querySelector('[data-ayuda-causa]').classList.toggle('oculto', !hayElegida);
}

// Muestra u oculta la micro-guía del criterio sin tapar los botones de
// marca (CU-05): el panel se abre dentro de la misma tarjeta.
function alternarGuia(criterio, boton) {
  const panel = document.querySelector(`#guia-${criterio}`);
  const abrir = panel.classList.contains('oculto');
  if (abrir && panel.childElementCount === 0) {
    const guia = microguias?.[criterio];
    if (guia) {
      panel.append(...guia.parrafos.map(crearParrafo));
      if (guia.ampliada) {
        panel.append(crearVersionAmpliada(guia));
      }
    } else {
      panel.append(crearParrafo({ texto: 'Micro-guía no disponible.' }));
    }
  }
  panel.classList.toggle('oculto', !abrir);
  boton.setAttribute('aria-expanded', String(abrir));
}

// Un párrafo de micro-guía: «Etiqueta: texto», con la etiqueta en negrita.
// Se arma con textContent, así el texto del JSON nunca se interpreta como HTML.
function crearParrafo({ etiqueta, texto }) {
  const parrafo = document.createElement('p');
  if (etiqueta) {
    const negrita = document.createElement('strong');
    negrita.textContent = `${etiqueta}:`;
    parrafo.append(negrita, ' ');
  }
  parrafo.append(texto);
  return parrafo;
}

// «Versión ampliada» de una micro-guía (hoy solo C3, punto 2.2 del cliente).
// Se abre con un toque. <details> funciona solo, sin JavaScript extra, y ya
// sirve con teclado (Enter o Espacio) y con lector de pantalla.
export function crearVersionAmpliada(guia) {
  const detalles = document.createElement('details');
  detalles.className = 'microguia-ampliada';
  const resumen = document.createElement('summary');
  resumen.textContent = 'Versión ampliada';
  detalles.append(resumen, ...guia.ampliada.map(crearParrafo));
  return detalles;
}

function pintar() {
  // El código va destacado en su tarjeta, así que no se repite en el subtítulo.
  document.querySelector('#sesion-info').textContent =
    `${NOMBRES_CONTEXTO[sesion.contexto]} · En curso`;
  document.querySelector('#sesion-codigo').textContent = sesion.codigoEvaluado;

  for (const criterio of CRITERIOS) {
    const valor = sesion.marcas[criterio];
    const fila = document.querySelector(`.criterio[data-criterio="${criterio}"]`);

    // El estado se indica con texto además del color (RNF-14).
    fila.querySelector('[data-estado]').textContent =
      valor === 1 ? 'cumple (1)' : valor === 0 ? 'no cumple (0)' : 'sin evaluar';

    for (const boton of fila.querySelectorAll('.boton-marca')) {
      boton.setAttribute('aria-pressed', String(Number(boton.dataset.valor) === valor));
    }

    // Las sesiones guardadas antes de las causas no tienen el campo.
    pintarCausas(fila, valor, sesion.justificaciones?.[criterio] ?? null);
  }

  const resultado = calcularVeredicto(sesion.marcas);
  const estado = document.querySelector('#estado-veredicto');
  if (resultado.completo) {
    estado.textContent = 'Los cuatro criterios tienen valor. Puedes cerrar la sesión.';
  } else {
    const plural = resultado.faltan.length > 1 ? 'Faltan' : 'Falta';
    estado.textContent = `Veredicto pendiente. ${plural}: ${resultado.faltan.join(', ')}.`;
  }

  // «Cerrar sesión» se habilita solo con los cuatro criterios marcados (RN3).
  document.querySelector('#boton-cerrar').disabled = !resultado.completo;
}
