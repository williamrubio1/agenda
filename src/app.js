/**
 * Crea la app Express sin abrir el puerto, para probarla con Supertest (02 §5).
 * Las dependencias se inyectan: en las pruebas se reemplazan por dobles o por una BD de prueba.
 */
import { randomUUID } from 'node:crypto';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { crearDiagnostico } from './web/diagnostico.js';
import { manejadorErrores, noEncontrado } from './web/errores.js';
import { rutasInterno } from './web/interno.js';
import { rutasSalud } from './web/salud.js';

/**
 * @param {{
 *   config: import('./config/index.js').Config,
 *   logger: import('./util/logger.js').Logger,
 *   pool: import('mysql2/promise').Pool,
 *   reloj: import('./util/reloj.js').Reloj,
 *   ejecutor: Pick<import('./trabajos/ejecutor.js').Ejecutor, 'ejecutarCiclo'>,
 *   migraciones: import('./db/migrador.js').Migracion[],
 *   rutaArchivos: string,
 *   dirApp: string,
 *   diagnosticar?: (req: import('express').Request) => Promise<object>,
 * }} dependencias
 */
export function crearApp({
  config,
  logger,
  pool,
  reloj,
  ejecutor,
  migraciones,
  rutaArchivos,
  dirApp,
  diagnosticar = crearDiagnostico({ pool, config, rutaArchivos, dirApp }),
}) {
  const app = express();
  app.disable('x-powered-by');
  // Número exacto de proxies delante de la app (02 §9): si sobra, un atacante falsifica su IP.
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      // El monitor consulta /salud cada pocos minutos: no llena el registro.
      autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/salud') },
    }),
  );
  app.use(helmet());
  app.use(compression());

  app.use(rutasSalud({ pool, reloj, config, migraciones, rutaArchivos }));
  app.use('/interno', rutasInterno({ config, ejecutor, reloj, diagnosticar }));

  app.use(noEncontrado);
  app.use(manejadorErrores(logger));
  return app;
}
