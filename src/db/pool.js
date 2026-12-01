/**
 * Pool de conexiones a MySQL/MariaDB.
 * - Hora de Colombia fija (-05:00) en cada conexión: CURRENT_TIMESTAMP y NOW() no dependen de la
 *   zona del servidor (B-15, D14). Colombia no cambia de horario.
 * - `multipleStatements` desactivado (A-01): una consulta no puede encadenar otra.
 * - Pool acotado: nunca debe superar el `max_user_connections` real del hosting (02 §6).
 */
import mysql from 'mysql2/promise';

export const ZONA_HORARIA = '-05:00';

/**
 * @param {import('../config/index.js').ConfigBd} config
 * @param {import('../util/logger.js').Logger} [logger]
 */
export function crearPool(config, logger) {
  const pool = mysql.createPool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    connectionLimit: config.DB_CONEXIONES,
    // Cola acotada: si se llena, la petición falla de inmediato en lugar de colgarse.
    queueLimit: config.DB_CONEXIONES * 50,
    waitForConnections: true,
    timezone: ZONA_HORARIA,
    charset: 'utf8mb4',
    multipleStatements: false,
    connectTimeout: 5_000,
    enableKeepAlive: true,
  });

  // Cada conexión nueva fija la zona de la sesión antes de atender cualquier consulta:
  // la conexión ejecuta sus comandos en orden, así que este SET va primero.
  pool.pool.on('connection', (conexion) => {
    conexion.query(`SET time_zone = '${ZONA_HORARIA}'`, (error) => {
      if (error) logger?.error({ err: error }, 'no se pudo fijar la zona horaria de la sesión');
    });
  });

  return pool;
}

/** @typedef {ReturnType<typeof crearPool>} Pool */
/** @typedef {Pick<import('mysql2/promise').Pool, 'query'>} EjecutorSql */

/**
 * Ejecuta una consulta parametrizada y devuelve sus filas (los tipos de mysql2 son una unión
 * incómoda para JSDoc; aquí se normalizan).
 * @param {EjecutorSql} ejecutor Pool o conexión.
 * @param {string} sql
 * @param {unknown[]} [parametros]
 * @returns {Promise<any[]>}
 */
export async function consultar(ejecutor, sql, parametros = []) {
  const [filas] = await ejecutor.query(sql, parametros);
  return /** @type {any[]} */ (filas);
}
