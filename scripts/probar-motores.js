/**
 * Ejecuta las pruebas de integración contra MySQL 8.4 y MariaDB (servicios de docker-compose.yml),
 * una tras otra. Requiere: docker compose up -d
 */
import { spawnSync } from 'node:child_process';

const motores = [
  { nombre: 'MySQL 8.4', puerto: '3307' },
  { nombre: 'MariaDB 11.4', puerto: '3308' },
];

let falla = false;
for (const motor of motores) {
  console.log(`\n=== Pruebas de integración en ${motor.nombre} (puerto ${motor.puerto}) ===`);
  const resultado = spawnSync('npx', ['vitest', 'run', 'test/integracion'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, PRUEBA_DB_PORT: motor.puerto },
  });
  if (resultado.status !== 0) falla = true;
}

process.exit(falla ? 1 : 0);
