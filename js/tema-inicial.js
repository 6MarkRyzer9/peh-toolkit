// tema-inicial.js — fija el tema antes del primer pintado, para que la app no
// destelle en claro al abrirse en modo oscuro.
//
// Se carga en <head> como script clásico y bloqueante (no como módulo, que
// se ejecuta después de pintar). Es un archivo propio y no un script en
// línea porque la CSP solo admite scripts del propio sitio. Repite a
// propósito, en pocas líneas, la regla de js/tema.js: la elección guardada
// manda; si no hay, la del sistema.
(function () {
  let tema = null;
  try {
    const guardado = localStorage.getItem('pehToolkit:tema');
    if (guardado === 'light' || guardado === 'dark') {
      tema = guardado;
    }
  } catch {
    // Sin localStorage (modo privado): se sigue al sistema.
  }
  if (!tema) {
    tema = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = tema;
})();
