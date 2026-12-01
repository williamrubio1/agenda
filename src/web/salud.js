/**
 * Rutas de salud (02 §10):
 * - GET /salud        → la app vive (no consulta nada).
 * - GET /salud/lista  → la app puede atender: BD, migraciones al día, carpeta de archivos y latido
 *                       de los trabajos. Responde 503 si algo falla; el monitor externo la consulta
 *                       cada 5 minutos. No expone detalles internos, solo sí/no por comprobación.
 */
import { Router } from 'express';
import { rutaArchivosEscribible } from '../archivos/rutaArchivos.js';
import { estadoMigraciones } from '../db/migrador.js';
import { consultar } from '../db/pool.js';
import { TRABAJO_CICLO } from '../trabajos/ejecutor.js';
import { conTiempoMaximo } from '../util/tiempo.js';

const TIEMPO_MAXIMO_MS = 2_000;

/**
 * @param {{
 *   pool: import('mysql2/promise').Pool,
 *   reloj: import('../util/reloj.js').Reloj,
 *   config: Pick<import('../config/index.js').Config, 'LATIDO_MAX_MIN'>,
 *   migraciones: import('../db/migrador.js').Migracion[],
 *   rutaArchivos: string,
 * }} dependencias
 */
export function rutasSalud({ pool, reloj, config, migraciones, rutaArchivos }) {
  const router = Router();

  router.get('/salud', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ estado: 'ok' });
  });

  router.get('/salud/lista', async (_req, res) => {
    const comprobaciones = {
      bd: false,
      migraciones: false,
      archivos: rutaArchivosEscribible(rutaArchivos),
      latido: false,
    };

    try {
      await conTiempoMaximo(pool.query('SELECT 1'), TIEMPO_MAXIMO_MS);
      comprobaciones.bd = true;

      const estado = await conTiempoMaximo(estadoMigraciones(pool, migraciones), TIEMPO_MAXIMO_MS);
      comprobaciones.migraciones = estado.pendientes.length === 0 && estado.alteradas.length === 0;

      const [latido] = await conTiempoMaximo(
        consultar(pool, 'SELECT ultima_ejecucion FROM trabajos_latido WHERE trabajo = ?', [
          TRABAJO_CICLO,
        ]),
        TIEMPO_MAXIMO_MS,
      );
      const edadMs = latido
        ? reloj.ahora().getTime() - new Date(latido.ultima_ejecucion).getTime()
        : Infinity;
      comprobaciones.latido = edadMs <= config.LATIDO_MAX_MIN * 60_000;
    } catch {
      // La comprobación que falló queda en falso; el resto ya se evaluó o también queda en falso.
    }

    const lista = Object.values(comprobaciones).every(Boolean);
    res
      .status(lista ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json({ estado: lista ? 'lista' : 'no_lista', comprobaciones });
  });

  return router;
}
