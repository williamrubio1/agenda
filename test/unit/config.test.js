import { describe, expect, it } from 'vitest';
import { cargarConfig, cargarConfigBd, ErrorConfiguracion } from '../../src/config/index.js';

const envValido = {
  DB_HOST: '127.0.0.1',
  DB_USER: 'root',
  DB_PASSWORD: '',
  DB_NAME: 'agenda',
  RUTA_ARCHIVOS: '~/agenda_privado/archivos',
  TICK_SECRETO: 'x'.repeat(40),
};

describe('configuración (Fase 0: no arranca si falta una variable)', () => {
  it('con las variables mínimas aplica los valores por defecto y queda congelada', () => {
    const config = cargarConfig(envValido);
    expect(config).toMatchObject({
      DB_PORT: 3306,
      PORT: 3000,
      DB_CONEXIONES: 5,
      MODO_TRABAJOS: 'cron',
      TRUST_PROXY: 1,
      LATIDO_MAX_MIN: 3,
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it.each(['DB_HOST', 'DB_USER', 'DB_NAME', 'RUTA_ARCHIVOS', 'TICK_SECRETO'])(
    'sin %s lanza un error que nombra la variable',
    (variable) => {
      const env = { ...envValido, [variable]: undefined };
      expect(() => cargarConfig(env)).toThrow(ErrorConfiguracion);
      expect(() => cargarConfig(env)).toThrow(variable);
    },
  );

  it('rechaza un TICK_SECRETO corto', () => {
    expect(() => cargarConfig({ ...envValido, TICK_SECRETO: 'corto' })).toThrow(/TICK_SECRETO/);
  });

  it('rechaza valores fuera de las listas permitidas', () => {
    expect(() => cargarConfig({ ...envValido, MODO_TRABAJOS: 'otro' })).toThrow(/MODO_TRABAJOS/);
    expect(() => cargarConfig({ ...envValido, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('el mensaje de error nunca incluye el valor del secreto', () => {
    const secreto = 'valor-secreto-corto';
    try {
      cargarConfig({ ...envValido, TICK_SECRETO: secreto });
    } catch (error) {
      expect(String(error.message)).not.toContain(secreto);
    }
  });

  it('la configuración de BD de los scripts no exige las variables de la app', () => {
    const config = cargarConfigBd({ DB_HOST: 'h', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd' });
    expect(config.DB_NAME).toBe('d');
  });
});
