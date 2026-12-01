/**
 * Configuración de la app, leída de las variables de entorno y validada con zod al arrancar.
 * Si falta una variable o es inválida, la app no arranca y el error nombra la variable
 * (docs/04-plan-fases.md, Fase 0).
 */
import { z } from 'zod';

export class ErrorConfiguracion extends Error {
  /** @param {string} mensaje */
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorConfiguracion';
  }
}

/** @param {number} minimo */
const entero = (minimo) => z.coerce.number().int().min(minimo);

/** Variables de la BD: las usan la app y los scripts (migrar). */
export const esquemaBd = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: entero(1).max(65535).default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  // El nombre de la BD prefija los locks (db/lock.js); MySQL limita esos nombres a 64 caracteres.
  DB_NAME: z.string().min(1).max(40),
  DB_CONEXIONES: entero(1).max(50).default(5),
});

/** Variables de la app completa. */
export const esquemaApp = esquemaBd.extend({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: entero(1).max(65535).default(3000),
  LOG_NIVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RUTA_ARCHIVOS: z.string().min(1),
  TICK_SECRETO: z.string().min(32, 'debe tener al menos 32 caracteres'),
  MODO_TRABAJOS: z.enum(['cron', 'proceso']).default('cron'),
  TRUST_PROXY: entero(0).max(5).default(1),
  LATIDO_MAX_MIN: z.coerce.number().positive().default(3),
});

/**
 * @param {z.ZodType} esquema
 * @param {Record<string, string | undefined>} env
 * @returns {any}
 */
function validar(esquema, env) {
  const resultado = esquema.safeParse(env);
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((problema) => `${problema.path.join('.')}: ${problema.message}`)
      .join('; ');
    throw new ErrorConfiguracion(`Configuración inválida → ${detalle}`);
  }
  return Object.freeze(resultado.data);
}

/**
 * @typedef {z.infer<typeof esquemaApp>} Config
 * @typedef {z.infer<typeof esquemaBd>} ConfigBd
 */

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {Readonly<Config>}
 */
export const cargarConfig = (env = process.env) => validar(esquemaApp, env);

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {Readonly<ConfigBd>}
 */
export const cargarConfigBd = (env = process.env) => validar(esquemaBd, env);
