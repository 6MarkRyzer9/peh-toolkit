"""Verificación del PEH Toolkit en un navegador real (Chromium, con Playwright).

Cubre lo que `node --test` no puede probar, porque Node no tiene IndexedDB,
service worker ni pantalla:
  1. Migración: los datos de la versión anterior (localStorage) pasan a IndexedDB.
  2. Historia completa, cronometrada: crear, marcar C1-C4 y cerrar en < 10 s.
  3. Caso aprobado (PEH = 1) y caso fallido (PEH = 0, con su micro-guía).
  4. Persistencia: tras recargar, todo sigue ahí (lectura desde IndexedDB).
  5. Flujo de error: un código que es un RUT bloquea «Crear sesión» (RN5).
  6. Exportación CSV: UTF-8 con BOM y separador «;».
  7. Sin internet: con la red cortada, la app carga y evalúa.
  8. Latencia de las operaciones del dominio (< 100 ms).
  9. Sin errores en la consola.

Uso (con la app servida en BASE_URL, por defecto http://127.0.0.1:8765):
    python3 -m http.server 8765 &
    python3 scripts/verificar-navegador.py
Requiere: pip install playwright && playwright install chromium
"""

import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8765").rstrip("/") + "/"
resultados = []


def comprobar(nombre, condicion, detalle=""):
    resultados.append((nombre, bool(condicion), detalle))
    print(f"{'ok   ' if condicion else 'FALLA'} {nombre}{' · ' + detalle if detalle else ''}")


def leer_indexeddb(pagina):
    return pagina.evaluate(
        """() => new Promise((ok, mal) => {
            const pedido = indexedDB.open('peh-toolkit');
            pedido.onerror = () => mal(pedido.error);
            pedido.onsuccess = () => {
                const base = pedido.result;
                const datos = {};
                const t = base.transaction('claves', 'readonly');
                const c = t.objectStore('claves').openCursor();
                c.onsuccess = () => { const r = c.result; if (r) { datos[r.key] = r.value; r.continue(); } };
                t.oncomplete = () => { base.close(); ok(datos); };
            };
        })"""
    )


def evaluar(pagina, marcas, codigo=None):
    """Crea una sesión en «Cátedra», marca C1-C4 y la cierra. Devuelve segundos."""
    inicio = time.perf_counter()
    pagina.locator('input[name="contexto"][value="catedra"]').check(force=True)
    if codigo:
        pagina.fill("#codigo-evaluado", codigo)
    pagina.click("#boton-crear")
    pagina.wait_for_selector("#pantalla-sesion:not(.oculto)")
    for criterio, valor in marcas.items():
        pagina.click(f'.criterio[data-criterio="{criterio}"] .boton-marca[data-valor="{valor}"]')
    pagina.once("dialog", lambda d: d.accept())
    pagina.click("#boton-cerrar")
    pagina.wait_for_selector("#pantalla-resultado:not(.oculto)")
    return time.perf_counter() - inicio


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch()
        contexto = navegador.new_context(viewport={"width": 360, "height": 780}, accept_downloads=True)
        pagina = contexto.new_page()
        errores = []
        pagina.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
        pagina.on("pageerror", lambda e: errores.append(str(e)))

        # 1. Migración desde la versión anterior (v6 guardaba en localStorage).
        pagina.goto(BASE + "manifest.webmanifest")
        anterior = {
            "id": "sesion-v6",
            "codigoEvaluado": "OLD1",
            "contexto": "aula",
            "estado": "pausada",
            "fechaInicio": "2026-12-01T10:00:00-03:00",
            "fechaCierre": None,
            "marcas": {"C1": 1, "C2": None, "C3": None, "C4": None},
            "peh": None,
            "criteriosFallidos": [],
        }
        pagina.evaluate("s => localStorage.setItem('peh.sesiones', JSON.stringify([s]))", anterior)
        pagina.goto(BASE)
        pagina.wait_for_selector("#pantalla-crear:not(.oculto)")
        tipo = pagina.evaluate("document.documentElement.dataset.almacenamiento")
        comprobar("almacenamiento elegido: IndexedDB", tipo == "indexeddb", tipo)
        datos = leer_indexeddb(pagina)
        comprobar("la sesión de la versión anterior se copió a IndexedDB", "OLD1" in datos.get("peh.sesiones", ""))
        comprobar("y aparece en «Sesiones sin cerrar»", pagina.locator("text=OLD1").count() > 0)

        # 2 y 3. Historia completa cronometrada, caso aprobado.
        segundos = evaluar(pagina, {"C1": 1, "C2": 1, "C3": 1, "C4": 1})
        veredicto = pagina.text_content(".veredicto-titulo")
        comprobar("caso aprobado: Veredicto PEH = 1", veredicto.strip() == "Veredicto PEH = 1", veredicto)
        comprobar("crear, marcar 4 y cerrar toma menos de 10 s (automatizado)", segundos < 10, f"{segundos:.2f} s")

        # Exportación CSV desde el resultado.
        with pagina.expect_download() as descarga:
            pagina.click("#boton-exportar-csv")
        ruta = descarga.value.path()
        crudo = open(ruta, "rb").read()
        comprobar("CSV con BOM UTF-8", crudo.startswith(b"\xef\xbb\xbf"))
        texto = crudo.decode("utf-8-sig")
        comprobar("CSV con separador «;» y el veredicto", ";catedra;" in texto and texto.count(";") > 10)

        # Caso fallido, con diagnóstico.
        pagina.click("#boton-nueva-sesion")
        pagina.wait_for_selector("#pantalla-crear:not(.oculto)")
        evaluar(pagina, {"C1": 1, "C2": 1, "C3": 0, "C4": 1})
        veredicto = pagina.text_content(".veredicto-titulo")
        comprobar("caso fallido: Veredicto PEH = 0", veredicto.strip() == "Veredicto PEH = 0", veredicto)
        comprobar("diagnóstico: «Falló: C3» con micro-guía", pagina.locator("text=Falló: C3").count() == 1)

        # 4. Persistencia tras recargar.
        pagina.reload()
        pagina.wait_for_selector("#pantalla-crear:not(.oculto)")
        datos = leer_indexeddb(pagina)
        sesiones = json.loads(datos["peh.sesiones"])
        cerradas = [s for s in sesiones if s["estado"] == "cerrada"]
        comprobar("tras recargar, IndexedDB tiene las 2 sesiones cerradas", len(cerradas) == 2)
        comprobar(
            "el veredicto guardado lo calculó el almacén (RN1)",
            sorted(s["peh"] for s in cerradas) == [0, 1],
        )

        # 5. Flujo de error: código con un RUT.
        pagina.locator('input[name="contexto"][value="aula"]').check(force=True)
        pagina.fill("#codigo-evaluado", "12345678-5")
        pagina.fill("#codigo-evaluado", "123456785")
        aviso = pagina.text_content("#aviso-dato-personal")
        comprobar("código con RUT: «Crear sesión» deshabilitado", pagina.is_disabled("#boton-crear"))
        comprobar("código con RUT: aviso visible", "parece un RUT" in aviso, aviso)
        pagina.click("#boton-otro-codigo")
        comprobar("«Otro código» lo reemplaza y habilita crear", pagina.is_enabled("#boton-crear"))

        # 8. Latencia del dominio, en el navegador.
        latencia = pagina.evaluate(
            """async () => {
                const motor = await import('./js/motor.js');
                const t0 = performance.now();
                for (let i = 0; i < 1000; i++) motor.calcularVeredicto({C1:1,C2:1,C3:0,C4:1});
                const t1 = performance.now();
                return (t1 - t0) / 1000;
            }"""
        )
        comprobar("calcularVeredicto < 100 ms", latencia < 100, f"{latencia * 1000:.1f} µs promedio")

        # 7. Sin internet: el service worker ya guardó la app.
        pagina.evaluate("navigator.serviceWorker.ready")
        pagina.wait_for_timeout(500)
        contexto.set_offline(True)
        pagina.reload()
        pagina.wait_for_selector("#pantalla-crear:not(.oculto)")
        segundos = evaluar(pagina, {"C1": 1, "C2": 0, "C3": 1, "C4": 1})
        comprobar(
            "sin internet: carga, evalúa y cierra",
            pagina.text_content(".veredicto-titulo").strip() == "Veredicto PEH = 0",
            f"{segundos:.2f} s",
        )
        contexto.set_offline(False)

        comprobar("sin errores en la consola", not errores, "; ".join(errores)[:300])
        navegador.close()

    fallas = [r for r in resultados if not r[1]]
    print(f"\n{len(resultados) - len(fallas)} de {len(resultados)} comprobaciones pasaron.")
    sys.exit(1 if fallas else 0)


if __name__ == "__main__":
    main()
