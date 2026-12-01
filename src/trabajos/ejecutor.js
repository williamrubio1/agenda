/**
 * Ejecutor de trabajos en segundo plano (02 §1 y §8, D8, D15).
 * - Corre un ciclo con todos los trabajos registrados, disparado por /interno/tick (cron cada
 *   minuto en el hosting gestionado), por eventos o por un temporizador (MODO_TRABAJOS=proceso).
 * - Un solo ciclo a la vez en toda la BD: GET_LOCK. Si otro ciclo está corriendo, responde
 *   "ocupado" y sale (prueba TK-02).
 * - Límite de tiempo por ciclo (45 s): lo que no alcance queda para el siguiente (TK-03).
 * - Cada ciclo escribe su latido en trabajos_latido (TK-04, O-03).
 */
import { conLock } from '../db/lock.js';

export const LOCK_TRABAJOS = 'agenda_trabajos';
export const TRABAJO_CICLO = 'ciclo';
export const LIMITE_CICLO_MS = 45_000;

/**
 * @typedef {object} ContextoTrabajo
 * @property {import('mysql2/promise').Pool} pool
 * @property {import('../util/logger.js').Logger} logger
 * @property {import('../util/reloj.js').Reloj} reloj
 * @property {number} fechaLimite Instante (ms) en el que el trabajo debe detenerse.
 *
 * @typedef {{ nombre: string, ejecutar: (ctx: ContextoTrabajo) => Promise<unknown> }} Trabajo
 */

/**
 * @param {{
 *   pool: import('mysql2/promise').Pool,
 *   logger: import('../util/logger.js').Logger,
 *   reloj: import('../util/reloj.js').Reloj,
 *   trabajos?: Trabajo[],
 *   limiteMs?: number,
 * }} opciones
 */
export function crearEjecutor({ pool, logger, reloj, trabajos = [], limiteMs = LIMITE_CICLO_MS }) {
  /**
   * @param {string} [origen] 'tick' | 'evento' | 'proceso'
   */
  async function ejecutarCiclo(origen = 'tick') {
    const intento = await conLock(pool, LOCK_TRABAJOS, async () => {
      const inicio = reloj.ahora().getTime();
      const fechaLimite = inicio + limiteMs;
      const resultados = [];

      for (const trabajo of trabajos) {
        if (reloj.ahora().getTime() >= fechaLimite) {
          resultados.push({ trabajo: trabajo.nombre, estado: 'pospuesto' });
          continue;
        }
        try {
          const detalle = await trabajo.ejecutar({ pool, logger, reloj, fechaLimite });
          resultados.push({ trabajo: trabajo.nombre, estado: 'ok', detalle });
        } catch (error) {
          // Un trabajo que falla no detiene a los demás; queda en el registro y en el latido.
          logger.error({ err: error, trabajo: trabajo.nombre }, 'falló un trabajo');
          resultados.push({ trabajo: trabajo.nombre, estado: 'error' });
        }
      }

      const fin = reloj.ahora();
      const duracionMs = Math.max(0, fin.getTime() - inicio);
      const resultado = resultados.some((r) => r.estado === 'error')
        ? 'con_errores'
        : resultados.some((r) => r.estado === 'pospuesto')
          ? 'pospuesto'
          : 'ok';

      await pool.query(
        `INSERT INTO trabajos_latido (trabajo, ultima_ejecucion, duracion_ms, resultado, detalle)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE ultima_ejecucion = VALUES(ultima_ejecucion),
           duracion_ms = VALUES(duracion_ms), resultado = VALUES(resultado), detalle = VALUES(detalle)`,
        [TRABAJO_CICLO, fin, duracionMs, resultado, JSON.stringify({ origen, resultados })],
      );

      return { resultado, duracionMs, resultados };
    });

    if (!intento.obtenido) return { estado: 'ocupado' };
    return { estado: 'ejecutado', ...intento.resultado };
  }

  return { ejecutarCiclo };
}

/** @typedef {ReturnType<typeof crearEjecutor>} Ejecutor */
