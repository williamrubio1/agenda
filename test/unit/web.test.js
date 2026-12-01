import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tokenValido } from '../../src/web/interno.js';
import { appDePrueba, TOKEN_PRUEBA } from '../apoyo/app.js';

describe('tokenValido (ES-03)', () => {
  it('acepta solo el token exacto', () => {
    expect(tokenValido(TOKEN_PRUEBA, TOKEN_PRUEBA)).toBe(true);
    expect(tokenValido(`${TOKEN_PRUEBA}x`, TOKEN_PRUEBA)).toBe(false);
    expect(tokenValido('', TOKEN_PRUEBA)).toBe(false);
    expect(tokenValido(undefined, TOKEN_PRUEBA)).toBe(false);
    expect(tokenValido(['a'], TOKEN_PRUEBA)).toBe(false);
  });
});

describe('rutas internas', () => {
  it.each([
    ['POST', '/interno/tick'],
    ['GET', '/interno/diagnostico'],
  ])('%s %s sin token o con token malo → 401 y no ejecuta nada', async (metodo, ruta) => {
    let llamadas = 0;
    const app = appDePrueba({
      ejecutor: {
        ejecutarCiclo: async () => {
          llamadas += 1;
          return { estado: 'ejecutado' };
        },
      },
      diagnosticar: async () => {
        llamadas += 1;
        return {};
      },
    });
    const peticion = () => (metodo === 'POST' ? request(app).post(ruta) : request(app).get(ruta));
    expect((await peticion()).status).toBe(401);
    expect((await peticion().set('X-Tick-Token', 'malo')).status).toBe(401);
    expect(llamadas).toBe(0);
  });

  it('tick con token válido → 200 con el resultado del ciclo', async () => {
    const app = appDePrueba({
      ejecutor: { ejecutarCiclo: async () => ({ estado: 'ejecutado', resultado: 'ok' }) },
    });
    const respuesta = await request(app).post('/interno/tick').set('X-Tick-Token', TOKEN_PRUEBA);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({ estado: 'ejecutado', resultado: 'ok' });
  });

  it('tick mientras otro ciclo corre → 202 (TK-02)', async () => {
    const app = appDePrueba({ ejecutor: { ejecutarCiclo: async () => ({ estado: 'ocupado' }) } });
    const respuesta = await request(app).post('/interno/tick').set('X-Tick-Token', TOKEN_PRUEBA);
    expect(respuesta.status).toBe(202);
  });

  it('más de 10 ticks por minuto → 429', async () => {
    const app = appDePrueba();
    const estados = [];
    for (let i = 0; i < 11; i += 1) {
      estados.push(
        (await request(app).post('/interno/tick').set('X-Tick-Token', TOKEN_PRUEBA)).status,
      );
    }
    expect(estados.slice(0, 10).every((estado) => estado === 200)).toBe(true);
    expect(estados[10]).toBe(429);
  });

  it('diagnóstico con token válido → 200 sin caché', async () => {
    const respuesta = await request(appDePrueba())
      .get('/interno/diagnostico')
      .set('X-Tick-Token', TOKEN_PRUEBA);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
  });
});

describe('rutas de salud y errores', () => {
  it('/salud → 200 sin consultar la BD', async () => {
    const respuesta = await request(appDePrueba()).get('/salud');
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ estado: 'ok' });
  });

  it('/salud/lista con la BD caída → 503 y solo sí/no por comprobación', async () => {
    const respuesta = await request(appDePrueba()).get('/salud/lista');
    expect(respuesta.status).toBe(503);
    expect(respuesta.body).toEqual({
      estado: 'no_lista',
      comprobaciones: { bd: false, migraciones: false, archivos: true, latido: false },
    });
  });

  it('ruta inexistente → 404; cabeceras de seguridad presentes y sin X-Powered-By', async () => {
    const respuesta = await request(appDePrueba()).get('/no-existe');
    expect(respuesta.status).toBe(404);
    expect(respuesta.headers['x-powered-by']).toBeUndefined();
    expect(respuesta.headers['content-security-policy']).toBeDefined();
    expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
    expect(respuesta.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('un error no controlado → 500 con el ID de la petición, sin detalles internos', async () => {
    const app = appDePrueba({
      ejecutor: {
        ejecutarCiclo: async () => {
          throw new Error('detalle interno secreto');
        },
      },
    });
    const respuesta = await request(app).post('/interno/tick').set('X-Tick-Token', TOKEN_PRUEBA);
    expect(respuesta.status).toBe(500);
    expect(respuesta.body.error).toBe('interno');
    expect(JSON.stringify(respuesta.body)).not.toContain('secreto');
  });
});
