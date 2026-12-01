/**
 * Manejo de errores HTTP. Nunca devuelve detalles internos ni la pila: el detalle va al registro
 * con el ID de la petición, y la respuesta solo lleva ese ID para buscarlo (A-21).
 */

/**
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 */
export function noEncontrado(_req, res) {
  res.status(404).json({ error: 'no_encontrado' });
}

/**
 * @param {import('../util/logger.js').Logger} logger
 * @returns {import('express').ErrorRequestHandler}
 */
export function manejadorErrores(logger) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const id = /** @type {any} */ (req).id;
    logger.error({ err: error, id }, 'error no controlado');
    res.status(500).json({ error: 'interno', id });
  };
}
