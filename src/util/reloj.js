/**
 * Reloj inyectable: las reglas de tiempo (latido, escalamiento, ventanas) se prueban con un reloj
 * falso, al segundo y sin esperas reales (03 §1).
 *
 * @typedef {{ ahora: () => Date }} Reloj
 */

/** @type {Reloj} */
export const relojSistema = { ahora: () => new Date() };

/**
 * Reloj fijo para pruebas, que avanza solo cuando se le pide.
 * @param {Date | string | number} inicio
 */
export function relojFijo(inicio) {
  let instante = new Date(inicio).getTime();
  return {
    ahora: () => new Date(instante),
    /** @param {number} ms */
    avanzar(ms) {
      instante += ms;
    },
  };
}
