'use strict';

// Entrada CommonJS de la app (decisión D10, docs/02-arquitectura.md).
// En el hosting de Hostinger, LiteSpeed carga este archivo con require(); una entrada ESM no
// arranca (el sitio responde 503). El código de la app es ESM, así que se importa de forma dinámica.
import('./src/servidor.js')
  .then(({ iniciar }) => iniciar())
  .catch((error) => {
    // Todavía no hay logger: el error va a la salida de errores, que hPanel muestra en sus registros.
    console.error(`[agenda] No se pudo iniciar: ${error && error.message ? error.message : error}`);
    process.exit(1);
  });
