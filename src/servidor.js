/**
 * Arranque del servidor HTTP (lo llama app.cjs).
 * 1. Fija la hora de Colombia en Node (D14), valida la configuración y la carpeta de archivos:
 *    si algo falla, la app no arranca (Fase 0, AR-06).
 * 2. Abre el puerto ANTES de tocar la BD: en el hosting la app arranca con la primera petición y
 *    debe responder de inmediato; el estado de la BD se informa en /salud/lista.
 * 3. Con MODO_TRABAJOS=proceso (VPS) corre el ciclo de trabajos cada minuto; con "cron" lo dispara
 *    /interno/tick.
 * 4. Apagado ordenado ante SIGTERM/SIGINT: deja de aceptar peticiones, termina las que están en
 *    curso y cierra el pool.
 */
import http from 'node:http';
import { crearApp } from './app.js';
import { prepararRutaArchivos } from './archivos/rutaArchivos.js';
import { cargarConfig } from './config/index.js';
import { leerMigraciones } from './db/migrador.js';
import { crearPool } from './db/pool.js';
import { crearEjecutor } from './trabajos/ejecutor.js';
import { TRABAJOS } from './trabajos/registro.js';
import { crearLogger } from './util/logger.js';
import { relojSistema } from './util/reloj.js';
import { DIR_APP, DIR_MIGRACIONES } from './util/rutas.js';

const INTERVALO_PROCESO_MS = 60_000;
const ESPERA_APAGADO_MS = 10_000;

/** @param {Record<string, string | undefined>} [env] */
export async function iniciar(env = process.env) {
  process.env.TZ = 'America/Bogota';

  const config = cargarConfig(env);
  const logger = crearLogger(config.LOG_NIVEL);
  const rutaArchivos = prepararRutaArchivos(config.RUTA_ARCHIVOS, DIR_APP);
  const pool = crearPool(config, logger);
  const reloj = relojSistema;
  const migraciones = leerMigraciones(DIR_MIGRACIONES);
  const ejecutor = crearEjecutor({ pool, logger, reloj, trabajos: TRABAJOS });
  const app = crearApp({
    config,
    logger,
    pool,
    reloj,
    ejecutor,
    migraciones,
    rutaArchivos,
    dirApp: DIR_APP,
  });

  const servidor = http.createServer(app);
  await new Promise((resolver, rechazar) => {
    servidor.once('error', rechazar);
    servidor.listen(config.PORT, () => resolver(undefined));
  });
  logger.info(
    { puerto: config.PORT, pid: process.pid, node: process.version, modo: config.MODO_TRABAJOS },
    'servidor escuchando',
  );

  // La BD se verifica después de abrir el puerto; si no responde, se registra y la app sigue viva.
  pool.query('SELECT 1').then(
    () => logger.info('BD disponible'),
    (error) => logger.error({ err: error }, 'BD no disponible al arrancar'),
  );

  /** @type {NodeJS.Timeout | undefined} */
  let intervalo;
  if (config.MODO_TRABAJOS === 'proceso') {
    intervalo = setInterval(() => {
      ejecutor
        .ejecutarCiclo('proceso')
        .catch((error) => logger.error({ err: error }, 'falló el ciclo de trabajos'));
    }, INTERVALO_PROCESO_MS);
    intervalo.unref();
  }

  let cerrando = false;
  /** @param {string} motivo */
  async function cerrar(motivo) {
    if (cerrando) return;
    cerrando = true;
    logger.info({ motivo }, 'apagado ordenado');
    clearInterval(intervalo);
    const forzar = setTimeout(() => process.exit(1), ESPERA_APAGADO_MS);
    forzar.unref();
    await new Promise((resolver) => {
      servidor.close(() => resolver(undefined));
      servidor.closeIdleConnections();
    });
    await pool.end().catch(() => {});
  }

  for (const senal of ['SIGTERM', 'SIGINT']) {
    process.once(senal, () => {
      cerrar(senal).finally(() => process.exit(0));
    });
  }

  return { app, servidor, pool, cerrar };
}
