# 02 · Arquitectura recomendada

> Stack: Node.js 22.x (código ESM, entrada CommonJS `app.cjs`) · Express 5 · MySQL o MariaDB de Hostinger (se confirma en la Fase 0) · SSR con EJS · WhatsApp Cloud API.
> Principio rector: **la base de datos es el único lugar con estado y el árbitro final de la concurrencia.** Ningún proceso guarda en memoria algo que no pueda perder.

## Resumen

- **Monolito modular**: un repositorio y un despliegue, con módulos de fronteras claras.
- **Prototipo en el hosting gestionado de Hostinger** (decisión del 2026-10-20). El apagado por inactividad se resuelve con un *tick* por cron cada minuto que ejecuta los trabajos en segundo plano (§1).
- **Una sola IPS, con varias sedes posibles.** Los datos de la institución viven en `parametros` y no en el código; si más adelante hay varias IPS, el cambio queda acotado a los repositorios.
- **Acceso del paciente con documento + fecha de nacimiento**, sin contraseña (Q28). El personal usa contraseña + TOTP.
- **Triage remoto por WhatsApp** como canal principal: bot determinista que usa los mismos servicios que la web. La IA es opcional y queda fuera de la ruta crítica ([06-bot-whatsapp](06-bot-whatsapp.md)).
- **Estabilidad ante alto tráfico**: restricciones `UNIQUE` contra doble reserva, actualizaciones condicionales, reintento de deadlocks, patrón *outbox* para WhatsApp y un solo ejecutor de trabajos a la vez.
- **Capacidad**: operación esperada de 500 casos/día, diseñada y probada para 10.000 (§2).

---

## 1. Hosting: prototipo en el hosting gestionado de Hostinger

Comportamientos que Hostinger documenta, y cómo se resuelven:

| Comportamiento documentado | Riesgo | Solución |
|---|---|---|
| La app se detiene tras un periodo sin tráfico y arranca con la siguiente petición | Motor de agendamiento, escalamiento y reintentos se detienen de noche | Tick cada minuto (abajo) |
| Cada despliegue sobrescribe `hbuilds/` y `public_html`, y borra los builds anteriores | **Las fotos y documentos guardados dentro de la app se pierden en cada despliegue** | `RUTA_ARCHIVOS` fuera de la carpeta de despliegue (ej. `~/agenda_privado/archivos`). Al arrancar se verifica que exista y se pueda escribir |
| Node debe conectarse por `127.0.0.1` y no por `localhost` (resuelve a IPv6) | Fallos de conexión | `DB_HOST=127.0.0.1` |
| La salida del cron se descarta por defecto | Fallas silenciosas | Redirigir a `~/logs/tick.log` + latido en la BD |
| No documenta motor ni versión de BD, ni límite de conexiones | Pool mal dimensionado → errores bajo carga | Script `npm run diagnostico-entorno` en la Fase 0. El pool se ajusta al valor real |
| LiteSpeed carga el archivo de entrada con `require()` (verificado en este hosting el 2026-11-28) | Una entrada ESM muere al cargar y el sitio responde la página 503 de Hostinger (`Server: hcdn`) | Entrada CommonJS `app.cjs` que importa el código ESM (D10). Se prueba en CI (TK-07) |
| Los archivos de `public/` los sirve LiteSpeed directamente, sin pasar por Express | No llevan las cabeceras de `helmet` | En `public/` solo van CSS, JS e imágenes públicas; las cabeceras de seguridad las ponen las páginas HTML, que sí pasan por Express |
| La app debe responder rápido al arrancar | Si espera a la BD antes de abrir el puerto, el arranque en frío falla | `servidor.js` abre el puerto primero; el estado de la BD se informa en `/salud/lista` |

### Recursos del plan (hPanel, 2026-10-20)

2 núcleos de CPU · 3 GB de RAM · 50 GB de disco · 600.000 inodos · 120 procesos · 50 sitios · Node 18/20/22/24.

- **Se comparten con todos los sitios de la cuenta**, incluido el webhook de LegalMédica. Un pico en otro sitio afecta a este.
- **CPU y RAM alcanzan para la meta.** 21 peticiones/s de páginas SSR con consultas indexadas usan una fracción de un núcleo. El ingreso del paciente es una consulta indexada (Q28), sin hash. El hash argon2id solo se usa para el personal, con los parámetros de OWASP (19 MB, 2 iteraciones) y un máximo de 4 hashes simultáneos (~80 MB).
- **El disco es el límite real a 10.000 casos/día.** Con fotos reducidas a ~150 KB y 90 días de retención ocuparían ~27 GB; a 500 casos/día, ~1,4 GB. Hay alerta al 70 % de disco o de inodos, y superar ese umbral es criterio para pasar a VPS o a almacenamiento externo de archivos.

### Solución al apagado: tick cada minuto, en 5 capas

1. **Cron de hPanel cada minuto** (`* * * * *`):
   ```sh
   curl -fsS -m 55 -X POST -H "X-Tick-Token: <TICK_SECRETO>" https://<dominio>/interno/tick >> ~/logs/tick.log 2>&1
   ```
   La petición despierta la app si estaba detenida y **ejecuta un ciclo de todos los trabajos dentro de esa misma petición**, con un límite de 45 s. Como la app recibe tráfico cada minuto, en la práctica no llega a detenerse. Si el servidor no tuviera `curl`, se hace la misma llamada con `php -r` (PHP viene en el plan).
2. **Trabajos que se ponen al día**: cada trabajo procesa todo lo que la BD marca como vencido, no "lo ocurrido desde el último tick". Si se pierden ticks, el siguiente recupera todo. Nada depende de temporizadores en memoria.
3. **Disparo inmediato por eventos**: al reportar una bandera roja, clasificar, publicar franjas o cancelar, la misma petición ejecuta el trabajo afectado justo después de responder. La alerta de bandera roja y el agendamiento no esperan al minuto; el tick es la red de seguridad.
4. **Un ejecutor a la vez**: `GET_LOCK('agenda_trabajos', 0)` impide que dos ticks, o un tick y un evento, se pisen. El segundo responde 202 y sale.
5. **Vigilancia**: `/salud/lista` responde 503 si el último latido tiene más de 3 min. Un monitor externo gratuito (UptimeRobot o Better Stack, cada 5 min) consulta esa ruta y avisa por correo o WhatsApp si el cron deja de funcionar.

**Resultado:** en horas valle el retraso máximo de un trabajo de fondo es de ~1 min, y una falla del cron se detecta en ≤ 5 min. El mismo código corre en un VPS cambiando `MODO_TRABAJOS=proceso` (§11).

## 2. Capacidad

| Escenario | Casos/día | Hora pico (25 %) | Peticiones/s en la hora pico* |
|---|---|---|---|
| Operación esperada | 500 | 125 casos/h | ≈ 1 |
| Preparados para | 10.000 | 2.500 casos/h | ≈ 21 (ráfagas ×3 ≈ 60) |

\* ~30 peticiones por recorrido de paciente, más enfermería, médicos y archivos estáticos.

**Metas de diseño**, que cubren 10.000 casos/día con un margen de 2,5 veces:

| Métrica | Meta |
|---|---|
| Capacidad sostenida | 50 peticiones/s, 300 usuarios concurrentes |
| Ráfaga | 150 peticiones/s durante 5 min, errores < 1 % |
| Latencia de páginas | p95 < 400 ms · p99 < 1 s |
| Latencia de escrituras (crear caso, agendar) | p95 < 800 ms |
| Errores 5xx | < 0,1 % |
| Bandera roja → alerta visible a enfermería | < 60 s |
| Retraso máximo de trabajos de fondo | ≤ 1 min |
| Disponibilidad mensual | ≥ 99,5 % |

**Volumen de datos a 10.000 casos/día**
- ~3,6 M casos/año.
- ~35 M eventos de log/año.
- Fotos: si el 20 % adjunta una (reducida a ~150 KB), unos 300 MB/día.

Por eso se definen:
- **Retención de fotos**: 90 días después de cerrar el caso, parametrizable. La foto solo sirve al triage; la Ley 1581 exige guardar datos solo mientras se necesiten. Validar con jurídica.
- **Archivo anual de `log_eventos`.**

A 500 casos/día el volumen es pequeño para el hosting (~15 MB/día de fotos).

**El límite real a 10.000 casos/día será el personal, no el software.** A unos 4 min por triage son ~670 horas de enfermería al día. La cola y los KPIs lo hacen visible.

**Riesgos reales del alto tráfico**, que la arquitectura ataca:
1. Concurrencia: doble reserva o doble clasificación.
2. Llamadas lentas a Meta dentro de una petición.
3. Agotar las conexiones de la BD.
4. Reportes pesados en hora pico.
5. Trabajos que no corren.

## 3. Vista general

```mermaid
flowchart LR
  U["Pacientes y personal<br/>(celular / PC)"] -->|HTTPS| PX["Proxy de Hostinger<br/>TLS"]
  CR["Cron hPanel<br/>cada minuto"] -->|"POST /interno/tick (token)"| PX
  MON["Monitor externo<br/>cada 5 min"] -->|"GET /salud/lista"| PX
  PX --> W["App Node 22 · Express 5 · EJS<br/>web + bot de WhatsApp + trabajos por tick y por evento"]
  W -.->|"opcional · solo texto libre, sin datos personales"| IA["Proveedor de IA"]
  W -->|"127.0.0.1"| DB[("BD Hostinger<br/>datos · sesiones · outbox · locks")]
  W --> FS[/"~/agenda_privado/archivos<br/>fuera de la carpeta de despliegue"/]
  W -->|"Graph API (plantillas)"| META["WhatsApp Cloud API"]
  META -->|"webhook firmado"| PX
```

## 4. Decisiones de arquitectura

| # | Decisión | Alternativa descartada | Motivo |
|---|---|---|---|
| D1 | Monolito modular | Microservicios | Un dominio y un equipo pequeño. Caso, cita y cupo cambian en **una** transacción ACID. Es más fácil de probar y operar |
| D2 | SSR con EJS + JS mínimo (mejora progresiva) | SPA con React | Páginas livianas en celulares de gama baja, funciona sin JS, sin paso de compilación y con menos superficie de fallo |
| D3 | Express 5 | Express 4 / Fastify | Captura los errores de funciones `async`. El cuello de botella no es el framework |
| D4 | La BD como única dependencia con estado (sesiones, cola, locks, límites) | Redis | El hosting no ofrece Redis; una pieza menos que puede fallar |
| D5 | Sesión en servidor con cookie `HttpOnly` | JWT | Revocación inmediata y sin tokens expuestos al JS. Las sesiones sobreviven a los reinicios de la app |
| D6 | Patrón *outbox* para notificaciones | Llamar a Meta dentro de la petición | Si Meta cae o está lento, el agendamiento no se rompe y los reintentos están garantizados |
| D7 | Concurrencia optimista (`UPDATE … WHERE estado = …` + filas afectadas) + `UNIQUE` + reintento de deadlock | Bloqueos en memoria | La BD decide, con uno o con N procesos |
| D8 | Un ejecutor de trabajos a la vez (`GET_LOCK`) | Ejecutar en cada disparo | Evita agendar dos veces el mismo caso |
| D9 | Cola de enfermería por consulta cada 15 s + notificación del navegador | WebSocket/SSE | Funciona detrás del proxy de Hostinger y su carga es trivial |
| D10 | Código en JavaScript ESM + JSDoc verificado con `tsc --checkJs` en CI. **Entrada CommonJS `app.cjs`** que hace `import('./src/servidor.js')`; `package.json` con `"type": "module"`, `"main": "app.cjs"` y `"start": "node app.cjs"` | TypeScript compilado · entrada ESM · todo en CommonJS | Tipos verificados sin paso de compilación. LiteSpeed carga la entrada con `require()`: con una entrada ESM la app no arranca (P-29). El resto del código sigue en ESM, que exigen dependencias como `file-type` |
| D11 | Vitest + Supertest + Playwright + k6 | Jest / `node:test` | ESM nativo, reloj falso, umbrales de cobertura y pruebas de mutación (Stryker) |
| D12 | argon2id para las contraseñas del personal | bcrypt | Recomendación vigente de OWASP. Los pacientes no tienen contraseña (D20) |
| D13 | Archivos en disco privado **fuera de la carpeta de despliegue**, servidos por una ruta con control de acceso | Dentro de la app / URL pública | Son datos de salud; Hostinger sobrescribe la carpeta en cada despliegue |
| D14 | Hora de Colombia (`-05:00`) fija en Node (`TZ`) y en cada conexión de BD | UTC + conversión | Colombia no cambia de horario y las franjas `DATE`/`TIME` son hora local. Una prueba lo verifica |
| D15 | Trabajos disparados por tick (cron) y por eventos | Temporizadores dentro del proceso | Hostinger detiene la app sin tráfico. El tick funciona igual en un VPS |
| D16 | Una sola IPS, con identidad en `parametros` | Multi-IPS desde ya | Decisión del 2026-10-20. Todo el SQL está en repositorios: agregar `ips_id` después es acotado |
| D17 | Bot determinista (menús y WhatsApp Flows); IA solo para entender texto libre, por un adaptador intercambiable | Bot basado en IA | Más estable y predecible; la plataforma no clasifica (principio 1); permite cambiar de la API gratuita a GPT o Claude sin tocar el bot |
| D18 | La enfermera atiende solo desde la plataforma; sus mensajes al paciente salen por WhatsApp desde el caso | WhatsApp personal de la enfermera | Trazabilidad (R6) y los datos de salud no salen de la plataforma |
| D19 | Rol `administrativo` (personal de la IPS), separado de `administrador` (operador tecnológico) | Un solo rol de administración | Mantiene la separación legal operador / IPS del documento funcional |
| D20 | El paciente ingresa con tipo y número de documento + fecha de nacimiento, sin contraseña ni códigos (Q28) | Contraseña · código por WhatsApp | Nada que olvidar para adultos mayores. El riesgo de suplantación se acepta y se mitiga ([01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29), [07 A-10](07-seguridad.md#2-modelo-de-amenazas)) |
| D21 | Selección de cupo en una función pura (`dominio/seleccionCupo.js`): regla de sede y, dentro de cada grupo de sedes, planta primero con la bolsa como respaldo (Q29) | Ordenar solo por hora | La misma función sirve al motor, a la reasignación y a los cupos liberables; se prueba al minuto con reloj falso |

## 5. Estructura del repositorio

```
agenda/
├─ app.cjs                   # entrada CommonJS para LiteSpeed: import('./src/servidor.js') (D10)
├─ package.json              # "type": "module", "main": "app.cjs", engines ">=22.12 <25"
├─ src/
│  ├─ app.js                 # crea la app Express (sin listen): se prueba con Supertest
│  ├─ servidor.js            # abre el puerto primero, luego verifica la BD; apagado ordenado (SIGTERM)
│  ├─ config/                # carga .env y lo valida con zod: si falta algo, no arranca
│  ├─ db/                    # pool mysql2, conTransaccion() con reintento, migrador, lock
│  ├─ dominio/               # reglas PURAS, sin BD ni HTTP (lo más probado del sistema)
│  │   prioridad.js · banderaRoja.js · politicaCitas.js · estados.js · seleccionCupo.js · escalamiento.js · horario.js · conversacion.js · inasistencia.js
│  ├─ modulos/               # un directorio por módulo: rutas · controlador · servicio · repositorio · validacion · vistas
│  │   auth/ pacientes/ casos/ triage/ agenda/ medicos/ notificaciones/ whatsapp/ admin/ kpi/ auditoria/ publico/
│  ├─ integraciones/         # cliente de WhatsApp Cloud API · ia/ (adaptador: ninguno | gratuito | gpt | claude)
│  ├─ trabajos/              # ejecutor.js (un ciclo con lock y límite de tiempo) + un archivo por trabajo
│  ├─ web/                   # middlewares: sesión, csrf, rbac, límites, errores, cabeceras, idempotencia
│  ├─ vistas/  ·  public/    # plantillas EJS base, CSS con variables, JS mínimo
│  └─ util/reloj.js          # reloj inyectable: las pruebas controlan "ahora"
├─ db/migraciones/           # 000_infraestructura.sql · 001_esquema_base.sql (intacto) · 002_ajustes.sql · …
├─ db/semillas/              # niveles de triage, síntomas, parámetros, usuario admin inicial
├─ scripts/                  # migrar · diagnostico-entorno · invariantes · respaldo
├─ test/unit · test/integracion · test/e2e · test/carga · test/fabricas
├─ docs/
├─ docker-compose.yml        # MySQL 8.4 + MariaDB para pruebas locales
└─ .github/workflows/ci.yml
```

**Regla de capas:** `rutas → controlador → servicio → (dominio + repositorio)`. El dominio no importa nada de Express ni de la BD. El repositorio es el único que escribe SQL. Toda consulta va parametrizada y `multipleStatements` queda desactivado.

## 6. Patrones de confiabilidad

| Patrón | Dónde | Detalle |
|---|---|---|
| Transacción con reintento | Todo lo que cambia caso, cita o cupo | `conTransaccion(fn)` reintenta hasta 3 veces ante deadlock (1213) o espera de bloqueo (1205), con espera aleatoria |
| Actualización condicional | Tomar caso, ocupar cupo, cambiar estados | `UPDATE … SET estado='ocupada' WHERE id=? AND estado='publicada'`. Si afecta 0 filas, responde 409 "otra persona lo tomó" |
| Restricción como red de seguridad | Citas | `UNIQUE (cupo_activo)` y `UNIQUE (caso_activo)`: aunque el código falle, la BD rechaza la doble reserva |
| Idempotencia | Crear caso, webhooks, envíos | Llave única en el formulario (doble clic = 1 caso); `webhook_eventos` con el ID de Meta; cada notificación se reclama con un `UPDATE` condicional antes de enviarla, para que el evento y el tick no la envíen dos veces |
| Outbox | Notificaciones | Se insertan **en la misma transacción** que el evento. Reintentos a 1 min, 5 min, 15 min y 1 h; nunca se reintenta un 4xx de Meta |
| Ejecutor único | Trabajos | `GET_LOCK` sobre una conexión dedicada. Si la app muere, la BD libera el lock |
| Límite de tiempo por ciclo | Tick | 45 s. Lo pendiente queda para el siguiente tick, sin pérdida |
| Latido | Trabajos | Cada ciclo escribe en `trabajos_latido`; `/salud/lista` responde 503 si pasan más de 3 min |
| Caché en memoria | Catálogos y parámetros | 60 s. Tras un arranque en frío se recarga sola |
| Pool acotado | BD | `connectionLimit` por debajo del `max_user_connections` real, cola con tiempo máximo. Si se agota, responde 503 de inmediato en lugar de colgarse |
| Apagado ordenado | App | Ante `SIGTERM` deja de aceptar peticiones, termina las que están en curso y cierra el pool |
| Reloj inyectable | Reglas de tiempo | Ventana de cancelación, escalamiento y vencimiento se prueban al segundo |

## 7. Máquinas de estado

La secuencia sigue el §6 del documento funcional. Cualquier transición no listada se rechaza. Las tablas viven en `dominio/estados.js` y las pruebas recorren todas las combinaciones.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> recibido: captura iniciada
  recibido --> en_cola: caso completo
  en_cola --> en_revision: enfermera toma (con expiración)
  en_revision --> en_cola: toma vence / la suelta
  en_revision --> clasificado: confirma nivel oficial
  clasificado --> agendado: motor o enfermera
  clasificado --> derivado_presencial: niveles_solo_derivacion (I–II por defecto) o criterio clínico
  clasificado --> descartado
  agendado --> clasificado: reasignación sin cupo o cupo liberado por falta de check-in
  en_cola --> retirado: el paciente retira el caso (Q19)
  clasificado --> retirado
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> programada
  programada --> confirmada: check-in del paciente (F-04)
  programada --> cancelada: paciente (cupo vuelve a la cola, F-03)
  confirmada --> cancelada
  programada --> reasignada: ausencia del médico (nueva cita con reasignada_desde)
  confirmada --> reasignada
  confirmada --> atendida
  confirmada --> no_asistio
  programada --> no_asistio
```

> - Cupo: `publicada → ocupada → vencida`, más `ocupada → publicada` al cancelar (F-09, necesario para R9).
> - *Liberable* no es un estado: es una condición calculada (cita `programada`, sin *check-in*, pasado el cierre de la ventana). Así no hace falta un trabajo que la marque y no puede quedar desincronizada.
> - Cancelación del paciente: el cupo vuelve a la cola. Cancelación administrativa (con motivo obligatorio) o ausencia del médico: el paciente se reasigna con la regla de selección de cupo (§8, D21; la bolsa cubre si no hay planta oportuna) o vuelve a la espera priorizada (F-03).

## 8. Motor de agendamiento

Corre en cada tick y justo después de clasificar, publicar franjas o cancelar. Hay una sola especialidad, pero **varias sedes** ([01 G.6](01-diagnostico.md#g6-sedes--aprobadas-q27)) y dos orígenes de cupo: **planta** y **bolsa** ([01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29)). Si un caso no encuentra cupo, sigue esperando y el motor pasa al siguiente. El ciclo termina cuando no quedan cupos libres o se agota el tiempo.

**Selección del cupo (D21).** La función pura `seleccionCupo` decide en dos pasos:
1. **Dentro de cada grupo de sedes** (la preferida; las otras, si el paciente las acepta): se toma el primer cupo de **planta**. Se toma el primero de la **bolsa** si no hay de planta o si llega al menos `ventaja_bolsa_min` (60) minutos antes (Q29).
2. **Entre grupos:** se usa el de la sede preferida, salvo que no haya o que el de otra sede aceptada llegue al menos `ventaja_otra_sede_min` (60) minutos antes (Q26).

```text
por cada caso 'clasificado' (niveles fuera de niveles_solo_derivacion), en orden (nivel, solicitado_en),
hasta agotar cupos o tiempo:
  BEGIN
    SELECT caso FOR UPDATE                          -- ¿sigue 'clasificado'?
    candidatos ← primer cupo libre por (grupo de sedes × origen):   -- hasta 4 consultas por idx_disp_motor
      SELECT … FROM disponibilidad JOIN medicos JOIN usuarios
        WHERE estado='publicada' AND origen=? AND sede del grupo
          AND inicio >= NOW() + antelación_mínima AND médico verificado y activo
        ORDER BY inicio LIMIT 1
    cupo ← seleccionCupo(candidatos, sede_preferida, acepta_otra_sede, parámetros)
    sin cupo libre  → ¿hay una cita liberable, en una sede compatible, cuyo caso tenga MENOR prioridad?
                        sí → cancelar esa cita (origen 'sistema'), su caso vuelve a la espera
                             con su hora original, avisar al paciente y usar ese cupo
                        no → ROLLBACK; el caso sigue en espera y se pasa al siguiente
    UPDATE disponibilidad SET estado='ocupada' WHERE id=? AND estado='publicada'  -- debe afectar 1 fila;
                                                                                  -- si afecta 0, otro lo tomó: se repite la búsqueda
    INSERT cita (sede_id y origen_bolsa copiados del cupo, bloqueo_cambios_en según Q5, es_automatica=1)
    UPDATE caso SET estado='agendado' WHERE id=? AND estado='clasificado'
    INSERT log_eventos ; INSERT notificaciones (outbox)
  COMMIT
  si cupo.inicio supera el tiempo máximo del nivel → marcar escalamiento a enfermería
```

- El agendamiento manual de la enfermera usa las mismas funciones del servicio, pero ella puede elegir cualquier cupo disponible (R3). Si elige un cupo que el motor acaba de tomar, recibe 409 y la lista se actualiza.
- La **reasignación** por ausencia del médico o cancelación administrativa (Flujo D) usa la misma `seleccionCupo`: si no hay cupo de planta oportuno, lo cubre la bolsa (R5).

**Trabajos en segundo plano** (todos dentro del ejecutor único)

| Trabajo | Disparo | Función |
|---|---|---|
| Motor de agendamiento | Tick + clasificar, publicar, cancelar | Agenda casos clasificados |
| Despachador de notificaciones | Tick + evento (envío inmediato si la prioridad es máxima) | Envía el outbox por prioridad, con reintentos |
| Escalamiento | Tick | Casos sin tomar o sin agendar fuera de tiempo: reenvía, sube prioridad, notifica a más personas. Los tiempos cuentan solo dentro del horario de operación (F-01) |
| Inicio de turno | Tick (hora de apertura) | Alerta a enfermería con los casos recibidos fuera de horario, banderas rojas primero (F-01) |
| Liberar tomas | Tick | Casos en revisión con toma vencida vuelven a la cola |
| Vencer cupos | Tick (cada 5 min) | `publicada` y ya pasada → `vencida` |
| KPI diario | Tick (cada hora y a las 00:15) | Recalcula agregados |
| Limpieza | Tick (03:00) | Sesiones y códigos vencidos, archivos huérfanos, fotos fuera de retención |
| Recordatorio de *check-in* | Tick | Avisa al abrir la ventana (24 h antes) y 1 h antes de su cierre (3 h antes de la cita). Al cierre, la cita sin *check-in* queda liberable (Q20) |

### Horarios configurables (F-01)

Todo vive en `parametros` y lo edita el administrador. La lógica está en `dominio/horario.js`: funciones puras, probadas con reloj falso.

| Horario | Por defecto | Efecto |
|---|---|---|
| Captura de casos | 24/7 | Si se restringe (para otra IPS), fuera de él la plataforma muestra el aviso 123 y no recibe casos |
| Triage (enfermería en turno) | 7:00–19:00, ampliable a 24/7 | Fuera de él: aviso 123 que el paciente confirma, el caso espera la apertura y los tiempos de escalamiento se pausan |
| Citas | 7:00–19:00, por día de la semana **y por sede** | Las franjas solo se publican dentro de él; el motor nunca agenda fuera |
| Festivos y cierres | Tabla `calendario_excepciones` | Aplican a triage y citas, para todas las sedes o para una |

Cambiar un horario no altera las citas ya agendadas: solo aplica hacia adelante.

## 9. Seguridad

Referencia: **OWASP ASVS nivel 2**. El modelo de amenazas completo, que incluye el bot, la IA y el abuso por WhatsApp, está en [07-seguridad](07-seguridad.md).

- **Autenticación de pacientes** (Q28): tipo y número de documento + fecha de nacimiento, sin contraseña. La comparación se hace siempre, aunque el documento no exista, para que el tiempo de respuesta no lo delate. Cada ingreso queda en `log_eventos` y el paciente ve su "último ingreso". Al cambiar el celular, se avisa al número anterior. El portal del paciente no muestra síntomas ni fotos.
- **Autenticación del personal**: contraseña con argon2id + TOTP (obligatorio para administradores y administrativos; recomendado para enfermería y médicos). El secreto TOTP se guarda cifrado con una clave de `.env`. Si se olvida la contraseña, la restablece un administrador.
- **Sesión**: el ID de sesión se regenera al ingresar. Cookies `Secure`, `HttpOnly`, `SameSite=Lax`. Inactividad máxima de 30 min para pacientes (con aviso) y 15 min para personal.
- **Fuerza bruta**: límite por IP y por documento (`rate-limiter-flexible` con almacén en BD), bloqueo temporal de 15 min (nunca permanente) y mismo mensaje y tiempo de respuesta exista o no el usuario. Valores en [07 §4](07-seguridad.md#4-límites-configurables-valores-iniciales).
- **Proxy**: `trust proxy` ajustado al número exacto de proxies de Hostinger, verificado en la Fase 0. Mal configurado, un atacante falsifica su IP y evade los límites.
- **Autorización**: negación por defecto. Cada ruta declara sus roles y una prueba falla si aparece una ruta sin política. Las consultas de pacientes **siempre** filtran por el `paciente_id` de la sesión (evita IDOR).
- **CSRF**: token sincronizado en todos los formularios (`csrf-sync`).
- **Cabeceras**: `helmet` con CSP sin scripts en línea y HSTS.
- **Plantillas**: nunca pasar `req.body` o `req.query` directamente a `res.render` (vector de inyección conocido en EJS).
- **Archivos**: máximo 5 MB, tipo validado por contenido (`file-type`). Las imágenes se reprocesan con `sharp` (elimina EXIF/GPS). Nombre aleatorio, fuera de la carpeta de despliegue.
- **Tick**: `/interno/tick` exige el token (comparación de tiempo constante) y tiene límite de frecuencia.
- **Webhook de Meta**: valida `X-Hub-Signature-256` con el *app secret*, responde 200 de inmediato y procesa después.
- **Bot**: identificación por número registrado o, desde otro número, por documento + fecha de nacimiento, con el mismo acceso que la web (Q28). Máximo 3 intentos fallidos por hora. Toda respuesta de un Flow se valida de nuevo en el servidor.
- **IA**: sin datos personales; la API gratuita solo con datos ficticios ([06 §8](06-bot-whatsapp.md#8-ia-adaptador-opcional-q17)).
- **Secretos**: en las variables de entorno de hPanel y en `.env` local, validados al arrancar; `.env.example` sin valores reales.
- **BD**: en el hosting compartido quizá no se puedan dar permisos por tabla (se revisa con `SHOW GRANTS`). Como compensación, ningún repositorio contiene `UPDATE` ni `DELETE` sobre `log_eventos`, y una prueba lo verifica.
- **Logs**: `pino` con redacción automática de documento, celular, contraseña, tokens y cookies.
- **Dependencias**: `npm audit` y Dependabot en CI; `package-lock.json` siempre versionado.
- **WhatsApp**: sin síntomas ni diagnósticos en los mensajes; solo "tienes una cita, ingresa aquí".

## 10. Entornos, despliegue, respaldos y observabilidad

**Entornos**

| Entorno | Dónde | BD |
|---|---|---|
| Local | PC con Docker | MySQL 8.4 y MariaDB en contenedores |
| CI | GitHub Actions | Contenedores de servicio (matriz Node 22/24 × MySQL/MariaDB) |
| Staging | 2.ª app Node en Hostinger: `staging-aienda.soluctiasas.com` | BD separada |
| Prototipo | App Node en Hostinger: `aienda.soluctiasas.com` | BD propia |

La configuración paso a paso está en [10-despliegue-hostinger](10-despliegue-hostinger.md).
| Carga | PC o VPS temporal con Docker limitado a recursos parecidos al plan | Datos sintéticos |

**Despliegue**
- Hostinger despliega desde GitHub al hacer push a la rama configurada. **Staging ← `main`** y **prototipo ← `prototipo`**. La rama `prototipo` solo avanza cuando validas una versión (etiqueta `v0.N.0`).
- **Migraciones**: `npm run migrar` desde tu PC contra la BD remota (Remote MySQL con tu IP), **antes** de desplegar. Al arrancar, la app compara la versión del esquema; si falta una migración, `/salud/lista` responde 503.
- Las migraciones siguen el patrón *expandir → migrar → contraer*, para que la versión anterior siga funcionando mientras tanto.
- **Vuelta atrás**: push del commit anterior a la rama, porque Hostinger borra los builds viejos.

**Respaldos**
- Copias automáticas de Hostinger (frecuencia según el plan; se verifica en hPanel).
- Volcado diario propio por cron a `~/agenda_privado/respaldos` y copia semanal fuera de Hostinger. Incluye los archivos subidos.
- **Restauración probada cada mes en staging.**

**Observabilidad**
- Logs JSON con ID de petición (visibles en los *runtime logs* de hPanel) y `~/logs/tick.log`.
- `GET /salud` (la app vive) y `GET /salud/lista` (BD, esquema, carpeta de archivos y latido de trabajos).
- Monitor externo cada 5 min con alerta.
- Panel técnico en administración: cola de triage, outbox pendiente o fallido, último latido y uso del pool.

## 11. Ruta de crecimiento

0. **Hosting gestionado (hoy):** prototipo y operación de 500 casos/día. Las pruebas de carga dirán hasta dónde llega.
1. **VPS**, cuando ocurra cualquiera de estos hechos medibles:
   - el perfil de 10.000 casos/día no pasa en el hosting;
   - aparecen errores por límite de conexiones o de CPU;
   - la BD, el disco o los inodos superan el 70 % del plan;
   - se necesita tiempo real (SSE).

   El cambio es solo de infraestructura: mismo código con `MODO_TRABAJOS=proceso`, Nginx + PM2 + MySQL 8.4 LTS (MySQL 8.0 quedó sin soporte en abril de 2026). La guía de migración se escribe en la Fase 11.
2. **Subir el plan del VPS** (escalado vertical) y agregar una réplica de lectura para los KPIs.
3. **Varios servidores web** con balanceador, Redis y almacenamiento de objetos para archivos.

El código ya está preparado porque el estado vive en la BD y no en la memoria del proceso.

## 12. Dependencias propuestas

Las versiones exactas se fijan en la Fase 0 con `package-lock.json`.

| Uso | Paquete |
|---|---|
| HTTP | `express@5`, `helmet`, `compression` |
| BD | `mysql2` (pool con promesas) |
| Vistas | `ejs` |
| Sesión y CSRF | `express-session`, `express-mysql-session`, `csrf-sync` |
| Límites | `rate-limiter-flexible` |
| Validación | `zod` (entradas HTTP y variables de entorno) |
| Contraseñas y TOTP del personal | `argon2`, `otpauth` |
| Archivos | `multer@2`, `file-type`, `sharp` |
| Logs | `pino`, `pino-http` |
| Pruebas | `vitest`, `@vitest/coverage-v8`, `supertest`, `fast-check`, `@playwright/test`, `@axe-core/playwright`, `@stryker-mutator/core`, `k6` (binario aparte) |
| Calidad | `eslint`, `prettier`, `typescript` (solo `checkJs`) |

> `argon2` y `sharp` traen binarios precompilados. En la Fase 0 se confirma que el build de Hostinger los instala bien; si no, se usa `crypto.scrypt` (nativo de Node) para las contraseñas del personal, y los metadatos EXIF se eliminan con una función propia que quita esos segmentos del JPEG.
>
> En la Fase 0 también se verifica cómo maneja LiteSpeed el proceso: si envía `SIGTERM` al detenerlo y cuántos procesos de la app levanta. El ejecutor único (`GET_LOCK`) protege los trabajos en cualquier caso.
