/**
 * Aplica las migraciones pendientes a la BD configurada.
 *   Local:    npm run migrar           (usa .env)
 *   Staging:  npm run migrar:staging   (usa .env.staging, con Remote MySQL habilitado para su IP)
 * Solo imprime versiones; nunca credenciales.
 */
import { cargarConfigBd } from '../src/config/index.js';
import { estadoMigraciones, leerMigraciones, migrar } from '../src/db/migrador.js';
import { crearPool } from '../src/db/pool.js';
import { DIR_MIGRACIONES } from '../src/util/rutas.js';

const config = cargarConfigBd();
const pool = crearPool(config);

try {
  console.log(`BD: ${config.DB_NAME} en ${config.DB_HOST}:${config.DB_PORT}`);
  const aplicadas = await migrar({ pool, directorio: DIR_MIGRACIONES });
  const estado = await estadoMigraciones(pool, leerMigraciones(DIR_MIGRACIONES));
  console.log(
    aplicadas.length
      ? `Migraciones aplicadas ahora: ${aplicadas.join(', ')}`
      : 'No había migraciones pendientes.',
  );
  console.log(`Versiones en la BD: ${estado.aplicadas.join(', ') || '(ninguna)'}`);
  if (estado.desconocidas.length) {
    console.log(`Aviso: la BD tiene versiones sin archivo: ${estado.desconocidas.join(', ')}`);
  }
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
