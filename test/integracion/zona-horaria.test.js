import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar } from '../../src/db/pool.js';
import { crearBdDePrueba } from '../apoyo/bd.js';

// CI-03: el proceso de prueba corre en UTC, como un servidor cualquiera.
process.env.TZ = 'UTC';

describe('zona horaria de Colombia (CI-03, B-15, D14)', () => {
  /** @type {Awaited<ReturnType<typeof crearBdDePrueba>>} */
  let bd;
  beforeAll(async () => {
    bd = await crearBdDePrueba();
    await bd.pool.query(
      `CREATE TABLE t (id INT PRIMARY KEY, cuando DATETIME NOT NULL,
         creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    );
  });
  afterAll(async () => {
    await bd.destruir();
  });

  it('cada conexión del pool trabaja en -05:00', async () => {
    const conexiones = await Promise.all([1, 2, 3].map(() => bd.pool.getConnection()));
    try {
      for (const conexion of conexiones) {
        const [{ zona }] = await consultar(conexion, 'SELECT @@session.time_zone AS zona');
        expect(zona).toBe('-05:00');
      }
    } finally {
      conexiones.forEach((conexion) => conexion.release());
    }
  });

  it('una cita a las 23:30 de Bogotá se guarda como 23:30 y se lee como el mismo instante', async () => {
    const instante = new Date('2026-12-01T23:30:00-05:00');
    await bd.pool.query('INSERT INTO t (id, cuando) VALUES (1, ?)', [instante]);
    const [fila] = await consultar(
      bd.pool,
      "SELECT DATE_FORMAT(cuando, '%Y-%m-%d %H:%i') AS texto, cuando FROM t WHERE id = 1",
    );
    expect(fila.texto).toBe('2026-12-01 23:30');
    expect(fila.cuando.getTime()).toBe(instante.getTime());
  });

  it('CURRENT_TIMESTAMP de la BD va 5 horas detrás de UTC', async () => {
    await bd.pool.query('INSERT INTO t (id, cuando) VALUES (2, NOW())');
    const [{ desfase }] = await consultar(
      bd.pool,
      'SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), creado) AS desfase FROM t WHERE id = 2',
    );
    expect(Number(desfase)).toBeGreaterThanOrEqual(-301);
    expect(Number(desfase)).toBeLessThanOrEqual(-299);
  });
});
