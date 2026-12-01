import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { crearLogger } from '../../src/util/logger.js';

function capturar() {
  const lineas = [];
  const destino = new Writable({
    write(trozo, _codificacion, listo) {
      lineas.push(String(trozo));
      listo();
    },
  });
  return { logger: crearLogger('info', destino), texto: () => lineas.join('') };
}

describe('logger con redacción (SE-04)', () => {
  it('no escribe documento, celular, fecha de nacimiento, contraseñas ni tokens', () => {
    const { logger, texto } = capturar();
    logger.info(
      {
        paciente: {
          documento: '1234567890',
          celular: '3001234567',
          fecha_nacimiento: '1950-03-25',
          password: 'clave-secreta',
          token: 'tok-secreto',
        },
        req: { headers: { authorization: 'Bearer abc', 'x-tick-token': 'tick-secreto' } },
      },
      'prueba',
    );
    const salida = texto();
    for (const valor of [
      '1234567890',
      '3001234567',
      '1950-03-25',
      'clave-secreta',
      'tok-secreto',
      'Bearer abc',
      'tick-secreto',
    ]) {
      expect(salida).not.toContain(valor);
    }
    expect(salida).toContain('[redactado]');
  });
});
