/**
 * Logger JSON (pino). Redacta datos personales y secretos para que nunca lleguen a los registros
 * (02 §9, prueba SE-04).
 */
import { pino } from 'pino';

export const RUTAS_REDACTADAS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-tick-token"]',
  'res.headers["set-cookie"]',
  '*.documento',
  '*.celular',
  '*.fecha_nacimiento',
  '*.password',
  '*.contrasena',
  '*.token',
  '*.TICK_SECRETO',
  '*.DB_PASSWORD',
];

/**
 * @param {string} [nivel]
 * @param {import('pino').DestinationStream} [destino] Para pruebas: capturar la salida.
 */
export function crearLogger(nivel = 'info', destino) {
  return pino(
    {
      level: nivel,
      base: { app: 'agenda' },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: RUTAS_REDACTADAS, censor: '[redactado]' },
    },
    destino,
  );
}

/** @typedef {ReturnType<typeof crearLogger>} Logger */
