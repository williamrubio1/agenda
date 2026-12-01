/**
 * Rutas internas, protegidas con el token TICK_SECRETO en la cabecera X-Tick-Token:
 * - POST /interno/tick        → ejecuta un ciclo de trabajos (lo llama el cron cada minuto, 02 §1).
 *                               200 = ejecutado · 202 = otro ciclo en curso · 429 = demasiados ticks.
 * - GET  /interno/diagnostico → informe del entorno (Fase 0, npm run diagnostico-entorno).
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';

/**
 * Compara el token en tiempo constante (sobre sus hash, que tienen la misma longitud) para no
 * revelar cuántos caracteres coinciden (ES-03).
 * @param {unknown} recibido
 * @param {string} secreto
 */
export function tokenValido(recibido, secreto) {
  if (typeof recibido !== 'string' || recibido.length === 0) return false;
  const a = createHash('sha256').update(recibido).digest();
  const b = createHash('sha256').update(secreto).digest();
  return timingSafeEqual(a, b);
}

/**
 * Límite simple de frecuencia en memoria (ventana deslizante). Basta para el tick: el lock de la
 * BD ya impide ciclos simultáneos; esto evita que un token filtrado dispare ciclos sin control.
 * @param {number} maximo
 * @param {number} ventanaMs
 * @param {import('../util/reloj.js').Reloj} reloj
 */
function crearLimitador(maximo, ventanaMs, reloj) {
  /** @type {number[]} */
  let marcas = [];
  return () => {
    const ahora = reloj.ahora().getTime();
    marcas = marcas.filter((marca) => ahora - marca < ventanaMs);
    if (marcas.length >= maximo) return false;
    marcas.push(ahora);
    return true;
  };
}

/**
 * @param {{
 *   config: Pick<import('../config/index.js').Config, 'TICK_SECRETO'>,
 *   ejecutor: Pick<import('../trabajos/ejecutor.js').Ejecutor, 'ejecutarCiclo'>,
 *   reloj: import('../util/reloj.js').Reloj,
 *   diagnosticar: (req: import('express').Request) => Promise<object>,
 * }} dependencias
 */
export function rutasInterno({ config, ejecutor, reloj, diagnosticar }) {
  const router = Router();
  const permitirTick = crearLimitador(10, 60_000, reloj);

  // Sin token válido no pasa nada más (negación por defecto).
  router.use((req, res, next) => {
    if (!tokenValido(req.get('x-tick-token'), config.TICK_SECRETO)) {
      res.status(401).json({ error: 'no_autorizado' });
      return;
    }
    next();
  });

  router.post('/tick', async (_req, res) => {
    if (!permitirTick()) {
      res.status(429).json({ error: 'demasiadas_peticiones' });
      return;
    }
    const resultado = await ejecutor.ejecutarCiclo('tick');
    res.status(resultado.estado === 'ocupado' ? 202 : 200).json(resultado);
  });

  router.get('/diagnostico', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await diagnosticar(req));
  });

  return router;
}
