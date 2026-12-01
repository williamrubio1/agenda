/** Construye la app con dependencias de prueba (dobles o una BD de prueba). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearApp } from '../../src/app.js';
import { crearLogger } from '../../src/util/logger.js';
import { relojSistema } from '../../src/util/reloj.js';
import { DIR_APP } from '../../src/util/rutas.js';

// Valor ficticio, solo para pruebas.
export const TOKEN_PRUEBA = 'token-de-prueba-con-mas-de-32-caracteres-0123456789'; // gitleaks:allow

export const configDePrueba = {
  NODE_ENV: 'test',
  PORT: 0,
  LOG_NIVEL: 'silent',
  DB_HOST: '127.0.0.1',
  DB_PORT: 3307,
  DB_USER: 'root',
  DB_PASSWORD: 'prueba',
  DB_NAME: 'no_usada',
  DB_CONEXIONES: 5,
  RUTA_ARCHIVOS: '',
  TICK_SECRETO: TOKEN_PRUEBA,
  MODO_TRABAJOS: 'cron',
  TRUST_PROXY: 1,
  LATIDO_MAX_MIN: 3,
};

/** Carpeta temporal fuera del repositorio, para RUTA_ARCHIVOS. */
export function carpetaTemporal() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-prueba-'));
}

/**
 * @param {Partial<Parameters<typeof crearApp>[0]>} [sobrescribir]
 */
export function appDePrueba(sobrescribir = {}) {
  const config = { ...configDePrueba, ...(sobrescribir.config ?? {}) };
  return crearApp({
    logger: crearLogger('silent'),
    pool: /** @type {any} */ ({
      query: async () => {
        throw new Error('sin BD en esta prueba');
      },
    }),
    reloj: relojSistema,
    ejecutor: { ejecutarCiclo: async () => ({ estado: 'ejecutado' }) },
    migraciones: [],
    rutaArchivos: carpetaTemporal(),
    dirApp: DIR_APP,
    diagnosticar: async () => ({ prueba: true }),
    ...sobrescribir,
    config: /** @type {any} */ (config),
  });
}
