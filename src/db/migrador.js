/**
 * Migrador versionado (02 §10, pruebas MG-01 a MG-03).
 * - Aplica los archivos `NNN_nombre.sql` de db/migraciones en orden, una sola vez cada uno.
 * - Guarda el checksum SHA-256 de cada migración aplicada. Si un archivo ya aplicado cambió, se
 *   detiene (MG-02): una migración aplicada no se edita, se crea una nueva.
 * - Toma un lock con nombre para que dos procesos no migren la misma BD a la vez.
 *
 * Nota: en MySQL/MariaDB el DDL no es transaccional. Si una migración falla a mitad, no queda
 * registrada y hay que revisarla a mano; por eso cada migración debe poder reintentarse.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { conLock } from './lock.js';
import { consultar } from './pool.js';
import { dividirSentencias } from './sql.js';

export class ErrorMigracion extends Error {
  /** @param {string} mensaje */
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorMigracion';
  }
}

const PATRON = /^(\d{3})_([\w-]+)\.sql$/;
const LOCK_MIGRACIONES = 'agenda_migraciones';

const CREAR_TABLA_MIGRACIONES = `CREATE TABLE IF NOT EXISTS schema_migraciones (
  version      CHAR(3)      NOT NULL,
  nombre       VARCHAR(200) NOT NULL,
  checksum     CHAR(64)     NOT NULL,
  aplicada_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  duracion_ms  INT UNSIGNED NOT NULL,
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

/**
 * @typedef {{ version: string, nombre: string, archivo: string, sql: string, checksum: string }} Migracion
 */

/**
 * Lee las migraciones del directorio. El checksum se calcula con saltos de línea normalizados,
 * para que el mismo archivo dé el mismo valor en Windows y en Linux.
 * @param {string} directorio
 * @returns {Migracion[]}
 */
export function leerMigraciones(directorio) {
  const migraciones = fs
    .readdirSync(directorio)
    .filter((archivo) => PATRON.test(archivo))
    .sort()
    .map((archivo) => {
      const [, version, nombre] = /** @type {RegExpExecArray} */ (PATRON.exec(archivo));
      const sql = fs.readFileSync(path.join(directorio, archivo), 'utf8').replace(/\r\n/g, '\n');
      const checksum = createHash('sha256').update(sql).digest('hex');
      return { version, nombre, archivo, sql, checksum };
    });

  const versiones = migraciones.map((m) => m.version);
  const repetida = versiones.find((v, i) => versiones.indexOf(v) !== i);
  if (repetida) throw new ErrorMigracion(`Hay dos migraciones con la versión ${repetida}`);
  return migraciones;
}

/**
 * Compara los archivos con lo registrado en la BD. No modifica nada.
 * @param {import('./pool.js').EjecutorSql} ejecutor
 * @param {Migracion[]} migraciones
 */
export async function estadoMigraciones(ejecutor, migraciones) {
  const [{ existe }] = await consultar(
    ejecutor,
    `SELECT COUNT(*) AS existe FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = 'schema_migraciones'`,
  );
  const aplicadas = Number(existe)
    ? await consultar(ejecutor, 'SELECT version, checksum FROM schema_migraciones ORDER BY version')
    : [];

  const checksumPorVersion = new Map(aplicadas.map((fila) => [fila.version, fila.checksum]));
  const versionesArchivo = new Set(migraciones.map((m) => m.version));

  return {
    aplicadas: aplicadas.map((fila) => String(fila.version)),
    pendientes: migraciones.filter((m) => !checksumPorVersion.has(m.version)).map((m) => m.version),
    // Archivo aplicado que cambió después: el migrador se niega a seguir (MG-02).
    alteradas: migraciones
      .filter(
        (m) =>
          checksumPorVersion.has(m.version) && checksumPorVersion.get(m.version) !== m.checksum,
      )
      .map((m) => m.version),
    // Aplicada en la BD pero sin archivo: código más viejo que la BD (vuelta atrás). Solo se informa:
    // las migraciones siguen el patrón expandir → migrar → contraer, así que el código viejo funciona.
    desconocidas: aplicadas
      .map((fila) => String(fila.version))
      .filter((version) => !versionesArchivo.has(version)),
  };
}

/**
 * Aplica las migraciones pendientes. Devuelve las versiones aplicadas en esta ejecución.
 * @param {{ pool: import('mysql2/promise').Pool, directorio: string, logger?: import('../util/logger.js').Logger }} opciones
 * @returns {Promise<string[]>}
 */
export async function migrar({ pool, directorio, logger }) {
  const migraciones = leerMigraciones(directorio);

  const lock = await conLock(
    pool,
    LOCK_MIGRACIONES,
    async (conexion) => {
      await conexion.query(CREAR_TABLA_MIGRACIONES);
      const estado = await estadoMigraciones(conexion, migraciones);
      if (estado.alteradas.length > 0) {
        throw new ErrorMigracion(
          `Migraciones ya aplicadas que cambiaron: ${estado.alteradas.join(', ')}. ` +
            'Una migración aplicada no se edita: cree una nueva.',
        );
      }

      const aplicadasAhora = [];
      for (const migracion of migraciones.filter((m) => estado.pendientes.includes(m.version))) {
        const inicio = Date.now();
        for (const sentencia of dividirSentencias(migracion.sql)) {
          await conexion.query(sentencia);
        }
        await conexion.query(
          'INSERT INTO schema_migraciones (version, nombre, checksum, duracion_ms) VALUES (?, ?, ?, ?)',
          [migracion.version, migracion.nombre, migracion.checksum, Date.now() - inicio],
        );
        logger?.info(
          { version: migracion.version, nombre: migracion.nombre },
          'migración aplicada',
        );
        aplicadasAhora.push(migracion.version);
      }
      return aplicadasAhora;
    },
    { espera: 30 },
  );

  if (!lock.obtenido)
    throw new ErrorMigracion('Otro proceso está migrando esta BD; intente de nuevo');
  return lock.resultado;
}
