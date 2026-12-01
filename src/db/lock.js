/**
 * Locks con nombre de MySQL/MariaDB (GET_LOCK), sobre una conexión dedicada (D8).
 * - El nombre se prefija con la BD actual: en un servidor compartido los locks son globales, y así
 *   staging, prototipo y otros clientes del hosting no se pisan.
 * - Si el proceso muere, la BD libera el lock al cerrarse la conexión (RS-02).
 */
import { consultar } from './pool.js';

/**
 * @template T
 * @param {import('mysql2/promise').Pool} pool
 * @param {string} nombre
 * @param {(conexion: import('mysql2/promise').PoolConnection) => Promise<T>} fn
 * @param {{ espera?: number }} [opciones] Segundos que se espera el lock (0 = no esperar).
 * @returns {Promise<{ obtenido: false } | { obtenido: true, resultado: T }>}
 */
export async function conLock(pool, nombre, fn, { espera = 0 } = {}) {
  const conexion = await pool.getConnection();
  try {
    const [fila] = await consultar(
      conexion,
      "SELECT GET_LOCK(CONCAT(DATABASE(), '.', ?), ?) AS obtenido",
      [nombre, espera],
    );
    if (Number(fila.obtenido) !== 1) return { obtenido: false };
    try {
      return { obtenido: true, resultado: await fn(conexion) };
    } finally {
      await conexion
        .query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '.', ?))", [nombre])
        .catch(() => {});
    }
  } finally {
    conexion.release();
  }
}
