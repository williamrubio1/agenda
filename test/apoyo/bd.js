/**
 * BD de prueba: cada archivo de pruebas crea su propia base, con nombre aleatorio, y la borra al
 * terminar (03 §1: pruebas independientes). Nunca se usan datos reales.
 * Motor y puerto: PRUEBA_DB_* (CI) o los servicios de docker-compose.yml (local; MySQL por defecto).
 */
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';
import { crearPool } from '../../src/db/pool.js';

export function configBaseDePrueba() {
  return {
    DB_HOST: process.env.PRUEBA_DB_HOST ?? '127.0.0.1',
    DB_PORT: Number(process.env.PRUEBA_DB_PORT ?? 3307),
    DB_USER: process.env.PRUEBA_DB_USER ?? 'root',
    DB_PASSWORD: process.env.PRUEBA_DB_PASSWORD ?? 'prueba',
    DB_CONEXIONES: 5,
  };
}

export async function crearBdDePrueba() {
  const base = configBaseDePrueba();
  const nombre = `prueba_${randomBytes(6).toString('hex')}`;
  const admin = await mysql.createConnection({
    host: base.DB_HOST,
    port: base.DB_PORT,
    user: base.DB_USER,
    password: base.DB_PASSWORD,
  });
  await admin.query(`CREATE DATABASE \`${nombre}\` CHARACTER SET utf8mb4`);
  const config = { ...base, DB_NAME: nombre };
  const pool = crearPool(config);

  return {
    nombre,
    config,
    pool,
    async destruir() {
      await pool.end().catch(() => {});
      await admin.query(`DROP DATABASE IF EXISTS \`${nombre}\``);
      await admin.end();
    },
  };
}
