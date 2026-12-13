# Tesseract.js local (OCR de «Foto / Escaneo»)

La pestaña «Foto / Escaneo» extrae el texto de una imagen con Tesseract.js.
La app lo carga bajo demanda, al primer «Extraer texto». Si esta carpeta lo
tiene (`disponible.json` con `"instalado": true`), lo usa desde aquí: nada sale
a internet y funciona sin conexión desde el primer uso. Si no, lo carga desde
el CDN jsDelivr (así funciona en GitHub Pages). Instalarlo aquí es opcional y
conviene en un servidor propio, como el de la UAH.

## Instalar (una vez, con internet)

Desde la raíz del proyecto, con Node 22:

```bash
npm pack tesseract.js@5 tesseract.js-core@5
tar -xzf tesseract.js-5*.tgz && cp package/dist/tesseract.min.js package/dist/worker.min.js vendor/tesseract/ && rm -rf package
mkdir -p vendor/tesseract/core vendor/tesseract/lang
tar -xzf tesseract.js-core-5*.tgz && cp package/tesseract-core*.wasm.js package/tesseract-core*.wasm vendor/tesseract/core/ && rm -rf package
curl -L -o vendor/tesseract/lang/spa.traineddata.gz https://tessdata.projectnaptha.com/4.0.0/spa.traineddata.gz
rm -f tesseract.js-*.tgz
```

Luego cambia `"instalado": false` por `"instalado": true` en `disponible.json`.

> **Sin probar todavía:** estos pasos se escribieron sin acceso a internet, así
> que no se ejecutaron. Revisen que los nombres de archivo coincidan con la
> versión de Tesseract.js que descarguen, y prueben la pestaña con una foto
> antes de la presentación.

## Qué queda

```
vendor/tesseract/
  disponible.json        "instalado": true
  tesseract.min.js
  worker.min.js
  core/                  tesseract-core*.wasm.js y .wasm
  lang/spa.traineddata.gz
```

Son unos 15 MB. El service worker los guarda la primera vez que se usa el OCR;
desde ahí funciona sin conexión.

## CSP

La CSP de `index.html` y de `deploy/nginx.conf` ya permite lo que necesita la
copia local (`worker-src 'self' blob:` y `'wasm-unsafe-eval'`) y el respaldo
del CDN (`cdn.jsdelivr.net` y `tessdata.projectnaptha.com`). No agregues otros
dominios.

## Licencia

Tesseract.js y tesseract.js-core: Apache 2.0. El modelo `spa.traineddata`:
Apache 2.0 (proyecto tessdata). Conserva sus avisos de licencia si los copias.
