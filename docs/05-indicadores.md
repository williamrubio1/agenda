# 05 · Catálogo de indicadores (KPIs)

> Fuentes: §8 del documento funcional y lo solicitado el 2026-10-20 (canal de agendamiento, asistencia, jornadas más agendadas, indicadores de médicos y de triage).

**Reglas de cálculo**
- Un trabajo de fondo los calcula y los guarda en `kpi_diario`. El panel **nunca** consulta las tablas operativas en cada visita.
- Los tiempos se reportan con **mediana (p50) y percentil 90 (p90)**, no con promedio: unos pocos casos muy lentos distorsionan el promedio y esconden los problemas.
- Todo indicador se filtra por rango de fechas, nivel de triage, canal y **sede**.
- Ningún panel muestra datos que identifiquen a un paciente. Los grupos de menos de 5 personas se ocultan.

## 1. Gestión (IPS/EPS y administrador)

| # | Indicador | Definición | Fuente |
|---|---|---|---|
| I-01 | Oportunidad | Recepción del caso → hora de la cita (p50/p90), por nivel | `casos.solicitado_en`, `citas.fecha_hora` |
| I-02 | Tiempo total de triage | Recepción → clasificación (p50/p90), por nivel | `solicitado_en`, `clasificado_en` |
| I-03 | Volumen de casos | Por día, nivel y canal | `casos_urgencia` |
| I-04 | **Canal** | % por WhatsApp o plataforma, para solicitar, agendar, cancelar, reagendar y hacer *check-in* | `casos.canal`, `log_eventos.canal` |
| I-05 | Modo de agendamiento | % automático (motor) o manual (enfermera) | `citas.es_automatica` |
| I-06 | **Asistencia** | Atendidas ÷ citas que llegaron a su hora; tasa de inasistencia | `citas.estado` |
| I-07 | *Check-in* | % de citas con *check-in*, virtual o presencial; anticipación con que se hace; asistencia con y sin *check-in* | `citas.checkin_en`, `checkin_canal` |
| I-08 | Cancelaciones | Tasa por origen (paciente, administrativa, médico) y anticipación | `citas.cancelacion_origen` |
| I-09 | Derivación a presencial | % de casos derivados, por nivel | `casos.estado` |
| I-10 | Bolsa | Citas cubiertas por la bolsa y % de reasignaciones exitosas | `reasignada_desde`, `origen_bolsa` |
| I-11 | **Demanda por jornada** | Mapa de calor día de la semana × hora de los casos recibidos | `casos.solicitado_en` |
| I-12 | **Jornadas más agendadas** | Mapa de calor día × hora de las citas | `citas.fecha_hora` |
| I-13 | Demanda frente a oferta | Casos que esperan cupo frente a cupos publicados, por franja. Muestra dónde faltan médicos | Casos `clasificado`, `disponibilidad` |
| I-14 | Espera sin cupo | Casos clasificados sin cita y su antigüedad (p90) | Casos `clasificado` |
| I-15 | Casos fuera de horario | Número, nivel y tiempo hasta la toma al abrir el turno | `casos.fuera_horario` |
| I-16 | Reconsulta | Pacientes con más de un caso en 7 y en 30 días | `casos.paciente_id` |
| I-17 | Perfil de la población | Casos por grupo de edad y sexo (agregado) | `pacientes` |
| I-18 | Adopción | Registros nuevos, % que completó el primer ingreso y pacientes activos | `usuarios` |
| I-19 | Cupos liberados para urgencias | Citas sin *check-in* cuyo cupo pasó a un caso de mayor prioridad, y qué pasó con el paciente desplazado | `cancelacion_origen = 'sistema'` |
| I-20 | Inasistencia reincidente | Pacientes con 2 o más inasistencias; medidas activadas; % que completó la capacitación (video + cuestionario); reincidencia después de la capacitación | `citas`, `medidas_inasistencia` |
| I-21 | Reportes por terceros | % de casos reportados por un familiar o cuidador | `casos.reportado_por` |
| I-22 | Retiro de casos | % de casos retirados por el paciente y en qué estado se retiraron | Estado `retirado` |
| I-23 | Sedes | Demanda, oferta, ocupación y oportunidad por sede; % de citas asignadas en una sede distinta a la preferida y cuánto tiempo se ganó con ello | `sede_preferida_id`, `citas.sede_id` |
| I-24 | Planta frente a bolsa | % de citas en cupos de bolsa; minutos ganados frente al primer cupo de planta disponible; cupos de planta que vencieron sin uso mientras se usaba la bolsa. Sirve para calibrar `ventaja_bolsa_min` (Q29) | `citas.origen_bolsa`, `disponibilidad.origen`, `log_eventos` |

## 2. Triage (enfermería)

| # | Indicador | Definición | Fuente |
|---|---|---|---|
| T-01 | Tiempo hasta la toma | Recepción → toma (p50/p90), por nivel y para prioridad máxima | `tomado_en` |
| T-02 | Tiempo de clasificación | Toma → clasificación | `tomado_en`, `clasificado_en` |
| T-03 | Casos por enfermera | Clasificados por turno y por día | `enfermera_id` |
| T-04 | Distribución de niveles | % por nivel, por enfermera y global | `nivel_triage_oficial` |
| T-05 | **Concordancia paciente–enfermera** | Urgencia percibida frente a nivel oficial: % igual, sobrestimada, subestimada. Muestra qué tan bien se autoevalúan los pacientes y si el cuestionario necesita ajustes | `urgencia_percibida`, `nivel_triage_oficial` |
| T-06 | Banderas rojas | % de casos con bandera roja y nivel oficial que recibieron. Sirve para validar el catálogo de síntomas con el líder médico | `bandera_roja` |
| T-07 | Síntomas más reportados | Los más frecuentes, por nivel | `caso_sintomas` |
| T-08 | Escalamientos | Número, por nivel y por motivo | `escalamiento_nivel`, `log_eventos` |
| T-09 | Fuera de tiempo máximo | % de casos que superaron el tiempo máximo de su nivel | Parámetros + tiempos |
| T-10 | Tomas vencidas | Casos tomados que volvieron a la cola sin clasificar | `log_eventos` |
| T-11 | Carga de la cola | Casos en espera por hora del día (promedio y máximo) | `solicitado_en`, `tomado_en` |
| T-12 | Tiempo de evolución | Distribución por nivel oficial: muestra si los casos llegan temprano o tarde | `casos.tiempo_evolucion` |
| T-13 | Conversación con el paciente | % de casos en que la enfermera necesitó escribir al paciente y tiempo de respuesta del paciente | `mensajes_caso` |
| T-14 | **Concordancia del triage remoto** | % de casos en que el médico, en la cita presencial, considera adecuado, subestimado o sobrestimado el nivel asignado a distancia. Por nivel, por canal y por enfermera. **Es la evidencia de seguridad de la innovación** | `citas.concordancia_triage` |
| T-15 | "Empeoré" | Casos en que el paciente avisó que empeoró, y tiempo hasta la nueva revisión | `log_eventos` |

## 3. Médicos

| # | Indicador | Definición | Fuente |
|---|---|---|---|
| M-01 | Pacientes atendidos | Por día y por semana | Citas `atendida` |
| M-02 | Ocupación de agenda | Horas ocupadas ÷ horas publicadas | `disponibilidad` |
| M-03 | Inasistencia | % de sus citas con `no_asistio` | `citas.estado` |
| M-04 | Citas desde la bolsa | Número y % | `citas.origen_bolsa` |
| M-05 | **Registro de asistencia al día** | % de citas pasadas con atendida / no asistió marcado en menos de 24 h. Sin esto los demás indicadores fallan | `citas.estado` + `log_eventos` |
| M-06 | Cancelaciones y ausencias propias | Número y anticipación | `cancelacion_origen = 'medico'` |
| M-07 | Anticipación de publicación | Días entre publicar la franja y su fecha | `disponibilidad.creado_en` |
| M-08 | Cupos sin usar | Cupos publicados que vencieron sin cita | Cupos `vencida` |

## 4. Operación de la plataforma

| # | Indicador | Definición | Fuente |
|---|---|---|---|
| O-01 | Notificaciones | Enviadas, entregadas, leídas y fallidas, por canal y tipo | `notificaciones` |
| O-02 | Alerta de bandera roja | Creación del caso → notificación entregada a enfermería (meta < 60 s) | `notificaciones` |
| O-03 | Salud de los trabajos | Último latido y ciclos que agotaron su tiempo | `trabajos_latido` |
| O-04 | Disponibilidad y errores | % de minutos con `/salud/lista` correcto y tasa de errores 5xx | Monitor y logs |
| O-05 | Disco e inodos | % usado del plan, con alerta al 70 % | `diagnostico-entorno` |
| O-06 | Embudo del bot | Conversaciones iniciadas → identificadas → con consentimiento → formulario completado → caso creado. Abandono por paso | `conversaciones_whatsapp`, `log_eventos` |
| O-07 | Flow frente a respaldo | % de reportes por WhatsApp Flow y por listas paso a paso | `log_eventos` |
| O-08 | IA (si se activa) | % de mensajes de texto libre resueltos por la IA, por el menú o con error, y latencia | `log_eventos` |
| O-09 | Abuso | Respuestas inválidas, números silenciados o bloqueados, casos descartados por no pertinentes, firmas de webhook rechazadas | `conversaciones_whatsapp`, `log_eventos` |

## 5. Quién ve qué

| Panel | Ve |
|---|---|
| Administrador | Todo, incluida la operación |
| Institucional (IPS/EPS) | Gestión, triage y médicos, incluido el detalle por profesional |
| Médico | Sus indicadores M-*, comparados con el promedio general anónimo |
| Enfermera | Sus T-01 a T-04 frente al promedio del equipo, más la carga de la cola (T-11) |

## 6. Datos que hay que capturar

Todos están aprobados para la migración 002:
- `tomado_en`
- `escalamiento_nivel`
- `origen_bolsa`
- `checkin_en`
- `cancelacion_origen`
- `fuera_horario`
- `log_eventos.canal`
- `proveedor_msg_id`
- De la ronda 2: `tiempo_evolucion`, `reportado_por`, `checkin_canal`, `mensajes_caso`, `medidas_inasistencia`, `conversaciones_whatsapp`
- De la ronda 3 (Q25): `citas.concordancia_triage`
- De las sedes (Q27): `sede_preferida_id`, `citas.sede_id`
- De la ronda 5 (Q29): `disponibilidad.origen`

El detalle está en [01-diagnostico §D](01-diagnostico.md#d-cambios-a-la-bd-migración-002--aprobados-q13), [G.4](01-diagnostico.md#g4-adiciones-a-la-bd-de-la-ronda-2--aprobadas-q24), [G.6](01-diagnostico.md#g6-sedes--aprobadas-q27) y [G.7](01-diagnostico.md#g7-ronda-5-2026-11-29).

> **Canal WhatsApp:** con el bot en el MVP (Q17), el canal `whatsapp` se registra automáticamente en cada caso y en cada acción hecha por el bot.
