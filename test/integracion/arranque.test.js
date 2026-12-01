import { spawn } from 'node:child_process';
import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { DIR_APP } from '../../src/util/rutas.js';
import { carpetaTemporal, TOKEN_PRUEBA } from '../apoyo/app.js';

/** @returns {Promise<number>} */
function puertoLibre() {
  return new Promise((resolver) => {
    const servidor = net.createServer();
    servidor.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {net.AddressInfo} */ (servidor.address());
      servidor.close(() => resolver(port));
    });
  });
}

/**
 * Arranca la app como lo hace LiteSpeed en Hostinger: require() del archivo de entrada (D10).
 * @param {Record<string, string>} env
 */
function arrancarComoLiteSpeed(env) {
  const hijo = spawn(process.execPath, ['-e', "require('./app.cjs')"], {
    cwd: DIR_APP,
    env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  hijo.stdout.on('data', (trozo) => (salida += trozo));
  hijo.stderr.on('data', (trozo) => (salida += trozo));
  const termino = new Promise((resolver) => hijo.on('exit', (codigo) => resolver(codigo)));
  return { hijo, termino, salida: () => salida };
}

/** @param {number} puerto */
async function esperarSalud(puerto, plazoMs = 15_000) {
  const limite = Date.now() + plazoMs;
  while (Date.now() < limite) {
    try {
      const respuesta = await fetch(`http://127.0.0.1:${puerto}/salud`);
      if (respuesta.ok) return respuesta.status;
    } catch {
      // todavía no escucha
    }
    await new Promise((resolver) => setTimeout(resolver, 200));
  }
  throw new Error('la app no respondió /salud a tiempo');
}

async function envValido() {
  return {
    PORT: String(await puertoLibre()),
    LOG_NIVEL: 'info',
    // BD inexistente a propósito: la app debe abrir el puerto aunque la BD no responda.
    DB_HOST: '127.0.0.1',
    DB_PORT: '1',
    DB_USER: 'nadie',
    DB_PASSWORD: '',
    DB_NAME: 'ninguna',
    RUTA_ARCHIVOS: carpetaTemporal(),
    TICK_SECRETO: TOKEN_PRUEBA,
  };
}

describe('arranque por app.cjs (TK-07)', () => {
  it('require("./app.cjs") levanta la app y /salud responde 200, aunque la BD no responda', async () => {
    const env = await envValido();
    const app = arrancarComoLiteSpeed(env);
    try {
      expect(await esperarSalud(Number(env.PORT))).toBe(200);
    } finally {
      app.hijo.kill();
    }
  });

  it('con una variable inválida termina con código 1 y nombra la variable', async () => {
    const env = await envValido();
    const app = arrancarComoLiteSpeed({ ...env, TICK_SECRETO: 'corto' });
    expect(await app.termino).toBe(1);
    expect(app.salida()).toContain('TICK_SECRETO');
    expect(app.salida()).not.toContain('corto');
  });

  it('con RUTA_ARCHIVOS dentro de la app no arranca (AR-06)', async () => {
    const env = await envValido();
    const app = arrancarComoLiteSpeed({ ...env, RUTA_ARCHIVOS: `${DIR_APP}/archivos` });
    expect(await app.termino).toBe(1);
    expect(app.salida()).toContain('RUTA_ARCHIVOS');
  });

  it.skipIf(process.platform === 'win32')('SIGTERM → apagado ordenado con código 0', async () => {
    const env = await envValido();
    const app = arrancarComoLiteSpeed(env);
    await esperarSalud(Number(env.PORT));
    app.hijo.kill('SIGTERM');
    expect(await app.termino).toBe(0);
    expect(app.salida()).toContain('apagado ordenado');
  });
});
