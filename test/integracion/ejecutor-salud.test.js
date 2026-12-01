import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { leerMigraciones, migrar } from '../../src/db/migrador.js';
import { consultar, crearPool } from '../../src/db/pool.js';
import { crearEjecutor } from '../../src/trabajos/ejecutor.js';
import { crearLogger } from '../../src/util/logger.js';
import { relojFijo, relojSistema } from '../../src/util/reloj.js';
import { DIR_APP, DIR_MIGRACIONES } from '../../src/util/rutas.js';
import { carpetaTemporal, configDePrueba, TOKEN_PRUEBA } from '../apoyo/app.js';
import { crearBdDePrueba } from '../apoyo/bd.js';

const logger = crearLogger('silent');
const espera = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

describe('ejecutor de trabajos y /salud/lista', () => {
  /** @type {Awaited<ReturnType<typeof crearBdDePrueba>>} */
  let bd;
  const migraciones = leerMigraciones(DIR_MIGRACIONES);

  beforeAll(async () => {
    bd = await crearBdDePrueba();
    await migrar({ pool: bd.pool, directorio: DIR_MIGRACIONES });
  });
  afterAll(async () => {
    await bd.destruir();
  });

  /** @param {Partial<Parameters<typeof crearApp>[0]>} [sobrescribir] */
  function app(sobrescribir = {}) {
    return crearApp({
      config: /** @type {any} */ ({ ...configDePrueba, DB_NAME: bd.nombre }),
      logger,
      pool: bd.pool,
      reloj: relojSistema,
      ejecutor: crearEjecutor({ pool: bd.pool, logger, reloj: relojSistema }),
      migraciones,
      rutaArchivos: carpetaTemporal(),
      dirApp: DIR_APP,
      ...sobrescribir,
    });
  }

  it('TK-02: dos ciclos simultáneos → uno ejecuta y el otro responde "ocupado"', async () => {
    let ejecuciones = 0;
    const lento = {
      nombre: 'lento',
      ejecutar: async () => {
        ejecuciones += 1;
        await espera(400);
      },
    };
    // Dos ejecutores = dos procesos distintos compitiendo por el mismo lock de la BD.
    const a = crearEjecutor({ pool: bd.pool, logger, reloj: relojSistema, trabajos: [lento] });
    const b = crearEjecutor({ pool: bd.pool, logger, reloj: relojSistema, trabajos: [lento] });
    const estados = (await Promise.all([a.ejecutarCiclo(), b.ejecutarCiclo()])).map(
      (r) => r.estado,
    );
    expect(estados.sort()).toEqual(['ejecutado', 'ocupado']);
    expect(ejecuciones).toBe(1);
  });

  it('cada ciclo registra su latido; un trabajo que falla no detiene a los demás', async () => {
    const hechos = [];
    const ejecutor = crearEjecutor({
      pool: bd.pool,
      logger,
      reloj: relojSistema,
      trabajos: [
        {
          nombre: 'falla',
          ejecutar: async () => {
            throw new Error('falla a propósito');
          },
        },
        { nombre: 'sigue', ejecutar: async () => hechos.push('sigue') },
      ],
    });
    const resultado = await ejecutor.ejecutarCiclo('evento');
    expect(resultado).toMatchObject({ estado: 'ejecutado', resultado: 'con_errores' });
    expect(hechos).toEqual(['sigue']);

    const [latido] = await consultar(
      bd.pool,
      "SELECT * FROM trabajos_latido WHERE trabajo = 'ciclo'",
    );
    expect(latido.resultado).toBe('con_errores');
    const detalle =
      typeof latido.detalle === 'string' ? JSON.parse(latido.detalle) : latido.detalle;
    expect(detalle.origen).toBe('evento');
  });

  it('TK-03: al agotar el límite de tiempo, los trabajos que faltan quedan para el siguiente ciclo', async () => {
    const reloj = relojFijo('2026-12-01T10:00:00-05:00');
    const corridos = [];
    const ejecutor = crearEjecutor({
      pool: bd.pool,
      logger,
      reloj,
      limiteMs: 45_000,
      trabajos: [
        {
          nombre: 'largo',
          ejecutar: async () => {
            corridos.push('largo');
            reloj.avanzar(46_000);
          },
        },
        { nombre: 'siguiente', ejecutar: async () => corridos.push('siguiente') },
      ],
    });
    const resultado = await ejecutor.ejecutarCiclo();
    expect(corridos).toEqual(['largo']);
    expect(resultado).toMatchObject({ resultado: 'pospuesto' });
  });

  it('/salud/lista → 200 con todo en orden; TK-04: latido de más de 3 min → 503', async () => {
    const ahora = new Date();
    await crearEjecutor({ pool: bd.pool, logger, reloj: relojSistema }).ejecutarCiclo();

    const relojDosMinutos = relojFijo(ahora.getTime() + 2 * 60_000);
    const ok = await request(app({ reloj: relojDosMinutos })).get('/salud/lista');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({
      estado: 'lista',
      comprobaciones: { bd: true, migraciones: true, archivos: true, latido: true },
    });

    const relojCuatroMinutos = relojFijo(ahora.getTime() + 4 * 60_000);
    const viejo = await request(app({ reloj: relojCuatroMinutos })).get('/salud/lista');
    expect(viejo.status).toBe(503);
    expect(viejo.body.comprobaciones).toEqual({
      bd: true,
      migraciones: true,
      archivos: true,
      latido: false,
    });
  });

  it('/salud/lista con una migración pendiente → 503', async () => {
    const conPendiente = [
      ...migraciones,
      { version: '999', nombre: 'pendiente', archivo: '999_pendiente.sql', sql: '', checksum: 'x' },
    ];
    const respuesta = await request(app({ migraciones: conPendiente })).get('/salud/lista');
    expect(respuesta.status).toBe(503);
    expect(respuesta.body.comprobaciones.migraciones).toBe(false);
  });

  it('/salud/lista con la BD caída → 503 sin colgarse', async () => {
    const poolCaido = crearPool({ ...bd.config, DB_PORT: 1 });
    try {
      const inicio = Date.now();
      const respuesta = await request(app({ pool: poolCaido })).get('/salud/lista');
      expect(respuesta.status).toBe(503);
      expect(respuesta.body.comprobaciones.bd).toBe(false);
      expect(Date.now() - inicio).toBeLessThan(5_000);
    } finally {
      await poolCaido.end().catch(() => {});
    }
  });

  it('POST /interno/tick con token ejecuta un ciclo real', async () => {
    const respuesta = await request(app()).post('/interno/tick').set('X-Tick-Token', TOKEN_PRUEBA);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({ estado: 'ejecutado', resultado: 'ok' });
  });

  it('/interno/diagnostico informa motor, permisos sin contraseñas y módulos nativos', async () => {
    const respuesta = await request(app())
      .get('/interno/diagnostico')
      .set('X-Tick-Token', TOKEN_PRUEBA)
      .set('X-Forwarded-For', '203.0.113.7');
    expect(respuesta.status).toBe(200);
    const { bd: infoBd, proxy, modulos_nativos: modulos, archivos } = respuesta.body;
    expect(['MySQL', 'MariaDB']).toContain(infoBd.motor);
    expect(infoBd.zona_sesion).toBe('-05:00');
    expect(Array.isArray(infoBd.permisos)).toBe(true);
    expect(JSON.stringify(infoBd.permisos)).not.toMatch(
      /IDENTIFIED BY (PASSWORD )?'(?!\[redactado\])/i,
    );
    expect(proxy.saltos_x_forwarded_for).toBe(1);
    expect(modulos).toEqual({ argon2: 'ok', sharp: 'ok' });
    expect(archivos.escribible).toBe(true);
  });
});
