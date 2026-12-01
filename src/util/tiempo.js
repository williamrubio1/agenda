/**
 * Rechaza si la promesa no termina a tiempo. Evita que una comprobación de salud se cuelgue
 * cuando la BD no responde.
 * @template T
 * @param {Promise<T>} promesa
 * @param {number} ms
 * @returns {Promise<T>}
 */
export function conTiempoMaximo(promesa, ms) {
  /** @type {NodeJS.Timeout | undefined} */
  let temporizador;
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error(`tiempo agotado (${ms} ms)`)), ms);
  });
  return /** @type {Promise<T>} */ (Promise.race([promesa, limite])).finally(() =>
    clearTimeout(temporizador),
  );
}
