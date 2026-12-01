# 04 · Plan de fases revisado

> Cambios frente al prompt original:
> - Cada fase incluye sus pruebas y un criterio de salida verificable.
> - La página pública mínima pasa a la Fase 2.
> - **Fase 8 nueva: bot de WhatsApp y triage remoto**, la innovación central (2026-10-20).
> - **Fase 11 nueva:** endurecimiento y salida del prototipo.
> - Los trámites con terceros se **planifican** en [08-tramites](08-tramites.md) y [09-catalogo-mensajes](09-catalogo-mensajes.md); se ejecutan solo con tu autorización.
> - Revisión del 2026-11-29: Q27, Q28 (acceso del paciente), Q29 (planta y bolsa) y D10 (entrada `app.cjs`).
>
> Tamaño relativo: S (pequeño), M (mediano), L (grande).

## Antes de empezar

- [x] `logica_funcional_triage.md` recibido y revisado (2026-10-20, [01 §F](01-diagnostico.md#f-revisión-del-documento-funcional)).
- [x] Decisiones Q1–Q29 resueltas ([01 §E](01-diagnostico.md#e-decisiones)). Q22 va en la propuesta a la IPS.
- [x] Cambios de BD aprobados: sección D (Q13), G.4 (Q24), G.5 (Q25), G.6 (Q27) y G.7 (2026-11-29).
- [x] Prompt v2 con todas las decisiones: [00-prompt-v2](00-prompt-v2.md).
- [x] Trámites con terceros planificados, sin ejecutar: [08-tramites](08-tramites.md) y [09-catalogo-mensajes](09-catalogo-mensajes.md).

## Trámites con terceros (planificados, sin ejecutar)

Mientras no se autoricen, cada fase usa su sustituto: simulador de Meta, catálogos de ejemplo con datos ficticios y textos en borrador. El detalle (pasos, insumos y sustitutos) está en [08-tramites](08-tramites.md).

| Trámite | Responsable | Necesario para |
|---|---|---|
| Número de WhatsApp dedicado (distinto del de LegalMédica) y verificación del negocio en Meta | SOLUCTIA + IPS | Fase 7 (envíos reales) |
| Plantillas de WhatsApp ([09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)) | SOLUCTIA | Fases 7 y 8 |
| Diseño y publicación del Flow de triage en Meta ([09 §3](09-catalogo-mensajes.md#3-flow-de-triage)) | SOLUCTIA | Fase 8 |
| Protocolo de triage remoto: catálogo de síntomas y banderas rojas, rangos de tiempo de evolución, tiempos por nivel, regla "ante la duda, presencial" y guion de 30 casos | Líder médico de la IPS | Fases 3–5 y 8 (antes del piloto) |
| Video educativo y preguntas del cuestionario por inasistencia | IPS | Fase 6 |
| Confirmar que la habilitación de la IPS cubre el triage remoto (telesalud) | IPS | Antes del piloto |
| Prueba de penetración externa (recomendada) | SOLUCTIA | Fase 11 |
| Política de tratamiento de datos y consentimiento: mencionar WhatsApp y, si se usa, el proveedor de IA. Contrato de transmisión | Jurídica de la IPS + SOLUCTIA | Fase 2 (texto en borrador) y antes del piloto (texto final) |
| Validación de la medida pedagógica por inasistencia (Q22) | Jurídica de la IPS | Fase 6 |
| Proveedor de IA con contrato de tratamiento de datos, **antes** de usar IA con pacientes reales | SOLUCTIA | Fase 8, si se activa |
| En Hostinger: app Node + BD de staging (subdominio) y, después, la de prototipo | SOLUCTIA | Fase 0 (staging) y Fase 11 (prototipo) |

## Fases

### Fase 0 — Andamiaje y base de calidad · M
**Entregables**
- Estructura del repositorio ([02-arquitectura §5](02-arquitectura.md#5-estructura-del-repositorio)).
- `package.json` con `"type": "module"`, `"main": "app.cjs"`, `engines: ">=22.12 <25"`, `.gitignore` y `.env.example`.
- Entrada `app.cjs` para LiteSpeed, que importa `src/servidor.js` (D10). El servidor abre el puerto antes de verificar la BD.
- Configuración validada con zod, pool MySQL con zona horaria fija, logger con redacción, manejador de errores, `/salud` y `/salud/lista`, apagado ordenado.
- Migrador versionado con checksum y migración `000_infraestructura.sql` (tabla `trabajos_latido`).
- Insumos **movidos** (no copiados) a `docs/insumos/`: documento funcional (manda), prompt original y esquema original. Nada del proyecto queda fuera del repo.
- `docker-compose.yml` (MySQL 8.4 + MariaDB), ESLint, Prettier y `checkJs`, Vitest, CI con la matriz completa, README.
- `/interno/tick` con el ejecutor de trabajos (lock, límite de 45 s, latido), todavía sin trabajos reales.
- `RUTA_ARCHIVOS` fuera de la carpeta de despliegue, verificada al arrancar.
- `npm run diagnostico-entorno` (consulta `GET /interno/diagnostico`, protegido con el token del tick): motor y versión de la BD, `max_user_connections`, `SHOW GRANTS`, proxies delante de la app, escritura en `RUTA_ARCHIVOS`, disco e inodos, carga de `argon2` y `sharp`, y cuántos procesos levanta LiteSpeed.
- Staging en Hostinger (`staging-aienda.soluctiasas.com`): app Node desde `main`, BD, variables de entorno, cron cada minuto y monitor externo, según [10-despliegue-hostinger](10-despliegue-hostinger.md).

**Pruebas:** no arranca si falta una variable; `/salud/lista` responde 503 con la BD caída; MG-02, MG-03, CI-03 (zona horaria), TK-02, TK-04, TK-07 y AR-06.

**Salida:**
- CI en verde y `npm test` en verde en tu PC.
- Staging funcionando en Hostinger, con el tick corriendo cada minuto **durante una noche completa** (verificado en el registro de latidos).
- Revisión tuya.

### Fase 1 — Base de datos y acceso a datos · M
**Entregables**
- `001_esquema_base.sql` (el original, intacto; la Fase 0 ya comprobó que aplica en MySQL 8.4 y MariaDB 11.4) y `002_ajustes.sql` (secciones D, G.4, G.5, G.6 y G.7, aprobadas).
- Semillas de catálogos y parámetros.
- Repositorios, `conTransaccion()` con reintento y fábricas de prueba.
- Verificador de invariantes y arnés de concurrencia.

**Pruebas:** MG-01, MG-04, AG-04 (sobre el repositorio) y el verificador de invariantes.

**Salida:** la doble reserva es **imposible** incluso con SQL directo.

### Fase 2 — Autenticación, usuarios, consentimiento y página pública mínima · L
**Entregables**
- Registro de paciente con consentimiento previo (texto en borrador hasta que la jurídica de la IPS entregue el definitivo).
- Ingreso en dos puertas: pacientes y personal.
- **Pacientes (Q28):** tipo y número de documento + fecha de nacimiento (tres campos), sin contraseña. "¿No puede ingresar?" con instrucciones y corrección asistida por el administrativo. "Último ingreso" visible. Aviso al número anterior al cambiar el celular: se encola en el outbox y se envía desde la Fase 7.
- **Personal:** contraseña (argon2id) con cambio obligatorio en el primer ingreso, restablecimiento por un administrador y TOTP (obligatorio para administrador y administrativo).
- Roles, incluido `administrativo` (Q23). Sesiones en MySQL, CSRF, límites de intentos, RBAC con negación por defecto.
- Página pública mínima: aviso 123, accesos y registro.

**Pruebas:** AU-01 a AU-10, SE-02 a SE-04, axe en las pantallas nuevas.

**Salida:** la matriz de roles cubre el 100 % de las rutas.

### Fase 3 — Captura del caso por la web · M
**Entregables**
- Cuestionario de un paso por pantalla, con borrador guardado: síntomas, **tiempo de evolución**, urgencia percibida obligatoria, foto opcional segura, **sede preferida** y si acepta otra sede.
- Administración de sedes.
- Bandera roja con aviso 123 y prioridad máxima. Idempotencia.
- Horarios configurables (captura, triage, citas y festivos) con pantalla de administración, y comportamiento fuera del horario de triage (F-01).
- Consentimiento vigente asociado al caso (F-02). El paciente puede retirar su caso (Q19).

**Pruebas:** TR-01, TR-02, TR-03, TR-10, HO-01, HO-03, HO-05, AR-01 a AR-05, E2E "reportar con bandera roja" en celular emulado.

**Salida:** cada bandera roja del catálogo aprobado dispara el aviso (TR-01 generada).

### Fase 4 — Módulo de enfermería · M
**Entregables**
- Bandeja de triage priorizada con actualización cada 15 s y alerta sonora para prioridad máxima.
- Toma de casos con expiración.
- Detalle del caso, con las **inasistencias previas** del paciente.
- Clasificación oficial, derivación (obligatoria para `niveles_solo_derivacion`) y descarte.
- Registro en `log_eventos`.

**Pruebas:** TR-04 a TR-09.

**Salida:** dos enfermeras nunca trabajan el mismo caso.

### Fase 5 — Agendamiento, *check-in* e inasistencias · L
**Entregables**
- Franjas por sede, divididas en cupos de 20 min y sin solapes, aunque el médico trabaje en varias sedes. Cada cupo lleva su origen: `planta` (los crea el administrativo de cada sede) o `bolsa` (los publican los médicos de la bolsa).
- Selección de cupo en el motor: regla de sede ([01 G.6](01-diagnostico.md#g6-sedes--aprobadas-q27)) y, dentro de cada grupo de sedes, planta primero con la bolsa como respaldo ([01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29), Q29).
- Motor de agendamiento y agendamiento manual, incluida la **cita prioritaria con cupos liberables** ([06 §7](06-bot-whatsapp.md#7-citas-y-check-in-q5-q20)).
- Espera priorizada, regla de 3 días configurable y "No podré asistir" (Q5). Vencimiento de cupos.
- *Check-in* virtual en la web y *check-in* presencial registrado por el administrativo.
- "Mi agenda" del médico, con **marcar atendida / no asistió** y la **concordancia del triage** (Q25).
- Citas presenciales con instrucciones de llegada (sede según Q26).

**Pruebas:** AG-01 a AG-14, CI-01 a CI-04, CI-06, CI-08, CI-09, CK-01 a CK-06, SD-01 a SD-06, HO-02, HO-04, IN-01, IN-07, PF-07 en local.

**Salida:** la propiedad AG-11 pasa con 10.000 secuencias aleatorias; mutación del dominio ≥ 80 %.

### Fase 6 — Bolsa, reasignación y medidas por inasistencia · M
**Entregables**
- Inscripción de médicos con carga de documentos y verificación por documento, con observaciones.
- Ausencia del médico marcada por el administrativo y reasignación por cancelación, ausencia o hueco.
- Cancelación administrativa con motivo obligatorio.
- Medida pedagógica por inasistencia: **video educativo + cuestionario**, configurable y **desactivada por defecto** (G.2). Se levanta sola al aprobar el cuestionario.

**Pruebas:** CI-05, CI-07, CI-10, AG-07, AG-15, IN-02 a IN-05, AR-04 sobre los documentos del médico, E2E "verificar médico → publica → recibe cita".

**Salida:** toda reasignación es trazable de punta a punta, y la prueba de no-barrera (IN-03) pasa.

### Fase 7 — Notificaciones WhatsApp y escalamiento · L
**Requisito:** se construye y se prueba contra el simulador de Meta. Los envíos reales exigen haber ejecutado antes los trámites de Meta y tener las plantillas de [09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp) aprobadas.

**Entregables**
- Cliente de WhatsApp Cloud API y despachador del outbox con reintentos y prioridad. Las plantillas se eligen por nombre desde el catálogo de [09](09-catalogo-mensajes.md).
- Webhook firmado e idempotente, con conciliación de estados de entrega.
- Escalamiento parametrizable y recordatorios de *check-in*.
- Alerta a enfermería por WhatsApp para prioridad máxima, sin datos clínicos.

**Pruebas:** WA-01 a WA-05, ES-01 a ES-04, TK-05, RS-03.

**Salida:** con Meta caído, no se pierde ninguna notificación.

### Fase 8 — Bot de WhatsApp y triage remoto · L
**Requisito:** se construye y se prueba contra el simulador de Meta (mensajes, Flow y webhook). La prueba en un teléfono real exige el Flow publicado y las plantillas aprobadas ([08-tramites](08-tramites.md)).

**Entregables** ([06-bot-whatsapp](06-bot-whatsapp.md), textos en [09](09-catalogo-mensajes.md))
- Máquina de estados de la conversación, persistida.
- Identificación por número registrado o por documento + fecha de nacimiento (Q9, Q28).
- Consentimiento por WhatsApp.
- Flow de triage (síntomas de selección múltiple, tiempo de evolución, urgencia percibida y foto) con respaldo por listas.
- Bandera roja y aviso de fuera de horario.
- Mis citas: ver, *check-in*, "No podré asistir" y reagendar.
- Conversación enfermera ↔ paciente desde el caso, y botón "Empeoré".
- Capacitación por inasistencia (video + cuestionario) también por WhatsApp.
- Adaptador de IA con proveedor `ninguno` por defecto.
- **Controles de abuso** ([07 §4](07-seguridad.md#4-límites-configurables-valores-iniciales)): límites, silencios, bloqueo de números y, en el panel, interruptores para apagar la IA y pausar el bot.

**Pruebas:** BT-01 a BT-11, SB-01 a SB-16, IA-01 a IA-05, IN-06, E2E "reporte por WhatsApp → enfermera clasifica → cita → *check-in*" con un simulador de Meta.

**Salida:**
- Todos los recorridos del bot pasan con la IA apagada.
- La suite de seguridad SB pasa completa.
- Prueba en un teléfono real con el número de staging, cuando autorices los trámites de Meta.
- **Semana de "equipo rojo"** en staging: cada hallazgo se convierte en prueba antes de cerrar la fase.

### Fase 9 — Panel de KPIs · L
**Entregables**
- Los indicadores de [05-indicadores](05-indicadores.md), calculados en `kpi_diario` por un trabajo en segundo plano.
- Mapas de calor por jornada (I-11, I-12) y paneles por rol (05 §5).
- Panel técnico: colas, latidos, outbox y bot.

**Pruebas:** KP-01 a KP-03, sobre todo el catálogo de [05-indicadores](05-indicadores.md).

**Salida:** el panel no hace consultas pesadas en cada visita.

### Fase 10 — Página pública completa y accesibilidad · M
**Entregables**
- Información, FAQ, identificación de la IPS y botón al WhatsApp del bot.
- Tema oscuro por defecto con interruptor claro/oscuro visible que se recuerda (P-17).
- Revisión de lenguaje claro, en la web y en los textos del bot.

**Pruebas:** axe en todo el sitio, teclado, texto al 200 %, lectores de pantalla y **sesiones con 5 adultos mayores, en la web y en WhatsApp**.

**Salida:** metas de usabilidad cumplidas ([03 §8](03-estrategia-pruebas.md#8-accesibilidad-y-usabilidad)).

### Fase 11 — Endurecimiento y salida del prototipo · L
**Entregables**
- App "prototipo" en Hostinger (rama `prototipo`), con su BD, cron y monitor.
- Respaldos propios automáticos, con copia semanal fuera de Hostinger.
- Retención de fotos y archivo de `log_eventos` (P-28).
- Alertas.
- *Runbooks*: cron detenido, BD caída, Meta caído, disco lleno, restauración, rotación de secretos e incidente de datos personales.
- Guía de migración a VPS, lista para usar si se cumplen los criterios de [02 §11](02-arquitectura.md#11-ruta-de-crecimiento).

**Pruebas:** PF-01 a PF-08, RS-01 a RS-07, ZAP + `sqlmap` contra staging, **prueba de penetración externa (recomendada)**, simulacro de restauración, prueba de aceptación con enfermeras, médicos y administrativos usando el guion clínico.

**Salida:**
- Lista de verificación de salida a producción firmada.
- **Piloto controlado** con un grupo reducido de pacientes durante 2 semanas, revisando a diario las invariantes y la concordancia del triage remoto (T-14).
- Después, apertura general.

## Flujo de trabajo en git

- Repositorio: `github.com/williamrubio1/agenda` (carpeta `agenda/`, con su propio `.git`, independiente del repo de `C:\Users\anapa`).
- `main` protegida. Una rama por fase (`fase-0-andamiaje`, …) con commits pequeños y descriptivos en español.
- PR con la lista de verificación de la fase. Tú validas, se hace merge y se etiqueta `v0.N.0`.
- Despliegue: Hostinger publica **staging desde `main`** y el **prototipo desde la rama `prototipo`**, que solo avanza cuando validas una versión.
- Ningún commit ni push se hace sin tu instrucción explícita.
