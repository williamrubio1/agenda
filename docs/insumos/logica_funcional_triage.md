# Documento funcional — Plataforma de Triage asincrónico y agendamiento de urgencias

> **Audiencia:** sistema/IA que diseñará y construirá la plataforma.
> **Propósito:** describir, sin ambigüedades, qué debe hacer la plataforma, quiénes la usan y bajo qué reglas. Este documento es la lógica de negocio; el modelo de datos y el MVP se derivan de aquí.

---

## 1. Qué es y qué NO es la plataforma

**Es:** una plataforma web de **triage asincrónico y agendamiento** de citas de urgencia de **medicina general**. Permite que un paciente reporte una urgencia, que una enfermera la clasifique y que se le agende una cita con un médico general disponible, llenando los huecos de agenda con una bolsa de médicos de respaldo.

**NO es** (fuera de alcance, importante para evitar malentendidos):
- No presta la atención médica: **no aloja la videollamada ni la consulta**. Solo agenda. La atención ocurre por fuera.
- No es historia clínica ni sistema de información clínico. Solo guarda un **historial de atenciones** (registro de qué se agendó y a quién), no datos clínicos de la consulta.
- No genera fórmulas, incapacidades ni documentos clínicos.
- No se integra con el sistema de información de la IPS (cada IPS tiene el suyo).
- No atiende especialidades: **solo medicina general** en esta versión.

**Encuadre legal (rige todo el diseño):** el operador de la plataforma es únicamente **administrador tecnológico**. La prestación del servicio de salud, la habilitación, la responsabilidad clínica y la parte legal (consentimientos, tratamiento de datos) son de la **IPS/EPS y sus profesionales**. La plataforma **soporta y registra** actos clínicos; no los realiza ni los decide.

---

## 2. Principios y restricciones no negociables

1. **La clasificación oficial de triage la hace siempre la enfermera**, con su criterio y la directriz de la IPS. La plataforma no clasifica automáticamente.
2. **El nivel de urgencia que elige el paciente es autorreporte** (“urgencia percibida”): sirve para priorizar la cola, NO es la clasificación oficial.
3. **Tamizaje de urgencia vital:** antes de entrar a la cola, el paciente responde un cuestionario cerrado de síntomas. Si alguna respuesta indica una posible urgencia vital (bandera roja), la plataforma muestra de inmediato un aviso para acudir a urgencias presenciales / línea 123, y marca el caso como **prioridad máxima** para la enfermera. Un caso con bandera roja nunca queda esperando en silencio como cita rutinaria.
4. **Solo medicina general** y **solo urgencias**.
5. **Solo agendamiento**, nunca atención dentro de la plataforma.
6. **Consentimiento registrado:** al iniciar sesión se muestra un aviso informativo (texto provisto por la IPS); el paciente lo **acepta con un clic que queda registrado** (fecha y versión). La plataforma guarda la evidencia de aceptación; no redacta el texto legal.
7. **Médicos verificados:** un médico solo entra a la bolsa de disponibilidad tras inscribirse y que se verifiquen sus títulos y documentos de soporte.

---

## 3. Usuarios y sus funciones

### 3.1 Paciente / Cliente
- Se **inscribe** con sus datos personales (para operación y contacto por WhatsApp).
- **Acceso:** inicia sesión con **número de documento + contraseña**. La primera contraseña es su propio número de documento y **el sistema obliga a cambiarla en el primer ingreso**. Dispone de recuperación de contraseña.
- Acepta el aviso de consentimiento al iniciar.
- Reporta la urgencia: responde el cuestionario cerrado de síntomas, selecciona su **nivel de urgencia percibida** (menú cerrado) y, **opcionalmente**, adjunta una foto.
- Consulta el **estado de sus citas**, puede **reagendar o cancelar** (según la regla de 3 días) y **actualizar sus datos**.
- Recibe por WhatsApp y en la plataforma la confirmación de su cita (médico, fecha y hora) o la indicación de acudir a urgencias presenciales.

### 3.2 Enfermera de Triage (remota y presencial — mismo módulo)
- Ve la **cola de casos priorizada** por nivel de urgencia.
- Recibe **notificación inmediata** de casos nuevos, con alerta diferenciada para prioridad máxima.
- Revisa los datos del caso (síntomas, urgencia percibida, foto si existe).
- **Confirma la clasificación oficial de triage.**
- **Agenda la cita** eligiendo el médico general (ver reglas de agendamiento) o, si es urgencia vital, deriva a atención presencial.
- La enfermera presencial usa el mismo módulo para agendar citas de urgencia presenciales.

### 3.3 Médico general
- Tiene una agenda de cupos.
- Recibe notificación cuando se le asigna un paciente.
- (Como miembro de la bolsa) **publica sus franjas de disponibilidad** en los horarios que decida.

### 3.4 Médico de disponibilidad (bolsa de respaldo)
> Es un médico general que, además, se inscribe en la bolsa. No es un rol distinto, es un modo.
- Se **inscribe** y carga títulos/documentos para verificación.
- Publica y actualiza su **disponibilidad** (franjas horarias).
- Recibe pacientes reasignados cuando hay cancelaciones, ausencias o huecos de agenda.

### 3.5 Administrador de la plataforma (operador tecnológico)
- **Verifica las credenciales** de los médicos antes de admitirlos a la bolsa.
- Configura parámetros (niveles de urgencia, tiempos de escalamiento, textos de notificación).
- Gestiona usuarios y permisos.
- Da soporte y monitorea el funcionamiento.
- **No interviene en decisiones clínicas.**

### 3.6 Rol institucional IPS/EPS *(opcional / tentativo)*
- Consulta **indicadores y reportes** (KPIs).
- Provee las directrices de triage y el texto de consentimiento.

---

## 4. Flujos principales

### Flujo A — Captura del caso (paciente)
1. El paciente inicia (por WhatsApp o en la plataforma) y acepta el consentimiento (queda registrado).
2. Responde el **cuestionario cerrado de síntomas** y selecciona su **nivel de urgencia percibida**.
3. Opcionalmente adjunta una foto.
4. El sistema evalúa banderas rojas:
   - **Con bandera roja** → muestra aviso de acudir a urgencias/123 y crea el caso con **prioridad máxima**.
   - **Sin bandera roja** → crea el caso y lo coloca en la cola según la urgencia percibida.

### Flujo B — Triage (enfermera)
1. El caso entra a la **cola priorizada** y dispara **notificación** a las enfermeras (alerta diferenciada si es prioridad máxima).
2. La enfermera abre el caso, revisa síntomas/urgencia/foto.
3. **Confirma el nivel de triage oficial.**
4. Decide: **agendar** (Flujo C) o **derivar a presencial/urgencias**.

### Flujo C — Agendamiento
1. La enfermera agenda con un médico general.
2. **Regla de asignación:** por defecto, el sistema propone/asigna el **médico general disponible en el horario más temprano posible**, de modo que la agenda se llene progresivamente y el médico se ocupe durante todo su turno. La enfermera puede **elegir el médico de su preferencia** entre los disponibles.
3. **Orden de agendamiento automático:** cuando varios casos compiten por cupos, el orden es **(1) por nivel de triage** (más grave primero) y **(2) a igual nivel, por orden de solicitud** (quien pidió antes).
4. **Si NO hay médico disponible:** el caso queda en **espera priorizada** (no se pierde) y se agenda automáticamente apenas haya disponibilidad, respetando el orden del punto 3.
5. El sistema reserva el cupo y **notifica al paciente** (WhatsApp + plataforma) y **al médico**.
6. El paciente puede **reagendar o cancelar** una cita asignada (incluida la asignada automáticamente) **hasta con 3 días de anticipación como máximo**; dentro de ese margen ya no puede modificarla.

### Flujo D — Bolsa de médicos de disponibilidad
1. El médico se inscribe y carga documentos; el administrador **verifica** y lo admite.
2. El médico **publica franjas de disponibilidad**.
3. Cuando una cita se **cancela**, el médico **no está disponible**, o hay un **hueco** de agenda, el sistema toma un médico de la bolsa (el disponible más temprano) para **no perder la atención** y **reasigna** el paciente.
4. Se **notifica** la reasignación al paciente y al médico; la reasignación queda registrada.

### Flujo E — Notificaciones y escalamiento
1. Canales: **WhatsApp y plataforma**.
2. La prioridad de la notificación depende del nivel (máxima prioridad = alerta destacada e inmediata).
3. Si ningún responsable atiende un caso en el tiempo configurado, el sistema **escala** (reenvía/aumenta prioridad/notifica a más destinatarios).

---

## 5. Reglas de negocio (explícitas)

- R1. Ningún caso con bandera roja puede quedar en cola rutinaria sin alerta de prioridad máxima.
- R2. La urgencia percibida (paciente) ordena la cola; el triage oficial (enfermera) es el que vale.
- R3. La asignación por defecto es “médico general disponible más temprano”; la enfermera puede sobrescribirla eligiendo otro disponible.
- R4. Solo médicos verificados pueden recibir pacientes de la bolsa.
- R5. Toda cita cancelada, ausencia o hueco debe intentar cubrirse con la bolsa antes de perderse.
- R6. Toda acción relevante (clasificación, agendamiento, reasignación, aceptación de consentimiento) queda **registrada con usuario, fecha y hora** (trazabilidad).
- R7. La plataforma nunca inicia ni aloja la consulta; solo agenda y notifica.
- R8. El orden de agendamiento automático es: primero por nivel de triage, y a igual nivel, por orden de solicitud.
- R9. Si no hay médico disponible, el caso entra en espera priorizada y se agenda automáticamente al liberarse disponibilidad; nunca se descarta por falta de cupo.
- R10. El paciente puede reagendar o cancelar hasta con 3 días de anticipación máximo; dentro de ese margen la cita queda fija.
- R11. La contraseña inicial del paciente es su número de documento y el cambio es obligatorio en el primer ingreso.
- R12. Horario de operación provisional: 7:00 a.m. – 7:00 p.m. (pendiente confirmar si la IPS maneja horario nocturno). Fuera de ese horario, definir el comportamiento de captura y notificación.

---

## 6. Estados

- **Caso:** `recibido` → `en_cola` → `en_revision` → `clasificado` → (`agendado` | `derivado_presencial` | `descartado`).
- **Cita:** `programada` → `confirmada` → (`atendida` | `cancelada` | `reasignada` | `no_asistio`).
- **Disponibilidad:** `publicada` → `ocupada` → `vencida`.
- **Médico (bolsa):** `inscrito` → `en_verificacion` → (`verificado` | `rechazado`).

---

## 7. Modelo de datos (alto nivel; el detalle va en la fase de base de datos)

- **Paciente:** identificación, nombre, celular, fecha de nacimiento.
- **Caso de urgencia:** paciente, canal (WhatsApp/plataforma), síntomas seleccionados, urgencia percibida, bandera roja (sí/no), foto (opcional), consentimiento (versión + fecha/hora), estado, nivel de triage oficial, enfermera responsable, marcas de tiempo.
- **Enfermera:** nombre, tipo (remota/presencial).
- **Médico:** nombre, registro profesional, documentos, estado de verificación, pertenece a bolsa (sí/no).
- **Disponibilidad:** médico, fecha, hora inicio, hora fin, estado.
- **Cita:** caso, paciente, médico, fecha/hora, tipo, estado, reasignada_desde (si aplica).
- **Notificación:** destinatario, canal, tipo, prioridad, estado, marcas de tiempo.
- **Registro de consentimiento:** paciente, versión del texto, fecha/hora de aceptación.
- **Usuario y rol:** credenciales de acceso y rol (paciente, enfermera, médico, administrador, institucional).

---

## 8. Indicadores (KPIs)

**Para la IPS/EPS:**
- Oportunidad: tiempo desde recepción del caso hasta la cita.
- Tiempo de respuesta de triage (recepción → clasificación).
- Citas recuperadas: huecos/cancelaciones cubiertos por la bolsa.
- Volumen por nivel de triage.
- % de casos derivados a presencial.
- Tasa de ausentismo y de reasignación.

**Para los médicos:**
- Pacientes atendidos.
- Ocupación de agenda (horas disponibles vs. ocupadas).
- Citas recibidas desde la bolsa.

**Operación:**
- Tiempo de respuesta de las enfermeras.
- Número de escalamientos.
- Notificaciones enviadas/entregadas.

> Objetivo: entregar la mayor cantidad posible de indicadores útiles a médicos e IPS/EPS.

---

## 9. Alcance del MVP

Construir, en este orden lógico (lógica → base de datos → MVP):
1. Captura del caso (cuestionario + urgencia percibida + consentimiento registrado + foto opcional).
2. Cola priorizada + módulo de enfermería con notificaciones (WhatsApp + plataforma).
3. Clasificación oficial por la enfermera.
4. Agendamiento con médico general (regla “más temprano disponible” + elección manual).
5. Bolsa de disponibilidad + reasignación por cancelación/ausencia/hueco.
6. Panel de KPIs básico.

**Fuera del MVP:** teleconsulta/atención, historia clínica, fórmulas/incapacidades, integración con sistemas de la IPS, especialidades distintas a medicina general.

---

## 10. Página principal (landing) y mapa de pantallas

### 10.1 Página principal (pública)
Debe contener:
- **Inscripción de paciente**: formulario con datos personales para operación y contacto (incluye celular para WhatsApp).
- **Inscripción como médico externo**: registro + carga de documentos de verificación + carga de agenda de disponibilidad.
- **Información de la plataforma**: qué hace y sus funciones, de forma corta y clara.
- **Ingreso (login) de pacientes/público**: lleva al agendamiento, al estado de sus citas o a actualizar sus datos.
- **Ingreso (login) de personal interno**: enfermeras de triage, médicos y administradores (agenda médica y parámetros). **Debe estar visualmente separado del acceso de pacientes.**
- **Número de contacto por WhatsApp**: para agendar, cancelar, reagendar y conocer detalles de la agenda médica.
- **Aviso fijo de urgencias vitales**: mensaje visible permanente — "Si es una emergencia que pone en riesgo la vida, llame al 123 o acuda a urgencias presenciales."
- **Aviso de consentimiento y tratamiento de datos**: política de privacidad / habeas data; se acepta con clic registrado.
- **Identificación de la IPS/EPS**: nombre y logo; indicar que el servicio de salud lo presta esa institución (refuerza el encuadre legal: el operador solo administra la tecnología).
- **Preguntas frecuentes (FAQ)**: cómo funciona, qué cubre (solo urgencias de medicina general), horario de atención.
- **Recuperación de contraseña**: "¿Olvidó su contraseña?" (relevante porque la inicial es el documento y luego cambia).

### 10.2 Pantallas por rol
- **Paciente**: reportar urgencia (cuestionario + urgencia percibida + foto opcional); mis citas (ver/reagendar/cancelar con la regla de 3 días); mis datos; cambio de contraseña obligatorio en el primer ingreso.
- **Médico externo**: inscripción + carga de documentos; gestión de disponibilidad (publicar/editar franjas); mi agenda / pacientes asignados.
- **Enfermera de triage**: cola priorizada de casos; detalle del caso; clasificar triage; agendar/derivar.
- **Administrador**: verificación de médicos; gestión de usuarios y permisos; parámetros (niveles de triage, horarios, textos de notificación); reportes/KPIs.
- **Institucional (IPS/EPS)** *(opcional)*: panel de indicadores.

### 10.3 Consideraciones transversales
- **Dos puertas de acceso separadas**: una para pacientes/público y otra para personal interno; no deben mezclarse visualmente.
- **Accesibilidad**: buena parte de los pacientes serán adultos mayores → textos grandes, lenguaje simple, flujos de pocos pasos.

---

## 11. Operación horaria

- Horario provisional de operación: **7:00 a.m. – 7:00 p.m.**
- Pendiente confirmar con la IPS si maneja **horario nocturno**.
- Definir el comportamiento **fuera de horario**: si se permite dejar el caso registrado para ser atendido al abrir, y qué notificación recibe el paciente (incluyendo el recordatorio del 123 para urgencias vitales).

---

## 12. Glosario

- **Triage asincrónico:** clasificación de urgencia que no ocurre en tiempo real presencial, sino a través de la plataforma.
- **Urgencia percibida:** nivel que reporta el paciente; prioriza la cola, no es oficial.
- **Bandera roja:** señal de posible urgencia vital que obliga a aviso inmediato y prioridad máxima.
- **Bolsa de disponibilidad:** conjunto de médicos verificados que publican franjas para recibir pacientes y cubrir huecos.
- **Reasignación:** mover un paciente a otro médico (de la bolsa) ante cancelación, ausencia o hueco.
