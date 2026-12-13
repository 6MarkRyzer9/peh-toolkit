// almacen.js — guardar y leer sesiones. Todo acceso al almacenamiento pasa
// por este módulo, para poder cambiar localStorage por IndexedDB sin tocar
// el resto de la aplicación.
// RNF-08: cada cambio se guarda al instante y sobrevive a recargar la página.
// RN4: una sesión cerrada es inmutable.
// Las fechas se guardan con la hora local y su desfase (fechas.js).

import { CRITERIOS, calcularVeredicto } from './motor.js';
import { estadoDe } from './estados-sesion.js';
import { fechaHoraLocal, diaLocal } from './fechas.js';
import { detectarDatoPersonal } from './privacidad.js';
import {
  normalizarRespuesta,
  avisoDatoPersonal,
  LIMITE_RESPUESTA,
} from './respuesta/procesadores.js';

const CLAVE_SESIONES = 'peh.sesiones';
const CLAVE_ACTIVA = 'peh.sesionActiva';
const CLAVE_BANCO = 'peh.bancoImportado';

export const CONTEXTOS = ['aula', 'catedra', 'rrhh'];
export const PATRON_CODIGO = /^[A-Za-z0-9]{3,12}$/;

let almacenamiento = globalThis.localStorage ?? null;

// Permite inyectar un almacenamiento falso en las pruebas,
// porque node --test no tiene localStorage.
export function usarAlmacenamiento(nuevo) {
  almacenamiento = nuevo;
}

// Se lanza cuando el navegador no deja guardar (almacenamiento lleno o
// bloqueado). Como cada cambio reescribe la lista completa, si la escritura
// falla queda intacto lo que ya estaba guardado: la sesión no se pierde
// (CU-07, flujo 6a). La pantalla muestra el mensaje y ofrece respaldar.
export class ErrorAlmacenamiento extends Error {
  constructor(causa) {
    super(
      'No se pudo guardar en este dispositivo: el almacenamiento del navegador está lleno o bloqueado.',
    );
    this.name = 'ErrorAlmacenamiento';
    this.cause = causa;
  }
}

function escribir(clave, valor) {
  try {
    almacenamiento.setItem(clave, valor);
  } catch (error) {
    throw new ErrorAlmacenamiento(error);
  }
}

function leerSesiones() {
  try {
    const crudo = almacenamiento.getItem(CLAVE_SESIONES);
    const lista = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    // Datos corruptos o almacenamiento bloqueado: se parte de cero.
    return [];
  }
}

function escribirSesiones(sesiones) {
  escribir(CLAVE_SESIONES, JSON.stringify(sesiones));
}

// Deja la sesión como «en curso» y luego guarda la lista. En ese orden, si
// la lista no se puede guardar, basta con quitar la marca de «en curso»:
// nunca queda una sesión abierta guardada que no aparezca en pantalla.
function guardarComoActiva(sesiones, idSesion) {
  escribir(CLAVE_ACTIVA, idSesion);
  try {
    escribirSesiones(sesiones);
  } catch (error) {
    almacenamiento.removeItem(CLAVE_ACTIVA);
    throw error;
  }
}

function buscarSesion(sesiones, id) {
  const sesion = sesiones.find((s) => s.id === id);
  if (!sesion) {
    throw new Error(`No existe la sesión ${id}`);
  }
  return sesion;
}

function copiar(sesion) {
  return structuredClone(sesion);
}

export function crearSesion({ contexto, codigoEvaluado }) {
  if (!CONTEXTOS.includes(contexto)) {
    throw new Error(`Contexto inválido: ${String(contexto)}`);
  }
  if (typeof codigoEvaluado !== 'string' || !PATRON_CODIGO.test(codigoEvaluado.trim())) {
    throw new Error('Código inválido: solo letras y números, 3 a 12 caracteres (RN5)');
  }
  const datoPersonal = detectarDatoPersonal(codigoEvaluado);
  if (datoPersonal) {
    throw new Error(`Código inválido: parece ${datoPersonal}. Usa un código anónimo (RN5)`);
  }

  const sesion = {
    id: crypto.randomUUID(),
    codigoEvaluado: codigoEvaluado.trim().toUpperCase(),
    contexto,
    estado: 'abierta',
    fechaInicio: fechaHoraLocal(),
    fechaCierre: null,
    marcas: { C1: null, C2: null, C3: null, C4: null },
    peh: null,
    criteriosFallidos: [],
    // Causa de cada criterio (punto 2.1): la opcional de un 0 o la de un
    // criterio «no evaluable», y la versión del catálogo de donde viene.
    justificaciones: { C1: null, C2: null, C3: null, C4: null },
    versionCatalogo: null,
    // Respuesta del evaluado (RF-14). Las sesiones anteriores no la tienen.
    respuestaRegistrada: null,
  };

  const sesiones = leerSesiones();
  sesiones.push(sesion);
  guardarComoActiva(sesiones, sesion.id);
  return copiar(sesion);
}

// Devuelve la sesión abierta o pausada en curso, o null si no hay ninguna.
export function obtenerSesionActiva() {
  const id = almacenamiento.getItem(CLAVE_ACTIVA);
  if (!id) {
    return null;
  }
  const sesion = leerSesiones().find((s) => s.id === id);
  return sesion && sesion.estado !== 'cerrada' ? copiar(sesion) : null;
}

export function guardarMarca(idSesion, criterio, valor) {
  if (!CRITERIOS.includes(criterio)) {
    throw new Error(`Criterio inválido: ${String(criterio)}`);
  }
  if (valor !== 1 && valor !== 0 && valor !== null) {
    throw new Error(`Valor inválido para ${criterio}: se espera 1, 0 o null`);
  }

  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  exigirAbierta(sesion);

  sesion.marcas[criterio] = valor;
  // La causa tiene que corresponder a la marca: una de incumplimiento
  // (C3-I01) va solo con 0, y una de «no evaluable» (C3-N01), solo sin marca.
  // Si ya no corresponde, la marca nueva la reemplaza: marcar 1 borra
  // cualquier causa, y marcar 1 o 0 después de «no evaluable» borra esa.
  const corresponde = causaNoEvaluable(sesion, criterio) ? valor === null : valor === 0;
  if (!corresponde) {
    quitarJustificacion(sesion, criterio);
  }
  escribirSesiones(sesiones);
  return copiar(sesion);
}

// Causa opcional de un 0 (punto 2.1, paso 4): un código de «incumplimiento
// demostrado» del mismo criterio (por ejemplo, C3-I01), o null para quitarla.
// Solo con la sesión abierta y el criterio en 0, y nunca es necesaria para
// cerrar. Guarda también la versión del catálogo, para saber qué texto tenía
// cada código exportado. Las causas de «no evaluable» (C3-N01…) no van aquí:
// esas no son un 0 (guardarNoEvaluable).
export function guardarJustificacion(idSesion, criterio, codigo, versionCatalogo) {
  validarCausa(criterio, codigo, 'I', versionCatalogo);

  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  exigirAbierta(sesion);
  if (sesion.marcas[criterio] !== 0) {
    throw new Error(`${criterio} no está marcado con 0: solo un 0 lleva causa`);
  }

  if (codigo === null) {
    quitarJustificacion(sesion, criterio);
  } else {
    ponerJustificacion(sesion, criterio, codigo, versionCatalogo);
  }
  escribirSesiones(sesiones);
  return copiar(sesion);
}

// «No evaluable» (punto 2.1, pasos 1 a 3): no hubo condiciones para que el
// criterio se demostrara (no se alcanzó a interrogar, la pregunta no lo
// permitía o quien evalúa no tiene la competencia para juzgar C3). No es un
// 0: el criterio queda (o vuelve a quedar) sin evaluar y se anota la causa,
// un código de «evidencia insuficiente» del mismo criterio (por ejemplo,
// C3-N05). El veredicto sigue pendiente (RN3) hasta reinterrogar o derivar el
// criterio; si después se marca 1 o 0, esa marca reemplaza la causa
// (guardarMarca). Con null se quita la causa y el criterio sigue sin evaluar.
export function guardarNoEvaluable(idSesion, criterio, codigo, versionCatalogo) {
  validarCausa(criterio, codigo, 'N', versionCatalogo);

  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  exigirAbierta(sesion);

  if (codigo === null) {
    if (causaNoEvaluable(sesion, criterio)) {
      quitarJustificacion(sesion, criterio);
    }
  } else {
    sesion.marcas[criterio] = null;
    ponerJustificacion(sesion, criterio, codigo, versionCatalogo);
  }
  escribirSesiones(sesiones);
  return copiar(sesion);
}

// Causa de «no evaluable» del criterio (por ejemplo, C3-N05), o null si el
// criterio no quedó así. La usan las pantallas para mostrar ese estado.
export function causaNoEvaluable(sesion, criterio) {
  const codigo = sesion.justificaciones?.[criterio];
  return typeof codigo === 'string' && codigo.startsWith(`${criterio}-N`) ? codigo : null;
}

// Revisa una causa antes de guardarla: un código de la familia indicada
// (I, incumplimiento; N, no evaluable) y del mismo criterio, o null para
// quitarla. Si hay código, también hace falta la versión del catálogo.
function validarCausa(criterio, codigo, familia, versionCatalogo) {
  if (!CRITERIOS.includes(criterio)) {
    throw new Error(`Criterio inválido: ${String(criterio)}`);
  }
  const prefijo = `${criterio}-${familia}`;
  if (codigo !== null && (typeof codigo !== 'string' || !codigo.startsWith(prefijo))) {
    throw new Error(`Causa inválida para ${criterio}: se espera un código como ${prefijo}01`);
  }
  if (codigo !== null && !(Number.isInteger(versionCatalogo) && versionCatalogo > 0)) {
    throw new Error('Falta la versión del catálogo de justificaciones');
  }
}

function ponerJustificacion(sesion, criterio, codigo, versionCatalogo) {
  // Las sesiones guardadas antes de las justificaciones no tienen el campo.
  sesion.justificaciones ??= { C1: null, C2: null, C3: null, C4: null };
  sesion.justificaciones[criterio] = codigo;
  sesion.versionCatalogo = versionCatalogo;
}

// Respuesta del evaluado (RF-14): un texto opcional, escrito, extraído de una
// foto o dictado (respuesta/procesadores.js). Solo con la sesión abierta, y
// al cerrar queda inmutable con las marcas (RN4). RN5 ampliada: no se guarda
// si contiene un RUT, un correo o un teléfono. Un texto vacío la borra.
// Nunca influye en el veredicto: el motor solo lee C1 a C4.
export function guardarRespuesta(idSesion, texto) {
  if (texto !== null && typeof texto !== 'string') {
    throw new Error('La respuesta debe ser un texto');
  }
  if (String(texto ?? '').trim().length > LIMITE_RESPUESTA) {
    throw new Error(`La respuesta supera los ${LIMITE_RESPUESTA} caracteres`);
  }
  const limpio = normalizarRespuesta(texto);
  const aviso = avisoDatoPersonal(limpio);
  if (aviso) {
    throw new Error(aviso);
  }

  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  exigirAbierta(sesion);

  sesion.respuestaRegistrada = limpio === '' ? null : limpio;
  escribirSesiones(sesiones);
  return copiar(sesion);
}

// Las marcas y sus causas se cambian solo con la sesión abierta: una cerrada
// es inmutable (RN4) y una pausada hay que retomarla primero. La regla la
// decide el estado de la sesión (patrón State, estados-sesion.js).
function exigirAbierta(sesion) {
  estadoDe(sesion).marcar();
}

// Quita la causa de un criterio. Si ya no queda ninguna, la versión del
// catálogo tampoco aplica y se borra.
function quitarJustificacion(sesion, criterio) {
  if (!sesion.justificaciones?.[criterio]) {
    return;
  }
  sesion.justificaciones[criterio] = null;
  if (CRITERIOS.every((c) => !sesion.justificaciones[c])) {
    sesion.versionCatalogo = null;
  }
}

// Pausa una sesión abierta para retomarla después. Deja de ser la sesión
// en curso, así que al recargar la app se vuelve a «Crear sesión».
export function pausarSesion(idSesion) {
  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  sesion.estado = estadoDe(sesion).pausar();
  escribirSesiones(sesiones);
  if (almacenamiento.getItem(CLAVE_ACTIVA) === idSesion) {
    almacenamiento.removeItem(CLAVE_ACTIVA);
  }
  return copiar(sesion);
}

// Retoma una sesión sin cerrar: queda abierta y en curso, con todas sus
// marcas tal como quedaron. Sirve para una pausada y también para una
// abierta que dejó de estar en curso, por ejemplo porque se creó otra sesión
// en otra pestaña (punto 2.1, paso 7). Una cerrada nunca se retoma (RN4).
export function retomarSesion(idSesion) {
  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  sesion.estado = estadoDe(sesion).retomar();
  guardarComoActiva(sesiones, sesion.id);
  return copiar(sesion);
}

// Cierra la sesión y la vuelve inmutable (RN4). El veredicto lo calcula aquí
// el motor con las marcas guardadas (RN1): el almacén ya no confía en el que
// le entregue la pantalla. Si se informa uno (`veredictoEsperado`), tiene que
// coincidir; si no, es un error de programación y no se guarda nada.
export function cerrarSesion(idSesion, veredictoEsperado) {
  const sesiones = leerSesiones();
  const sesion = buscarSesion(sesiones, idSesion);
  const siguiente = estadoDe(sesion).cerrar(); // RN4: primero el estado
  const veredicto = calcularVeredicto(sesion.marcas);
  if (!veredicto.completo) {
    throw new Error('No se puede cerrar: falta evaluar algún criterio (RN3)');
  }
  if (veredictoEsperado && !coincideVeredicto(veredictoEsperado, veredicto)) {
    throw new Error('El veredicto informado no coincide con las marcas guardadas (RN1)');
  }

  sesion.estado = siguiente;
  sesion.fechaCierre = fechaHoraLocal();
  sesion.peh = veredicto.peh;
  sesion.criteriosFallidos = [...veredicto.fallidos];
  escribirSesiones(sesiones);

  if (almacenamiento.getItem(CLAVE_ACTIVA) === idSesion) {
    almacenamiento.removeItem(CLAVE_ACTIVA);
  }
  return copiar(sesion);
}

// Elimina una sesión abierta o pausada que no se va a evaluar.
// Una sesión cerrada nunca se descarta (RN4).
export function descartarSesion(idSesion) {
  const sesiones = leerSesiones();
  estadoDe(buscarSesion(sesiones, idSesion)).descartar();
  escribirSesiones(sesiones.filter((s) => s.id !== idSesion));
  if (almacenamiento.getItem(CLAVE_ACTIVA) === idSesion) {
    almacenamiento.removeItem(CLAVE_ACTIVA);
  }
}

function coincideVeredicto(esperado, calculado) {
  const fallidos = esperado.criteriosFallidos ?? [];
  return (
    esperado.peh === calculado.peh &&
    fallidos.length === calculado.fallidos.length &&
    fallidos.every((criterio) => calculado.fallidos.includes(criterio))
  );
}

// Espera a que todo lo escrito quede guardado de verdad en el dispositivo.
// Con IndexedDB la escritura termina después de que la función vuelve; con
// localStorage o en las pruebas ya terminó. Si falló, lanza
// ErrorAlmacenamiento y el adaptador ya devolvió los datos a como estaban.
export async function confirmarGuardado() {
  try {
    await almacenamiento.confirmarEscrituras?.();
  } catch (error) {
    throw error instanceof ErrorAlmacenamiento ? error : new ErrorAlmacenamiento(error);
  }
}

export function listarSesiones() {
  return leerSesiones().map(copiar);
}

// Sesiones sin cerrar que «Crear sesión» ofrece retomar (RF-12 y punto 2.1,
// paso 7): las pausadas y, por resguardo, las abiertas que no están en curso.
// Hoy una abierta solo queda así si se crean dos sesiones desde pestañas
// distintas, pero sin esta lista sería inaccesible.
export function listarRetomables() {
  const activa = almacenamiento.getItem(CLAVE_ACTIVA);
  return leerSesiones()
    .filter(
      (sesion) =>
        sesion.estado === 'pausada' || (sesion.estado === 'abierta' && sesion.id !== activa),
    )
    .map(copiar);
}

// Códigos de todas las sesiones guardadas en este dispositivo (abiertas,
// pausadas y cerradas). El código generado nunca repite uno de estos, y si
// uno escrito a mano ya está aquí, «Crear sesión» lo avisa (punto 2.4).
export function codigosUsados() {
  return new Set(leerSesiones().map((sesion) => sesion.codigoEvaluado));
}

// Banco de preguntas importado (RF-13). Se guarda solo en este dispositivo;
// mientras no haya uno, la app usa el banco incluido (data/banco.json).
// banco.js revisa las preguntas antes de guardarlas.
export function guardarBancoImportado({ preguntas, nombreArchivo }) {
  const banco = { preguntas, nombreArchivo, importadoEl: fechaHoraLocal() };
  escribir(CLAVE_BANCO, JSON.stringify(banco));
  return copiar(banco);
}

export function leerBancoImportado() {
  try {
    const crudo = almacenamiento.getItem(CLAVE_BANCO);
    const banco = crudo ? JSON.parse(crudo) : null;
    return banco && Array.isArray(banco.preguntas) ? banco : null;
  } catch {
    return null;
  }
}

export function borrarBancoImportado() {
  almacenamiento.removeItem(CLAVE_BANCO);
}

// Filtra el historial (RF-10): solo sesiones cerradas, por rango de fechas
// de cierre (inclusive), contexto exacto y código (contiene, sin distinguir
// mayúsculas). Función pura: recibe la lista y no toca el almacenamiento.
// Se compara el día local del cierre, el mismo que la persona ve en pantalla.
export function filtrarHistorial(sesiones, { desde, hasta, contexto, codigo } = {}) {
  const codigoBuscado = codigo?.trim().toUpperCase() ?? '';
  return sesiones.filter((sesion) => {
    if (sesion.estado !== 'cerrada') {
      return false;
    }
    const fecha = diaLocal(sesion.fechaCierre);
    if (desde && fecha < desde) {
      return false;
    }
    if (hasta && fecha > hasta) {
      return false;
    }
    if (contexto && sesion.contexto !== contexto) {
      return false;
    }
    if (codigoBuscado && !sesion.codigoEvaluado.includes(codigoBuscado)) {
      return false;
    }
    return true;
  });
}
