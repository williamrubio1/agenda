/**
 * Consulta el diagnóstico del entorno de un despliegue (GET /interno/diagnostico) y lo imprime.
 *   npm run diagnostico-entorno            (URL_BASE y TICK_SECRETO salen de .env.staging)
 * Llama varias veces para detectar si el hosting levanta más de un proceso de la app (PID distintos).
 */
const base = process.env.URL_BASE;
const token = process.env.TICK_SECRETO;

if (!base || !token) {
  console.error('Faltan URL_BASE y/o TICK_SECRETO (en .env.staging).');
  process.exit(1);
}

const url = new URL('/interno/diagnostico', base);
const pids = new Set();
let informe;

for (let intento = 1; intento <= 3; intento += 1) {
  const respuesta = await fetch(url, { headers: { 'X-Tick-Token': token } });
  if (!respuesta.ok) {
    console.error(`El diagnóstico respondió ${respuesta.status} ${respuesta.statusText}`);
    process.exit(1);
  }
  informe = await respuesta.json();
  pids.add(informe.proceso.pid);
}

console.log(JSON.stringify(informe, null, 2));
console.log(`\nProcesos distintos vistos en 3 llamadas: ${pids.size} (${[...pids].join(', ')})`);
