# 01 · Diagnóstico del prompt y del esquema de BD

> Insumos revisados: `PROMPT_para_IA_desarrolladora.md`, `esquema_bd_triage.sql` y `logica_funcional_triage.md` (carpeta `AIenda/`; pasan a `docs/insumos/` en la Fase 0).
> Primera versión: 2026-10-20. Revisión de coherencia: 2026-11-29 ([G.7](#g7-ronda-5-2026-11-29)).
> Severidad: **Crítica** (riesgo clínico, legal o de seguridad), **Alta** (falla funcional o de estabilidad probable), **Media**, **Baja**.
> Este documento es el registro de hallazgos y decisiones. Las decisiones modifican el documento funcional solo donde se indica de forma explícita (R11 → Q28; R12 → Q15).

## Resumen ejecutivo

1. **Fuente de verdad.** `logica_funcional_triage.md` manda sobre el prompt. Se revisó en la [sección F](#f-revisión-del-documento-funcional). El prompt vigente es [00-prompt-v2](00-prompt-v2.md), que conserva los objetivos del original y les suma estas decisiones.
2. **Apagado del hosting gestionado.** Resuelto con un tick por cron cada minuto ([02 §1](02-arquitectura.md#1-hosting-prototipo-en-el-hosting-gestionado-de-hostinger)). La app arranca desde una entrada CommonJS (`app.cjs`), porque LiteSpeed la carga con `require()` (D10).
3. **Acceso del paciente.** La contraseña inicial igual al documento se reemplazó por **documento + fecha de nacimiento**, sin contraseña ni códigos (Q28). No hay nada que olvidar. El riesgo de suplantación se acepta y se mitiga ([G.7](#g7-ronda-5-2026-11-29), [07 A-10](07-seguridad.md#2-modelo-de-amenazas)).
4. **Regla de 3 días.** Se mantiene para reagendar, configurable. Dentro de ese margen, el botón "No podré asistir" libera el cupo (Q5).
5. **Niveles I–II.** Se derivan a presencial y nunca se agendan (`niveles_solo_derivacion`, Q6).
6. **Orden de la cola.** Hay dos colas: la de triage (bandera roja → urgencia percibida → hora) y la de agendamiento (solo casos con nivel oficial → nivel → hora). El motor elige el cupo con la regla de sedes (Q26) y la de planta y bolsa (Q29).
7. **Doble reserva.** Imposible por diseño: `UNIQUE` sobre cupo y caso activos, actualizaciones condicionales y un solo ejecutor de trabajos (sección D, [02 §6](02-arquitectura.md#6-patrones-de-confiabilidad)).
8. **Pruebas, CI, monitoreo y respaldos.** Obligatorios en cada fase ([03](03-estrategia-pruebas.md), [02 §10](02-arquitectura.md#10-entornos-despliegue-respaldos-y-observabilidad)).

---

## A. Hallazgos en el prompt

| # | Sev. | Hallazgo | Impacto | Resolución |
|---|---|---|---|---|
| P-01 | Resuelto | No existía `logica_funcional_triage.md` | Reglas incompletas | Recibido el 2026-10-20 (sección F). Pasa a `docs/insumos/` en la Fase 0 |
| P-02 | **Crítica** | Primera contraseña = documento | Toma de cuentas con un dato semipúblico; exposición de datos de salud | **Q28:** el paciente ingresa con tipo y número de documento + fecha de nacimiento, sin contraseña. Riesgo aceptado y mitigado ([G.7](#g7-ronda-5-2026-11-29)) |
| P-03 | **Crítica** | `ORDER BY COALESCE(nivel_oficial, urgencia_percibida), solicitado_en` | (a) `NULL` ordena **primero** en MySQL ASC: un caso sin nivel salta al tope. (b) La bandera roja no influye. (c) Si todos marcan "nivel I", el autorreporte deja de servir. (d) Mezcla dos colas distintas | Dos colas: **triage** (bandera roja → urgencia percibida → hora) y **agendamiento** (solo casos con nivel oficial → nivel → hora). Urgencia percibida obligatoria (B-10). Confirmado por R2 y R8 |
| P-04 | **Crítica** (clínica) | Cualquier nivel puede terminar en cita | Un paciente nivel I–II recibiría una cita futura en lugar de atención inmediata | **Q6:** parámetro `niveles_solo_derivacion` (I y II por defecto): derivación obligatoria con aviso 123. El motor solo agenda los demás niveles |
| P-05 | Alta | Reagendar/cancelar solo hasta 3 días antes | Las citas de urgencia son de horas o días: nacen bloqueadas. Impedir cancelar **aumenta** el ausentismo y desperdicia cupos | **Q5:** reagendar hasta 3 días antes, configurable. Dentro de ese margen, botón **"No podré asistir"**, que libera el cupo para la cola |
| P-06 | Alta | Hosting: el prompt dice "VPS"; el plan actual es hosting gestionado | La arquitectura cambia (procesos en segundo plano, proxy, BD) | **Q2:** prototipo en el hosting gestionado con tick por cron; VPS solo si se cumplen los criterios de [02 §11](02-arquitectura.md#11-ruta-de-crecimiento) |
| P-07 | Alta | "MySQL 8, úsalo tal cual, no lo rediseñes" | Hostinger no documenta si su BD es MySQL o MariaDB, ni la versión. El esquema además necesita ajustes (sección B) | El esquema original se aplica intacto como `001`; los ajustes van en `002` (secciones D y G). Motor y versión con `npm run diagnostico-entorno` en la Fase 0 |
| P-08 | Alta | Node.js "LTS" sin versión | Node 22 deja de recibir parches de seguridad el **30-abr-2027** | **Q12:** Node 22.x, CI también con Node 24 y cambio a 24 antes de abril de 2027 |
| P-09 | Alta | Franja horaria sin duración de cita | No se sabe si "7:00–12:00" es una cita o 15 cupos | **Q7:** `duracion_cupo_min` = 20, configurable. Al publicar una franja, el sistema la divide en cupos (una fila de `disponibilidad` por cupo) |
| P-10 | Alta | "Nunca se descarta por falta de cupo" sin tiempo máximo | Un caso nivel III puede esperar días sin que nadie lo note | Tiempo máximo de espera por nivel (lo fija el líder médico); al vencer, se escala a enfermería para derivar a presencial |
| P-11 | Alta | Recuperación de contraseña sin canal ni tabla | No implementable de forma segura | Pacientes: no tienen contraseña (Q28). Si no pueden ingresar, un administrativo verifica la identidad y corrige el dato. Personal: lo restablece un administrador (contraseña temporal + cambio obligatorio) |
| P-12 | Alta | No exige pruebas, CI, ambientes, monitoreo, respaldos ni carga | Sin evidencia de estabilidad | [03-estrategia-pruebas](03-estrategia-pruebas.md) es obligatoria en cada fase |
| P-13 | Media | Bolsa de respaldo: no se define si participa en la asignación inicial ni quién detecta una "ausencia" o un "hueco" | Reglas ambiguas en el motor | **Q29:** planta primero; la bolsa entra si no hay cupo de planta o si llega al menos `ventaja_bolsa_min` antes. **Q11:** la ausencia la marca el administrativo |
| P-14 | Media | WhatsApp para "captura" figura en el stack, pero ninguna fase la construye | Alcance ambiguo | **Q17:** el bot de triage entra al MVP como Fase 8 ([06](06-bot-whatsapp.md)) |
| P-15 | Media | WhatsApp sin plantillas ni límites | Fuera de la ventana de 24 h Meta solo permite **plantillas aprobadas**; cada mensaje tiene costo; la calidad del número puede bajar (pasó en el proyecto LegalMédica) | Plantillas, conversaciones y respuestas en [09-catalogo-mensajes](09-catalogo-mensajes.md); trámites en [08-tramites](08-tramites.md), sin ejecutar hasta tu autorización. Ningún dato clínico por WhatsApp |
| P-16 | Media | "Notificaciones" para enfermería sin mecanismo | La IA elegirá algo frágil | Consulta periódica cada 15 s + notificación del navegador con sonido para prioridad máxima (D9) |
| P-17 | Media | Tema oscuro obligatorio por defecto | El texto claro sobre fondo oscuro es **menos** legible para muchos adultos mayores (efecto halo con astigmatismo) | Oscuro por defecto, como pide el prompt, con un interruptor claro/oscuro visible que se recuerda. Los colores viven en variables CSS |
| P-18 | Media | Cuidador o acudiente no contemplado | Muchos adultos mayores reportan a través de un familiar; los menores siempre | **Q9:** reporta quien conozca los datos de identificación del paciente; queda en `reportado_por` y `acudiente_nombre` (G.4) |
| P-19 | Media | Consentimiento solo "al iniciar sesión" | La Ley 1581/2012 exige autorización **previa** para datos sensibles (salud) | Consentimiento en el registro y de nuevo si cambia la versión; se guarda el texto exacto aceptado (`textos_consentimiento`) |
| P-20 | Media | "Gestión de usuarios y permisos" con un solo `rol` ENUM | No hay permisos granulares | Roles fijos con políticas en código, más el rol `administrativo` (Q23). Nadie necesita dos roles |
| P-21 | Media | Fotos y documentos sin reglas | Fotos con GPS en EXIF, archivos públicos, malware | Almacenamiento privado, 5 MB como máximo, validación por contenido, imagen reprocesada sin metadatos |
| P-22 | Media | KPIs calculados sobre la BD transaccional | Consultas pesadas compiten con el agendamiento en horas pico | Tabla `kpi_diario` calculada por un trabajo en segundo plano |
| P-23 | Media | Personal interno con la misma autenticación que pacientes | Una cuenta de administrador comprometida expone a todos los pacientes | Personal con contraseña (argon2id) + TOTP: obligatorio para administrador y administrativo, recomendado para enfermería y médicos |
| P-24 | Baja | "Un commit por fase" | Commits enormes, difíciles de revisar y revertir | Rama y PR por fase, commits pequeños, etiqueta `v0.N.0` al validar |
| P-25 | Baja | Página principal en la Fase 9, pero el registro (Fase 2) vive allí | Dependencia invertida | Página pública mínima en la Fase 2; la completa en la Fase 10 |
| P-26 | Baja | Idioma de identificadores "español o inglés" | Mezcla inevitable | Español en el dominio (igual que la BD); inglés solo en términos técnicos del framework |
| P-27 | **Crítica** | Hostinger sobrescribe la carpeta de la app (`hbuilds/`) en cada despliegue y borra los builds anteriores | Fotos de pacientes y documentos de médicos guardados ahí **se pierden en cada despliegue** | `RUTA_ARCHIVOS` fuera de la carpeta de despliegue, verificada al arrancar y en `/salud/lista` |
| P-28 | Media | Sin política de retención de datos | A 10.000 casos/día las fotos suman ~300 MB/día; la Ley 1581 exige conservar datos solo mientras se necesiten | Fotos: 90 días después del cierre del caso (parametrizable, validar con jurídica). `log_eventos`: archivo anual |
| P-29 | Alta | En el hosting de Hostinger, LiteSpeed carga el archivo de entrada con `require()` | Una entrada ESM no arranca y el sitio responde 503 desde el primer despliegue | Entrada CommonJS `app.cjs` que importa el código ESM (D10). Patrón ya verificado en el mismo hosting (2026-11-28) |

## B. Hallazgos en el esquema (`esquema_bd_triage.sql`)

| # | Sev. | Hallazgo | Resolución |
|---|---|---|---|
| B-01 | **Crítica** | Nada impide dos citas activas en el mismo cupo, ni dos citas activas para el mismo caso | Columnas generadas `cupo_activo` y `caso_activo` con índice `UNIQUE` (sección D). La BD es el árbitro final ante carreras |
| B-02 | Alta | `idx_casos_cola` no sirve para `ORDER BY COALESCE(...)` (es una expresión) | Columna generada `prioridad_cola` + índice `(estado, prioridad_cola, solicitado_en)` |
| B-03 | Alta | "Más temprano" con `fecha` y `hora_inicio` separadas no filtra bien cupos pasados | Columna generada `inicio DATETIME` + índice |
| B-04 | Alta | `documento` único sin tipo de documento (CC, TI, CE, PA, PPT…) | Agregar `tipo_documento`; unicidad sobre `(tipo_documento, documento)`. Es parte de la credencial del paciente (Q28) |
| B-05 | Alta | No hay dónde guardar parámetros (horarios, tiempos de escalamiento, duración de cupo, ventana de cancelación, versión de consentimiento) | Tabla `parametros (clave, valor JSON, actualizado_por, actualizado_en)` |
| B-06 | Alta | No hay tabla de sesiones | Tabla `sesiones`. No hay códigos de acceso: el paciente ingresa con documento + fecha (Q28) y el personal usa TOTP |
| B-07 | Alta | `notificaciones` sin intentos, próximo reintento, error ni ID del mensaje en Meta | Sin eso no hay reintentos ni conciliación de estados de entrega. Agregar columnas e índice `(estado, proximo_intento_en)` |
| B-08 | Media | `casos_urgencia` sin "tomado por / tomado en" | Dos enfermeras abren el mismo caso. Agregar toma con expiración |
| B-09 | Media | `casos_urgencia` sin nivel de escalamiento, motivo de derivación ni llave de idempotencia | Doble clic crea casos duplicados; escalamiento sin registro |
| B-10 | Media | `urgencia_percibida` admite `NULL` | Obligatoria desde que el caso entra a la cola: validación del dominio + `CHECK` en `002` (G.7) |
| B-11 | Media | `citas` sin quién, cuándo y por qué se canceló, ni indicaciones para el paciente | `cancelada_por`, `cancelada_en`, `motivo_cancelacion`, `cancelacion_origen` e `instrucciones_cita` (sede, dirección, qué llevar) |
| B-12 | Media | `consentimientos` guarda la versión pero no el texto | Tabla `textos_consentimiento (version, texto, hash, vigente_desde)`, más `user_agent` y `texto_hash` en cada aceptación |
| B-13 | Media | `documentos_medico` sin estado por documento, revisor ni tipo/tamaño | Estado, observación, revisor, fecha, `mime` y tamaño por documento |
| B-14 | Media | `log_eventos` sin IP ni user agent; nada impide editarlo o borrarlo | Agregar columnas. Ningún repositorio tiene `UPDATE` ni `DELETE` sobre esa tabla (una prueba lo verifica); en VPS, además, un usuario de BD sin esos permisos. Archivo anual |
| B-15 | Media | `DATETIME` y `CURRENT_TIMESTAMP` dependen de la zona horaria de la sesión | Fijar `-05:00` en cada conexión (Colombia no cambia de horario) y probarlo |
| B-16 | Media | Estados `recibido` y `en_cola` sin diferencia definida; falta el retiro por el paciente | `recibido` = caso guardado pero incompleto (por ejemplo, foto subiendo); `en_cola` = visible para enfermería. Estado `retirado` (Q19). Ver [02 §7](02-arquitectura.md#7-máquinas-de-estado) |
| B-17 | Media | Franjas del mismo médico pueden solaparse | MySQL no tiene restricciones de exclusión: validar en transacción bloqueando la fila del médico |
| B-18 | Baja | Faltan índices: `usuarios(celular)` (webhook entrante), `casos(paciente_id, estado)`, `notificaciones(estado, proximo_intento_en)` | Agregar en la migración 002 |
| B-19 | Baja | `medicos.tipo = 'disponibilidad'` y `en_bolsa` se solapan | **Resuelto por el documento (§3.4):** la bolsa es un *modo*, no un rol. `tipo` indica el vínculo (`general` = planta, `disponibilidad` = externo) y `en_bolsa`, si publica cupos de bolsa. El origen de cada cupo queda en `disponibilidad.origen` (Q29) |
| B-20 | Baja | Editar la descripción de un síntoma cambia el sentido de casos antiguos | Los síntomas no se editan: se desactivan y se crea uno nuevo. Agregar `orden` y `categoria` |
| B-21 | Baja | `citas.paciente_id` duplica `casos_urgencia.paciente_id` | Aceptable por rendimiento; la aplicación garantiza la coherencia y una prueba lo verifica |
| B-22 | Baja | El script no es re-ejecutable (`CREATE TABLE` sin `IF NOT EXISTS`, `FOREIGN_KEY_CHECKS=0`) | Usarlo intacto como migración `001`, bajo un migrador con tabla de versiones |

## C. Riesgos clínicos, legales y de experiencia de uso

**Clínicos**
- La plataforma debe decir en cada pantalla de reporte que **no es un servicio de emergencias** y mostrar el 123 de forma fija.
- El catálogo de síntomas y banderas rojas debe aprobarlo el líder médico de la IPS. Cada cambio queda registrado.
- Tiempos máximos por nivel (sin revisar, sin agendar) con escalamiento automático. Sin esto, un caso puede quedar olvidado.

**Legales (Colombia), a validar con el área jurídica de la IPS**
- Ley 1581/2012 y Decreto 1377/2013: datos de salud = datos sensibles. Autorización previa, expresa e informada; política de tratamiento publicada; derechos de consulta, corrección y supresión desde "Mis datos".
- Roles: la IPS/EPS es **responsable** del tratamiento y SOLUCTIA es **encargado**. Hace falta contrato de transmisión de datos.
- Ubicación del servidor: si queda fuera de Colombia, revisar las reglas de transferencia internacional.
- Res. 5596/2015 (triage): fija los tiempos de los niveles I y II.
- Res. 2654/2019 (telesalud): confirmar si el triage remoto por enfermería entra en su alcance.

**Experiencia de uso (adultos mayores)**
- Las contraseñas son la principal causa de abandono. Por eso el paciente ingresa con documento + fecha de nacimiento, sin nada que recordar (Q28). La fecha se pide en tres campos (día, mes, año), no con un calendario.
- Nada de CAPTCHA visual. Se protege con límites de intentos.
- Un paso por pantalla en el reporte, botones grandes y borrador guardado si se cierra la página.
- Aviso antes de que la sesión expire, sin perder lo escrito.
- Diseño primero para celular: la mayoría llegará desde un enlace de WhatsApp.

## D. Cambios a la BD (migración 002) — aprobados (Q13)

> No se modifica `esquema_bd_triage.sql`. Se aplica intacto como `001` y estos ajustes van en `002`. Antes va `000_infraestructura.sql` (Fase 0), con la tabla `trabajos_latido` que el tick necesita desde el primer día. Las rondas siguientes agregan [G.4](#g4-adiciones-a-la-bd-de-la-ronda-2--aprobadas-q24), [G.5](#g5-ajustes-a-la-bd-de-la-ronda-3--aprobados-q25), [G.6](#g6-sedes--aprobadas-q27) y [G.7](#g7-ronda-5-2026-11-29).

**Estabilidad y seguridad**

```sql
-- B-01: una sola cita activa por cupo y por caso (árbitro final ante carreras)
ALTER TABLE citas
  ADD COLUMN cupo_activo BIGINT UNSIGNED
    AS (CASE WHEN estado IN ('programada','confirmada') THEN disponibilidad_id END) STORED,
  ADD COLUMN caso_activo BIGINT UNSIGNED
    AS (CASE WHEN estado IN ('programada','confirmada') THEN caso_id END) STORED,
  ADD UNIQUE KEY uq_citas_cupo_activo (cupo_activo),
  ADD UNIQUE KEY uq_citas_caso_activo (caso_activo);

-- B-02: prioridad indexable (nivel oficial manda; si no hay, bandera roja primero)
ALTER TABLE casos_urgencia
  ADD COLUMN prioridad_cola TINYINT UNSIGNED AS (
    CASE WHEN nivel_triage_oficial IS NOT NULL THEN nivel_triage_oficial
         WHEN bandera_roja = 1 THEN 0
         ELSE COALESCE(urgencia_percibida, 5) END) STORED,
  ADD KEY idx_casos_prioridad (estado, prioridad_cola, solicitado_en);

-- B-03: búsqueda de cupo más temprano sin cupos pasados
ALTER TABLE disponibilidad
  ADD COLUMN inicio DATETIME AS (TIMESTAMP(fecha, hora_inicio)) STORED,
  ADD KEY idx_disp_inicio (estado, inicio);
```

- `casos_urgencia`: `tomado_por`, `tomado_en`, `escalamiento_nivel`, `ultimo_escalamiento_en`, `motivo_derivacion`, `llave_idempotencia` (UNIQUE), `consentimiento_id` (F-02), `fuera_horario` (F-01).
- `notificaciones`: `intentos`, `proximo_intento_en`, `ultimo_error`, `proveedor_msg_id` (UNIQUE), `plantilla` + índice `(estado, proximo_intento_en)`.
- `citas`: `cancelada_por`, `cancelada_en`, `motivo_cancelacion` (obligatorio si es administrativa), `cancelacion_origen` (`paciente`/`administrativa`/`medico`, F-03; `sistema` en G.4), `instrucciones_cita`, `origen_bolsa` (KPI, F-07), `checkin_en` (F-04).
- Tablas nuevas: `parametros`, `sesiones`, `webhook_eventos` (ID del proveedor UNIQUE, para no procesar dos veces), `calendario_excepciones` (festivos y cierres, F-01). Los horarios van en `parametros`, sin cambio de esquema.
- Infraestructura, fuera de `002`: `schema_migraciones` la crea el propio migrador y `trabajos_latido` (último ciclo de los trabajos) va en `000_infraestructura.sql` (Fase 0).
- `log_eventos.canal` (`plataforma`/`whatsapp`): indicador de canal (I-04).
- **No aditivo:** `usuarios.tipo_documento` y cambio de la unicidad de `documento` a `(tipo_documento, documento)`. Como la BD está vacía, el riesgo es nulo.

**Complementarios** (también aprobados)
- `textos_consentimiento` + `consentimientos.user_agent` y `texto_hash`.
- `documentos_medico`: `estado`, `observacion`, `revisado_por`, `revisado_en`, `mime`, `tamano_bytes`.
- `log_eventos`: `ip`, `user_agent`.
- `kpi_diario` (agregados).
- Índices de B-18.

## E. Decisiones

| # | Pregunta | Recomendación | Decisión |
|---|---|---|---|
| Q1 | ¿Dónde está `logica_funcional_triage.md`? | Subirlo a `docs/` | **Recibido** y revisado (2026-10-20, sección F) |
| Q2 | Hosting: ¿VPS o el plan gestionado actual? | VPS para producción | **Hosting gestionado** para un prototipo lo más cercano posible al producto final, resolviendo el apagado nocturno (2026-10-20) |
| Q3 | Volumen esperado | Necesario para fijar las metas de carga | **~500 personas/día; preparado para 10.000/día** (2026-10-20) |
| Q4 | ¿Se acepta el compromiso para R11 (contraseña = documento + código por WhatsApp en el primer ingreso)? | Sí | Reemplazada por **Q28** (2026-11-29) |
| Q5 | ¿Se acepta el compromiso para R10 (3 días para reagendar + botón "No podré asistir" que libera el cupo)? | Sí (F.2) | **Confirmado, configurable** (2026-10-20) |
| Q6 | ¿Niveles I–II siempre se derivan y nunca se agendan? | Sí (validar con el líder médico) | La respuesta amplió el alcance: **triage remoto por WhatsApp** ([06](06-bot-whatsapp.md)). La virtualidad es solo un canal y la enfermera decide; viabilidad y condiciones en [06 §11](06-bot-whatsapp.md#11-es-viable-el-triage-remoto-q6). Parámetro `niveles_solo_derivacion` (por defecto I y II), configurable por la IPS |
| Q7 | Duración de cada cupo | 20 min, parametrizable | **Confirmado: 20 min, configurable** (2026-10-20) |
| Q8 | ¿Una sola IPS o varias IPS/EPS? | Si serán varias, agregar `ips_id` desde ya | **Una sola IPS**; datos de la institución en `parametros`, sin `ips_id` (2026-10-20) |
| Q9 | ¿Puede un acudiente reportar por otra persona? | Sí, con relación registrada | **Solo si conoce los datos de identificación del paciente** (2026-10-20, [06 §3](06-bot-whatsapp.md#3-identificación-q9-q28)) |
| Q10 | ¿Cómo se realiza la consulta virtual? | Campo de instrucciones en la cita | La enfermera atiende el caso de forma remota desde la plataforma y, si lo considera, agenda una cita prioritaria ([06 §6](06-bot-whatsapp.md#6-la-enfermera-atiende-el-caso-q10)). Las citas con el médico son presenciales (Q21) |
| Q11 | ¿Planta primero y bolsa después en la asignación inicial? ¿Quién marca la ausencia del médico? | Planta primero; la enfermera marca la ausencia | Orden: **Q29**. La ausencia la marca **el usuario administrativo que crea la disponibilidad** (2026-10-20, G.3) |
| Q12 | ¿Node 22 o directamente Node 24? | 22 como pediste, con CI en 24 y cambio antes de abril 2027 | Node 22 (pedido inicial) |
| Q13 | ¿Aprobados los cambios de BD de la sección D? | — | **Aprobado** (2026-10-20). Las rondas siguientes: G.4 (Q24), G.5 (Q25), G.6 (Q27) y G.7 (Q28, Q29) |
| Q14 | Plan de Hostinger y si admite dos apps Node (staging + prototipo) | — | **2 CPU, 3 GB RAM, 50 GB de disco, 600.000 inodos, 120 procesos, 50 sitios, Node 18–24** (2026-10-20). Los recursos se comparten con los demás sitios de la cuenta. El número de apps Node se confirma al crear staging |
| Q15 | Fuera de horario (19:00–7:00): ¿se reciben casos? (R12, §11) | Recibir 24 h con aviso 123 reforzado (F-01) | **Urgencias 24/7; citas solo en horario regular; horarios configurables por el administrador** (2026-10-20). Si habrá enfermería nocturna aún no se sabe: se resuelve por configuración |
| Q16 | ¿Quién pasa una cita a `confirmada`? | El paciente (F-04) | ***Check-in* del paciente** (2026-10-20) |
| Q17 | El número de WhatsApp de la página principal: ¿lo atienden personas o un bot? | Personas primero; bot después | **Bot**, por ser más estable; IA gratuita temporal y luego GPT o Claude (2026-10-20, [06 §8](06-bot-whatsapp.md#8-ia-adaptador-opcional-q17)) |
| Q19 | ¿El paciente puede retirar un caso antes de que lo atiendan? | Sí, con estado propio | **Sí**, con estado `retirado` (2026-10-20) |
| Q20 | Si el paciente no hace *check-in*, ¿qué pasa? | Recordatorio 1 h antes y aviso al médico; la cita **no** se cancela sola | ***Check-in* virtual hasta 3 h antes; si no, presencial en la IPS.** Sin *check-in*, el cupo puede reasignarse a una urgencia de mayor prioridad (2026-10-20, [06 §7](06-bot-whatsapp.md#7-citas-y-check-in-q5-q20)). La inasistencia se referencia y puede generar una medida (G.2) |
| Q21 | La cita con el médico, ¿es presencial en la IPS, por teleconsulta (fuera de la plataforma) o ambas? | Ambas | **Presenciales por ahora** (2026-10-20). Toda cita se crea como `presencial` |
| Q22 | ¿La jurídica de la IPS valida la medida **pedagógica** en lugar de la multa? | Sí (G.2) | Va en la propuesta a la IPS, que aún no tiene sistema de agendamiento. Medida: **video educativo + cuestionario** (2026-10-20) |
| Q23 | ¿Se crea el rol `administrativo` para el personal de la IPS? | Sí (G.3) | **Sí** (2026-10-20) |
| Q24 | ¿Se aprueban las adiciones a la BD de G.4? | — | **Aprobado** (2026-10-20) |
| Q25 | ¿Se aprueban los ajustes a la BD de G.5? | Sí | **Aprobado** (2026-10-20) |
| Q26 | ¿La IPS tiene una sede o varias? Con citas presenciales, el paciente debe saber a dónde ir | Una sede: en `parametros`. Varias: tabla `sedes` y sede en cada franja | **Posiblemente varias. El paciente indica en qué sede tomará la cita** (2026-10-20). Diseño en G.6 |
| Q27 | ¿Se aprueban los cambios a la BD de G.6 (sedes)? | Sí | **Aprobado** (2026-11-29) |
| Q28 | ¿Cómo ingresa el paciente sin una contraseña que pueda olvidar? | Documento + fecha de nacimiento + código al WhatsApp en un equipo nuevo | **Solo tipo y número de documento + fecha de nacimiento**, sin contraseña y sin códigos (2026-11-29). Riesgo aceptado y mitigado ([G.7](#g7-ronda-5-2026-11-29)) |
| Q29 | Con cupo libre de planta y de bolsa, ¿cuál usa el motor? | Planta primero, con ventaja | **Planta primero; bolsa si no hay cupo de planta o si llega al menos `ventaja_bolsa_min` (60, configurable) antes** (2026-11-29, [G.7](#g7-ronda-5-2026-11-29)) |

## F. Revisión del documento funcional

> `logica_funcional_triage.md`, recibido el 2026-10-20. **Manda sobre el prompt.** Se contrastó contra el prompt, el esquema y las secciones A–E.

### F.1 Lo que el documento confirma o resuelve

| Tema | Qué dice el documento | Efecto |
|---|---|---|
| Dos colas (P-03) | R2: la urgencia percibida ordena la cola. R8: el agendamiento se ordena por nivel de triage. Principio 1: la plataforma no clasifica | El `COALESCE` del prompt era un error. Se mantienen dos colas |
| Bolsa (P-13, B-19, Q11) | §3.4: la bolsa es un modo del médico general. Flujo D: cubre cancelaciones, ausencias y huecos | `en_bolsa` = modo. Planta primero y bolsa como respaldo (Q29) |
| Cupos (P-09) | §3.3: el médico "tiene una agenda de cupos" | Las franjas se dividen en cupos de 20 min (Q7) |
| Derivación de urgencias vitales (P-04) | §3.2 y Flujo B: la enfermera deriva a presencial si es urgencia vital | Obligatoria para `niveles_solo_derivacion` (Q6) |
| Parámetros (B-05) | §3.5: el administrador configura niveles, tiempos de escalamiento y textos | Confirma la tabla `parametros` |
| Consentimiento (P-19, B-12) | Principio 6 y §10.1: aceptación al ingresar y en la página principal, con texto provisto por la IPS | Confirma versionar el texto que entrega la IPS |
| Estados (B-16) | §6 fija la secuencia de caso, cita, cupo y médico | Diagrama ajustado: la derivación ocurre **después** de clasificar |

### F.2 Reglas explícitas modificadas o con compromiso

| Regla | Riesgo | Decisión |
|---|---|---|
| R11: contraseña inicial = documento | Quien conozca la cédula entra primero y ve datos de salud | **Reemplazada por Q28:** el paciente ingresa con documento + fecha de nacimiento, sin contraseña ni códigos. Riesgo aceptado y mitigado ([G.7](#g7-ronda-5-2026-11-29)) |
| R10: cambios hasta 3 días antes | Las citas de urgencia suelen ser para el mismo día o los dos siguientes, así que nacen bloqueadas; quien no puede ir, simplemente falta | **Q5:** reagendar se mantiene con 3 días. Dentro de ese margen se agrega el botón **"No podré asistir"**: la cita queda cancelada por el paciente, el cupo vuelve a la cola (R9) y el aviso cuenta en los KPIs |

### F.3 Hallazgos nuevos

| # | Sev. | Hallazgo | Resolución |
|---|---|---|---|
| F-01 | **Crítica** (clínica) | Fuera del horario 7:00–19:00 (R12, §11) no hay enfermeras. Una bandera roja nocturna "queda esperando en silencio", justo lo que prohíbe el principio 3 | **Q15:** urgencias 24/7 y citas solo en horario regular. El administrador configura por separado: (a) horario de captura (24/7 por defecto, restringible para otra IPS); (b) horario de triage (24/7 si hay enfermería nocturna); (c) horario de citas; (d) festivos y cierres. Fuera del horario de triage, el paciente debe confirmar el aviso 123, el caso encabeza la cola al abrir con alerta de inicio de turno y los tiempos de escalamiento solo cuentan dentro del horario |
| F-02 | Alta | §7 asocia el consentimiento (versión + fecha) al **caso**; el esquema solo lo asocia al usuario | `casos_urgencia.consentimiento_id` con el consentimiento vigente al crear el caso |
| F-03 | Alta | El documento no distingue quién cancela. R5 manda cubrir con la bolsa "toda cita cancelada": si cancela el paciente, reasignarlo a otro médico no tiene sentido | Cancela el paciente → el cupo vuelve a la cola (R9). Los administrativos también pueden cancelar, con **motivo obligatorio** registrado en `log_eventos`; en ese caso el paciente se reasigna (regla de G.7) o vuelve a la espera priorizada. La ausencia del médico sigue el mismo camino |
| F-04 | Media | El estado de cita `confirmada` no tiene definición: ¿quién confirma? | **Q16:** *check-in* del paciente desde la plataforma o el recordatorio de WhatsApp, dentro de una ventana configurable: abre 24 h antes y cierra 3 h antes de la cita (Q20). Sin *check-in* al cierre, la cita queda liberable ([06 §7](06-bot-whatsapp.md#7-citas-y-check-in-q5-q20)) |
| F-05 | Media | El administrador edita los "textos de notificación" (§3.5), pero los mensajes de WhatsApp fuera de la ventana de 24 h son plantillas aprobadas por Meta | El panel edita los textos de la plataforma y **elige** entre plantillas ya aprobadas. Cambiar una plantilla de WhatsApp exige nueva aprobación de Meta ([09](09-catalogo-mensajes.md)) |
| F-07 | Media | Varios KPIs de §8 necesitan datos que el esquema no guarda | Ver la matriz F.4 |
| F-08 | Media | El Flujo A permite iniciar por WhatsApp y §10.1 ofrece un número "para agendar, cancelar, reagendar y conocer detalles", pero §9 (MVP) no incluye un bot | **Q17:** bot de triage en el MVP, con WhatsApp Flows y respaldo por listas ([06](06-bot-whatsapp.md)) |
| F-09 | Baja | §6 no incluye volver de `ocupada` a `publicada`, pero R9 lo necesita al cancelar | Se agrega la transición |
| F-10 | Baja | El médico externo carga disponibilidad al inscribirse (§10.1), antes de estar verificado | Esas franjas quedan inactivas hasta la verificación (R4) |
| F-11 | Baja | El administrador puede configurar los "niveles de urgencia" | Solo nombre y descripción. El número y el orden no se editan, para no alterar la historia ni la cola |

### F.4 Matriz KPI → dato (§8 del documento)

| KPI | Se calcula con | Origen |
|---|---|---|
| Oportunidad (recepción → cita) | `casos.solicitado_en` → `citas.fecha_hora` | 001 |
| Tiempo de respuesta de triage | `solicitado_en` → `clasificado_en` | 001 |
| Citas recuperadas por la bolsa | `citas.reasignada_desde` + `origen_bolsa` | 001 + 002 |
| Volumen por nivel | `nivel_triage_oficial` | 001 |
| % derivados a presencial | Estado `derivado_presencial` | 001 |
| Ausentismo | Citas `no_asistio` | 001, **si el médico la marca** |
| Tasa de reasignación | Citas `reasignada` | 001 |
| Pacientes atendidos (médico) | Citas `atendida` | 001, **si el médico la marca** |
| Ocupación de agenda | Cupos `ocupada` frente a `publicada` + `vencida` | 001 |
| Citas recibidas desde la bolsa | `citas.origen_bolsa`, copiado de `disponibilidad.origen` | 002 |
| Tiempo de respuesta de enfermeras | `solicitado_en` → `tomado_en` | 002 (B-08) |
| Número de escalamientos | `escalamiento_nivel` + `log_eventos` | 002 (B-09) |
| Notificaciones enviadas / entregadas | `notificaciones.estado`, actualizado por el webhook de Meta | 001 + `proveedor_msg_id` (002) |

**Consecuencia para las pantallas:** "Mi agenda" del médico (§10.2) debe permitir **marcar atendida / no asistió**. Sin eso, el ausentismo y los pacientes atendidos quedan vacíos.

El catálogo completo de indicadores está en [05-indicadores](05-indicadores.md).

## G. Rondas de decisiones

### G.1 Ronda 2 (2026-10-20): resumen

| Tema | Decisión | Detalle |
|---|---|---|
| Triage remoto por WhatsApp | Es la innovación central y **entra al MVP**: formulario con síntomas de selección múltiple, tiempo de evolución, urgencia percibida y foto. Lo atiende la enfermera de triage | [06-bot-whatsapp](06-bot-whatsapp.md) |
| Bot | Determinista ("más estable"). IA opcional solo para entender texto libre | 06 §8 |
| Acudiente | Reporta si conoce los datos de identificación del paciente | 06 §3 |
| Ausencia del médico | La marca el usuario administrativo que crea la disponibilidad | G.3 |
| Retiro del caso | Permitido (estado `retirado`) | — |
| *Check-in* | Virtual hasta 3 h antes; si no, presencial. Sin *check-in*, el cupo puede pasar a una urgencia de mayor prioridad | 06 §7 |
| Inasistencia | Se registra y la enfermera la ve en citas futuras. La medida es configurable y la levanta un administrativo | G.2 |
| Niveles I–II | Parámetro `niveles_solo_derivacion`, por defecto I y II | Q6 |

### G.2 Medida por inasistencia — riesgo legal (**Crítico**)

**Qué dice la norma**
- El art. 55 de la Ley 1438 de 2011 **prohíbe cobrar multas por inasistencia a citas médicas programadas**, medicina general incluida.
- El Concepto 215671 de 2022 de MinSalud lo reitera: la sanción debe ser **pedagógica**, y ninguna medida "podrá convertirse en una barrera de acceso al servicio de salud para el usuario".
- El art. 14 de la Ley 1751 de 2015 prohíbe exigir autorizaciones administrativas para atender urgencias.

**Diseño, que respeta tu idea y la norma**
1. Toda inasistencia queda registrada. La enfermera ve "Inasistencias: N en los últimos 180 días" al clasificar y agendar (*referenciación*).
2. Al llegar a un umbral configurable (por ejemplo, 2 inasistencias en 90 días) se activa una **medida pedagógica**: ver un **video educativo** y responder un **cuestionario** que refuerce lo aprendido, porque la falta puede deberse a desconocimiento.
   - Se ofrece por WhatsApp y por la web. El video y las preguntas los define la IPS, y se configuran en `parametros`.
   - Al aprobar el cuestionario (puntaje mínimo configurable), la medida se levanta sola.
   - Mientras está activa, el único efecto es que el *check-in* debe hacerse en forma presencial: ninguna barrera de acceso.
   - Se puede verificar el cuestionario, pero no que el video se haya visto completo: en WhatsApp no hay forma de saberlo, y en la web solo de forma aproximada.
3. Un usuario administrativo también puede levantar la medida manualmente, con una nota.
4. **Nunca** se bloquea el reporte de urgencias ni la ruta de bandera roja, nunca se baja la prioridad de triage y nunca se condiciona la atención a un pago. La plataforma no cobra ni registra pagos: el modelo de cobro está fuera del alcance.
5. El cobro de multas está **fuera del alcance** y no se implementa (Q22).

### G.3 Rol administrativo de la IPS

El documento funcional define al administrador como **operador tecnológico, sin decisiones clínicas** (§1, §3.5). Las tareas siguientes son del personal de la IPS y quedan en el rol `administrativo` (Q23):
- crear la disponibilidad de los médicos de planta (los de la bolsa publican la suya);
- marcar la ausencia de un médico, lo que dispara la reasignación;
- cancelar citas con motivo;
- registrar el *check-in* presencial (recepción);
- levantar medidas por inasistencia;
- corregir datos de identificación de un paciente tras verificarlo (Q28).

Asignarlas al rol `administrador` borraría la separación legal entre el operador y la IPS.

### G.4 Adiciones a la BD de la ronda 2 — aprobadas (Q24)

Aprobadas el 2026-10-20, adicionales a la sección D:
- `usuarios.rol`: agregar `administrativo`.
- `casos_urgencia`:
  - `tiempo_evolucion`;
  - `reportado_por` (`paciente`/`acudiente`) y `acudiente_nombre`;
  - `celular_contacto` (número desde el que se reportó);
  - estado `retirado`.
- `citas`: `checkin_canal` (`virtual`/`presencial`), `checkin_por` (quién registró el *check-in* presencial) y el valor `sistema` en `cancelacion_origen` (cupo liberado por falta de *check-in*).
- `consentimientos.canal` (`plataforma`/`whatsapp`).
- Tablas nuevas:
  - `conversaciones_whatsapp`: estado del bot por número;
  - `mensajes_caso`: conversación enfermera ↔ paciente;
  - `medidas_inasistencia`.

### G.5 Ajustes a la BD de la ronda 3 — aprobados (Q25)

Aprobados el 2026-10-20:
1. `citas.concordancia_triage` (`adecuado`/`subestimado`/`sobrestimado`, opcional). El médico la marca al atender. Mide si el triage remoto acertó ([06 §11](06-bot-whatsapp.md#11-es-viable-el-triage-remoto-q6)) y alimenta el KPI T-14.
2. Detalle de tablas de G.4:
   - `medidas_inasistencia`: `intentos`, `ultimo_puntaje` y `capacitacion_completada_en`, para el video + cuestionario.
   - `conversaciones_whatsapp`: `intentos_invalidos`, `silenciado_hasta` y `motivo_bloqueo`, para los controles de abuso ([07 §4](07-seguridad.md#4-límites-configurables-valores-iniciales)).
3. Sin cambios de esquema: el botón "Empeoré" y la auditoría de consultas de casos (`ver_caso`) usan `log_eventos`.

### G.6 Sedes — aprobadas (Q27)

**Decisión (Q26):** la IPS puede tener varias sedes y el paciente indica en cuál tomará la cita. Cambios de BD aprobados el 2026-11-29 (Q27).

**Regla de sede** (configurable):
- El paciente elige su **sede preferida** al reportar, en la web o en el bot, y responde "¿Aceptas otra sede si hay cita más pronto?" (por defecto: sí).
- El motor busca el primer cupo libre en la sede preferida. Usa otra sede solo si el paciente la acepta y ese cupo es al menos `ventaja_otra_sede_min` (por defecto 60) minutos más temprano, o si en la preferida no hay cupo.
- Dentro de cada grupo de sedes se aplica la regla de planta y bolsa ([G.7](#g7-ronda-5-2026-11-29)).
- La enfermera puede elegir cualquier sede o cupo. Los cupos liberables y la reasignación respetan la misma regla.

**Cambios a la BD** (la BD está vacía, así que los `NOT NULL` no tienen riesgo):
1. Tabla nueva `sedes`: nombre, dirección, ciudad, teléfono, indicaciones de llegada y estado activa/inactiva.
2. `disponibilidad.sede_id` (obligatorio). El índice del motor se define en G.7.
3. `citas.sede_id` (obligatorio). Se copia del cupo, para que la historia no cambie si el cupo se modifica.
4. `casos_urgencia.sede_preferida_id` y `acepta_otra_sede` (por defecto 1).
5. `calendario_excepciones.sede_id` (opcional; vacío = aplica a todas las sedes).
6. Tabla `usuarios_sedes`: limita a cada administrativo a su sede (agenda, *check-in* presencial, cancelaciones). Si un administrativo atiende todas las sedes, se le asignan todas.
7. Sin cambio de esquema: el horario de citas por sede vive en `parametros`.

### G.7 Ronda 5 (2026-11-29)

Aprobado el 2026-11-29: Q27, Q28, Q29 y los cambios de BD de G.7.4.

#### G.7.1 Acceso del paciente (Q28) — modifica R11

- **Web:** tipo y número de documento + fecha de nacimiento. La fecha se pide en tres campos (día, mes, año). No hay contraseña que cambiar ni recuperar; `debe_cambiar_pass` aplica solo al personal.
- **"¿No puede ingresar?"** reemplaza a "¿Olvidó su contraseña?": indica revisar la fecha y contactar a la IPS. Si la fecha quedó mal registrada, la corrige un administrativo después de verificar la identidad (en persona o por la línea de la IPS), y queda en `log_eventos`.
- **Bot:** desde el número registrado entra directo. Desde otro número, con documento + fecha de nacimiento, tiene el mismo acceso que en la web y se le pregunta "¿Quién reporta?".
- **Personal:** contraseña argon2id + TOTP (obligatorio para administrador y administrativo; recomendado para enfermería y médicos). Si olvida la contraseña, un administrador la restablece con una temporal y `debe_cambiar_pass=1`.
- **Riesgo aceptado:** la cédula colombiana trae impresa la fecha de nacimiento. Quien tenga la cédula de otra persona puede entrar a su cuenta, ver sus citas y cancelarlas. Mitigaciones, sin pasos extra para el paciente:
  1. Límite de intentos por documento y por IP, con bloqueo temporal de 15 min; nunca permanente ([07 §4](07-seguridad.md#4-límites-configurables-valores-iniciales)).
  2. Mismo mensaje y mismo tiempo de respuesta exista o no el documento.
  3. Cada ingreso queda en `log_eventos` (IP y user agent) y el paciente ve su "último ingreso".
  4. Al cambiar el celular se envía un aviso al número anterior: "Si no fue usted, comuníquese con la IPS" (plantilla `aviso_cambio_celular`, [09](09-catalogo-mensajes.md)).
  5. El portal del paciente no muestra síntomas ni fotos: solo estados, citas y sede.

#### G.7.2 Planta y bolsa (Q29)

- Regla pura en `dominio/seleccionCupo.js`:
  1. Dentro de cada grupo de sedes (la preferida; las otras, si el paciente las acepta), el mejor cupo es el primero de **planta**. Se usa el primero de la **bolsa** si no hay de planta o si llega al menos `ventaja_bolsa_min` minutos antes (60 por defecto, en `parametros`).
  2. Entre grupos se aplica la regla de sede (G.6).
- La enfermera puede elegir cualquier cupo disponible (R3).
- La reasignación por ausencia del médico o cancelación administrativa (Flujo D) y la búsqueda de cupos liberables usan la misma regla. Así ninguna atención se pierde (R5) y la bolsa cubre lo que la planta no alcanza.
- **Hueco** = demanda sin cupo de planta oportuno. La bolsa lo cubre con la misma regla.
- El origen es del cupo, no del médico: el administrativo publica cupos `planta`; el médico de la bolsa publica cupos `bolsa`; un médico de planta con `en_bolsa=1` puede publicar cupos `bolsa` fuera de su horario de planta. `citas.origen_bolsa` se copia del cupo.

#### G.7.3 Entrada de la aplicación (D10)

En el hosting de Hostinger, LiteSpeed carga el archivo de entrada con `require()`. El código sigue en ESM y la entrada es `app.cjs`, que hace `import('./src/servidor.js')`. Detalle en [02 §4](02-arquitectura.md#4-decisiones-de-arquitectura).

#### G.7.4 Cambios a la BD

```sql
-- Q28: los pacientes no tienen contraseña; la fecha de nacimiento es parte de la credencial
ALTER TABLE usuarios
  MODIFY password_hash VARCHAR(255) NULL,
  ADD COLUMN totp_secreto VARCHAR(255) NULL,   -- solo personal; cifrado con una clave de .env
  ADD COLUMN totp_activado_en DATETIME NULL;
ALTER TABLE pacientes MODIFY fecha_nacimiento DATE NOT NULL;

-- Q29: origen del cupo (después de agregar sede_id, G.6)
ALTER TABLE disponibilidad
  ADD COLUMN origen ENUM('planta','bolsa') NOT NULL,
  ADD KEY idx_disp_motor (estado, sede_id, origen, inicio);

-- Q21: toda cita es presencial
ALTER TABLE citas MODIFY tipo ENUM('virtual','presencial') NOT NULL DEFAULT 'presencial';

-- B-10: urgencia percibida obligatoria desde que el caso entra a la cola
ALTER TABLE casos_urgencia
  ADD CONSTRAINT chk_casos_urgencia_percibida
    CHECK (estado = 'recibido' OR urgencia_percibida IS NOT NULL);
```

- Parámetro nuevo `ventaja_bolsa_min` = 60, sin cambio de esquema.
- El orden exacto de las sentencias dentro de `002` se fija en la Fase 1 y se prueba en MySQL y en MariaDB (MG-01).

#### G.7.5 Otras correcciones de coherencia

- Tema: oscuro por defecto con interruptor claro/oscuro (P-17).
- Ventana de *check-in*: de 24 h a 3 h antes (F-04, según Q20).
- TOTP obligatorio también para el administrativo (P-23).
- Trámites con terceros: solo planificados ([08](08-tramites.md), [09](09-catalogo-mensajes.md)). Las fases que dependen de Meta se construyen contra un simulador.
- Prompt vigente: [00-prompt-v2](00-prompt-v2.md).
