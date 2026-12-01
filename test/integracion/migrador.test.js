import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ErrorMigracion,
  estadoMigraciones,
  leerMigraciones,
  migrar,
} from '../../src/db/migrador.js';
import { consultar } from '../../src/db/pool.js';
import { DIR_APP, DIR_MIGRACIONES } from '../../src/util/rutas.js';
import { carpetaTemporal } from '../apoyo/app.js';
import { crearBdDePrueba } from '../apoyo/bd.js';

/** @param {Record<string, string>} archivos */
function carpetaConMigraciones(archivos) {
  const dir = carpetaTemporal();
  for (const [nombre, sql] of Object.entries(archivos))
    fs.writeFileSync(path.join(dir, nombre), sql);
  return dir;
}

/** @param {import('mysql2/promise').Pool} pool */
async function tablas(pool) {
  const filas = await consultar(
    pool,
    'SELECT table_name AS nombre FROM information_schema.tables WHERE table_schema = DATABASE()',
  );
  return filas.map((f) => String(f.nombre)).sort();
}

describe('migrador', () => {
  /** @type {Awaited<ReturnType<typeof crearBdDePrueba>>} */
  let bd;
  beforeEach(async () => {
    bd = await crearBdDePrueba();
  });
  afterEach(async () => {
    await bd.destruir();
  });

  it('MG-03: aplica cada migración una sola vez; repetir no cambia nada', async () => {
    const dir = carpetaConMigraciones({
      '000_a.sql': 'CREATE TABLE a (id INT PRIMARY KEY);',
      '001_b.sql': "CREATE TABLE b (x VARCHAR(20));\nINSERT INTO b VALUES ('uno; dos');",
    });
    expect(await migrar({ pool: bd.pool, directorio: dir })).toEqual(['000', '001']);
    expect(await migrar({ pool: bd.pool, directorio: dir })).toEqual([]);
    expect(await consultar(bd.pool, 'SELECT x FROM b')).toEqual([{ x: 'uno; dos' }]);
    expect(await estadoMigraciones(bd.pool, leerMigraciones(dir))).toMatchObject({
      aplicadas: ['000', '001'],
      pendientes: [],
      alteradas: [],
      desconocidas: [],
    });
  });

  it('MG-02: una migración aplicada que cambió detiene el migrador y no aplica las siguientes', async () => {
    const dir = carpetaConMigraciones({ '000_a.sql': 'CREATE TABLE a (id INT);' });
    await migrar({ pool: bd.pool, directorio: dir });
    fs.writeFileSync(path.join(dir, '000_a.sql'), 'CREATE TABLE a (id BIGINT);');
    fs.writeFileSync(path.join(dir, '001_c.sql'), 'CREATE TABLE c (id INT);');

    await expect(migrar({ pool: bd.pool, directorio: dir })).rejects.toThrow(ErrorMigracion);
    await expect(migrar({ pool: bd.pool, directorio: dir })).rejects.toThrow(/000/);
    expect(await tablas(bd.pool)).not.toContain('c');
  });

  it('dos procesos migrando a la vez: cada migración se aplica una sola vez', async () => {
    const dir = carpetaConMigraciones({
      '000_a.sql': 'CREATE TABLE a (id INT);',
      '001_b.sql': 'CREATE TABLE b (id INT);',
    });
    const [uno, dos] = await Promise.all([
      migrar({ pool: bd.pool, directorio: dir }),
      migrar({ pool: bd.pool, directorio: dir }),
    ]);
    expect([...uno, ...dos].sort()).toEqual(['000', '001']);
  });

  it('el checksum no cambia entre saltos de línea de Windows (CRLF) y de Linux (LF)', () => {
    const lf = carpetaConMigraciones({ '000_a.sql': 'CREATE TABLE a (\n id INT\n);\n' });
    const crlf = carpetaConMigraciones({ '000_a.sql': 'CREATE TABLE a (\r\n id INT\r\n);\r\n' });
    expect(leerMigraciones(lf)[0].checksum).toBe(leerMigraciones(crlf)[0].checksum);
  });

  it('dos archivos con la misma versión → error', () => {
    const dir = carpetaConMigraciones({ '000_a.sql': 'SELECT 1;', '000_b.sql': 'SELECT 2;' });
    expect(() => leerMigraciones(dir)).toThrow(/000/);
  });

  it('las migraciones del proyecto aplican: 000 crea trabajos_latido', async () => {
    await migrar({ pool: bd.pool, directorio: DIR_MIGRACIONES });
    expect(await tablas(bd.pool)).toEqual(['schema_migraciones', 'trabajos_latido']);
  });

  it('MG-01 adelantada: el esquema original se aplica intacto como 001 en este motor', async () => {
    const dir = carpetaConMigraciones({
      '000_infraestructura.sql': fs.readFileSync(
        path.join(DIR_MIGRACIONES, '000_infraestructura.sql'),
        'utf8',
      ),
      '001_esquema_base.sql': fs.readFileSync(
        path.join(DIR_APP, 'docs', 'insumos', 'esquema_bd_triage.sql'),
        'utf8',
      ),
    });
    expect(await migrar({ pool: bd.pool, directorio: dir })).toEqual(['000', '001']);
    // 14 tablas del esquema original + schema_migraciones + trabajos_latido
    expect(await tablas(bd.pool)).toHaveLength(16);
    const [{ niveles }] = await consultar(
      bd.pool,
      'SELECT COUNT(*) AS niveles FROM niveles_triage',
    );
    expect(Number(niveles)).toBe(5);
  });
});
