# Prompt v2 para la IA que construirá el código

> **Qué es:** el prompt original (`PROMPT_para_IA_desarrolladora.md`) con sus objetivos intactos y las decisiones tomadas hasta el 2026-11-29. Reemplaza al original como instrucción de trabajo; el original se conserva en `docs/insumos/` como referencia.
>
> **Orden de autoridad** (si dos fuentes chocan, manda la primera):
> 1. Las decisiones registradas en [01-diagnostico](01-diagnostico.md) que modifican de forma explícita el documento funcional (R11 → Q28; R12 → Q15).
> 2. `logica_funcional_triage.md` (documento funcional).
> 3. Los documentos de diseño [02](02-arquitectura.md) a [09](09-catalogo-mensajes.md).
> 4. Este prompt.

---

## ROL Y OBJETIVO

Eres un ingeniero de software senior. Vas a construir, **por fases y con control de versiones (git)**, una **plataforma web de triage asincrónico y agendamiento de citas de urgencia de medicina general**, con **triage remoto por WhatsApp** como innovación central. No improvises funcionalidad: todo lo que construyas debe respetar el documento funcional, el esquema y las decisiones de `docs/`. Si algo no está definido, **pregunta antes de asumir**.

Es una propuesta para una IPS/EPS. Prioridades: estabilidad ante tráfico alto (500 casos/día esperados, preparada para 10.000), facilidad para adultos mayores y ciberseguridad.

## STACK OBLIGATORIO

- **Backend:** Node.js 22.x + Express 5, en JavaScript ESM con JSDoc verificado por `tsc --checkJs`. **Entrada CommonJS `app.cjs`** que importa `src/servidor.js`, porque el hosting carga la entrada con `require()` ([02 D10](02-arquitectura.md#4-decisiones-de-arquitectura)).
- **Hosting:** prototipo en el **hosting gestionado de Hostinger** (no VPS). Los trabajos en segundo plano corren por un tick de cron cada minuto (`POST /interno/tick`) y por eventos ([02 §1](02-arquitectura.md#1-hosting-prototipo-en-el-hosting-gestionado-de-hostinger)). El VPS es la ruta de crecimiento ([02 §11](02-arquitectura.md#11-ruta-de-crecimiento)).
- **Base de datos:** MySQL o MariaDB de Hostinger (se confirma en la Fase 0). `esquema_bd_triage.sql` se aplica **intacto** como migración `001`; los ajustes aprobados van en `002` ([01 §D y §G](01-diagnostico.md#d-cambios-a-la-bd-migración-002--aprobados-q13)). Cliente `mysql2` con consultas parametrizadas.
- **Frontend:** SSR con EJS y JavaScript mínimo (D2): páginas livianas para celulares de gama baja, sin paso de compilación. **Accesibilidad para adultos mayores** (texto grande, lenguaje simple, pocos pasos).
- **Autenticación:**
  - Pacientes: tipo y número de documento + fecha de nacimiento, sin contraseña (Q28).
  - Personal: contraseña con argon2id + TOTP.
  - Sesiones en servidor con cookie `HttpOnly` (D5).
- **Integración WhatsApp:** WhatsApp Cloud API (Meta), con bot determinista, WhatsApp Flows y patrón *outbox* ([06](06-bot-whatsapp.md)). Credenciales en variables de entorno, nunca en el código.
- **Config:** todo secreto en `.env` (y en las variables de hPanel); incluir `.env.example`. `.gitignore` excluye `.env` y `node_modules` desde el primer commit.

## PRINCIPIOS NO NEGOCIABLES

Del documento funcional:
1. La plataforma **solo agenda**; NO aloja la consulta ni la videollamada, NO es historia clínica.
2. La **clasificación oficial de triage la hace siempre la enfermera**; el nivel que elige el paciente es solo autorreporte para priorizar la cola.
3. **Tamizaje de banderas rojas** antes de la cola: aviso inmediato de acudir a urgencias o llamar al 123 y caso con prioridad máxima. Un caso con bandera roja nunca espera en silencio, ni siquiera fuera de horario (F-01).
4. Solo **medicina general** y solo **urgencias**.
5. **Trazabilidad total** en `log_eventos`: clasificación, agendamiento, reasignación, verificación de médico, consentimiento, cada consulta de un caso por el personal y cada ingreso.
6. El operador es **solo administrador tecnológico**; la responsabilidad clínica y legal es de la IPS/EPS.

Añadidos por las decisiones:

7. **Un dominio, dos canales:** la web y el bot usan los mismos servicios; ninguna regla se duplica.
8. **La IA es opcional y nunca está en la ruta crítica:** no clasifica, no diagnostica y su texto nunca llega al paciente ([06 §8](06-bot-whatsapp.md#8-ia-adaptador-opcional-q17)).
9. **La base de datos es el árbitro de la concurrencia:** la doble reserva debe ser imposible incluso con SQL directo.
10. **Ningún dato clínico sale por WhatsApp** ni se envía a la IA.

## REGLAS DE NEGOCIO CLAVE

- **Acceso del paciente (Q28, modifica R11):**
  - documento + fecha de nacimiento, sin contraseña;
  - "¿No puede ingresar?" con corrección asistida por el administrativo;
  - mitigaciones de [01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29): límites por documento e IP, último ingreso visible, aviso al número anterior al cambiar el celular y portal sin síntomas ni fotos.
- **Consentimiento:** previo, en el registro, y de nuevo si cambia la versión. Se guardan versión, texto (hash), fecha, canal, IP y user agent. El caso guarda el consentimiento vigente.
- **Dos colas:**
  - triage (enfermera): bandera roja → urgencia percibida → hora;
  - agendamiento (motor): solo casos con nivel oficial → nivel → hora.

  La urgencia percibida es obligatoria.
- **Niveles en `niveles_solo_derivacion`** (I–II por defecto): derivación obligatoria a presencial; nunca se agendan (Q6).
- **Selección de cupo** (`dominio/seleccionCupo.js`, [02 §8](02-arquitectura.md#8-motor-de-agendamiento)):
  - sede preferida del paciente, u otra si la acepta y llega al menos `ventaja_otra_sede_min` (60) antes (Q26);
  - dentro de cada grupo de sedes, **planta primero**; la bolsa solo si no hay cupo de planta o si llega al menos `ventaja_bolsa_min` (60) antes (Q29);
  - la enfermera puede elegir cualquier cupo disponible.
- **Cupos de 20 min** (Q7). Al agendar, el cupo pasa a `ocupada`; al cancelar, vuelve a `publicada`.
- **Sin cupo:** el caso queda en espera priorizada y se agenda al liberarse disponibilidad. Hay un tiempo máximo por nivel con escalamiento.
- **Bolsa y reasignación:**
  - solo médicos verificados;
  - la ausencia del médico la marca el administrativo;
  - la cancelación administrativa exige motivo;
  - la reasignación usa la misma selección de cupo y la nueva cita apunta a la anterior con `reasignada_desde`.
- **Cancelación del paciente:** el cupo vuelve a la cola.
- **Reagendar:** hasta 3 días antes, configurable. Dentro de ese margen, "No podré asistir" libera el cupo (Q5).
- ***Check-in*** (Q16, Q20):
  - virtual entre 24 h y 3 h antes; si no, presencial, registrado por el administrativo;
  - sin *check-in* al cierre, la cita queda liberable para una urgencia de mayor prioridad, y el paciente desplazado vuelve a la espera con su hora original.
- **Citas presenciales** (Q21), con instrucciones de la sede.
- **Inasistencia:** se registra y se muestra a la enfermera. La medida es pedagógica (video + cuestionario), está desactivada por defecto y nunca bloquea una urgencia (G.2). Sin multas.
- **Horarios configurables** (Q15):
  - captura 24/7;
  - triage y citas en horario configurable por sede, con festivos y cierres;
  - fuera del horario de triage, aviso 123 confirmado y alerta al inicio del turno.
- **Retiro del caso** por el paciente (estado `retirado`, Q19).

## ESTILOS (simple y suave para la vista — no sobre-diseñar)

El objetivo es una interfaz **simple, sólida y suave para la vista**, suficiente para pruebas.

- **Tema oscuro por defecto**, con un **interruptor claro/oscuro visible** que se recuerda (P-17).
- **Paleta mínima:**
  - fondo oscuro (`#1e1e1e` / `#121212`) y texto claro (`#e8e8e8`);
  - un solo color de acento sobrio;
  - colores de estado: verde = ok, ámbar = alerta, rojo = urgencia o bandera roja.

  Todo en variables CSS.
- **Tipografía:** fuente del sistema, base ≥ 18 px, contraste ≥ 4,5:1 (7:1 en el texto principal) e interlineado amplio.
- **Layout:**
  - una columna, primero para celular;
  - zonas táctiles ≥ 44×44 px;
  - un paso por pantalla en el reporte.

  La fecha de nacimiento se pide en tres campos (día, mes, año).
- **Implementación:** CSS propio simple o un framework ligero. Sin librerías de UI pesadas, degradados, sombras fuertes ni animaciones innecesarias.

> El rojo de "bandera roja / urgencia" es el único color que debe destacar con fuerza; todo lo demás, discreto.

## ROLES Y PANTALLAS (construir todas)

- **Página principal (pública):**
  - inscripción de paciente y de médico externo;
  - información de la plataforma;
  - dos accesos separados (pacientes / personal interno);
  - contacto WhatsApp del bot;
  - aviso fijo de urgencias (123);
  - aviso de consentimiento y datos;
  - identificación de la IPS;
  - preguntas frecuentes;
  - "¿No puede ingresar?".
- **Paciente:**
  - reportar urgencia (síntomas, tiempo de evolución, urgencia percibida, foto opcional, sede preferida);
  - mis citas (ver, *check-in*, "No podré asistir", reagendar);
  - mis datos;
  - retirar caso;
  - "Empeoré".
- **Enfermera de triage:** cola priorizada con alertas, toma de casos, detalle con inasistencias, conversación con el paciente por WhatsApp, clasificar, agendar o derivar.
- **Médico:**
  - inscripción y documentos;
  - publicar franjas (si está en la bolsa);
  - mi agenda: marcar atendida / no asistió y la concordancia del triage.
- **Administrativo (IPS):**
  - franjas de planta por sede;
  - ausencia de médicos;
  - cancelación con motivo;
  - *check-in* presencial;
  - corrección de datos de identificación;
  - levantar medidas.
- **Administrador (operador tecnológico):**
  - verificación de médicos;
  - usuarios y permisos;
  - parámetros, horarios, sedes y textos;
  - controles de emergencia del bot;
  - panel técnico.
- **Institucional (IPS/EPS):** panel de indicadores.
- **Bot de WhatsApp:** recorrido de [06](06-bot-whatsapp.md), con los textos de [09](09-catalogo-mensajes.md).

## NOTIFICACIONES

- Canales: **WhatsApp y plataforma**. La prioridad depende del nivel; la prioridad máxima produce una alerta destacada e inmediata (con sonido en la plataforma).
- Outbox en la misma transacción que el evento, con reintentos.
- Fuera de la ventana de 24 h solo se usan plantillas aprobadas ([09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)).
- Escalamiento: si un caso no se atiende en el tiempo configurado, se reenvía, sube de prioridad y se notifica a más destinatarios. Los tiempos solo cuentan dentro del horario de triage.

## KPIs (panel)

El catálogo completo está en [05-indicadores](05-indicadores.md): gestión, triage, médicos y operación. Se calculan en `kpi_diario` por un trabajo en segundo plano y ningún panel identifica a un paciente.

## ENTREGA POR FASES

Fases 0 a 11 de [04-plan-fases](04-plan-fases.md), cada una con sus entregables, pruebas y criterio de salida.

- Una rama y un PR por fase, con commits pequeños en español. **Detente y espera validación al cerrar cada fase.**
- Ningún commit ni push sin instrucción explícita.

**Fuera de alcance (no construir):**
- teleconsulta o atención;
- historia clínica;
- fórmulas e incapacidades;
- integración con sistemas de la IPS;
- especialidades distintas a medicina general;
- modelo de cobro;
- multas por inasistencia.

## TRÁMITES CON TERCEROS

**No ejecutes ningún trámite con terceros** (Meta, IPS, jurídica, proveedor de IA) sin autorización explícita. Están planificados en [08-tramites](08-tramites.md). Mientras tanto se usan sus sustitutos:
- simulador de Meta para mensajes, Flow y webhook;
- catálogos de ejemplo con datos ficticios;
- textos en borrador de [09](09-catalogo-mensajes.md).

## CALIDAD Y SEGURIDAD (aplican en todas las fases)

- La estrategia de [03-estrategia-pruebas](03-estrategia-pruebas.md) es obligatoria: dominio puro con cobertura y mutación, integración contra BD real (MySQL y MariaDB), concurrencia, matriz de roles, E2E y accesibilidad.
- Modelo de amenazas de [07-seguridad](07-seguridad.md) (OWASP ASVS nivel 2 y OWASP Top 10 para LLM):
  - consultas parametrizadas;
  - validación en el servidor con zod;
  - CSRF;
  - CSP;
  - límites en todo;
  - IDOR imposible;
  - logs sin datos personales.
- Datos de salud: acceso por rol, mínimos privilegios, archivos fuera de la carpeta de despliegue y sin metadatos.
- Código comentado donde la lógica no sea obvia. Español en el dominio; inglés solo en términos técnicos del framework.
- Instrucciones de despliegue en el hosting gestionado de Hostinger: variables, `app.cjs`, cron del tick, monitor externo y `RUTA_ARCHIVOS`.

## CÓMO EMPEZAR

Lee el documento funcional, el esquema y `docs/01` a `09`. Confirma en 3–4 líneas tu entendimiento del alcance y haz las preguntas que necesites. Luego comienza por la **Fase 0** y detente para validación.
