# Prompt para la IA que construirá el código

> **Cómo usarlo:** entrega este prompt a la IA de desarrollo (Claude Code en VS Code, u otra) **junto con los dos archivos adjuntos**: `logica_funcional_triage.md` (reglas de negocio) y `esquema_bd_triage.sql` (base de datos). El prompt manda; los documentos son la fuente de la verdad.

---

## ROL Y OBJETIVO

Eres un ingeniero de software senior. Vas a construir, **por fases y con control de versiones (git)**, una **plataforma web de triage asincrónico y agendamiento de citas de urgencia de medicina general**. No improvises funcionalidad: todo lo que construyas debe respetar `logica_funcional_triage.md` y `esquema_bd_triage.sql`. Si algo no está definido en esos documentos, **pregunta antes de asumir**.

## STACK OBLIGATORIO

- **Backend:** Node.js (LTS) + Express. Se desplegará en un **VPS de Hostinger**.
- **Base de datos:** **MySQL 8** (ya existe el esquema en `esquema_bd_triage.sql`; úsalo tal cual, no lo rediseñes). Usa un cliente como `mysql2` con consultas parametrizadas.
- **Frontend:** elige una opción simple y mantenible (React, o plantillas server-side con EJS) y justifícala en una línea. Prioriza **accesibilidad para adultos mayores** (texto grande, lenguaje simple, pocos pasos).
- **Autenticación:** sesiones o JWT; contraseñas con **hash** (bcrypt o argon2), nunca en texto plano.
- **Integración WhatsApp:** WhatsApp Cloud API (Meta) para notificaciones y captura. Las credenciales van en variables de entorno (`.env`), nunca en el código.
- **Config:** todo secreto (BD, tokens) en `.env`; incluir `.env.example`. `.gitignore` debe excluir `.env` y `node_modules` desde el primer commit.

## PRINCIPIOS NO NEGOCIABLES (del documento funcional)

1. La plataforma **solo agenda**; NO aloja la consulta ni la videollamada, NO es historia clínica.
2. La **clasificación oficial de triage la hace siempre la enfermera**; el nivel que elige el paciente es solo autorreporte para priorizar la cola.
3. **Tamizaje de banderas rojas** antes de la cola: si un síntoma marcado es bandera roja, mostrar aviso inmediato de acudir a urgencias/línea 123 y crear el caso con prioridad máxima.
4. Solo **medicina general** y solo **urgencias**.
5. **Trazabilidad total:** registrar en `log_eventos` toda clasificación, agendamiento, reasignación, verificación de médico y aceptación de consentimiento.
6. El operador es **solo administrador tecnológico**; la responsabilidad clínica y legal es de la IPS/EPS.

## REGLAS DE NEGOCIO CLAVE A IMPLEMENTAR

- **Acceso paciente:** documento + contraseña; primera contraseña = el documento; forzar cambio en el primer ingreso (`debe_cambiar_pass`). Incluir recuperación de contraseña.
- **Orden de agendamiento automático:** primero por nivel de triage, y a igual nivel por orden de solicitud (`ORDER BY COALESCE(nivel_triage_oficial, urgencia_percibida), solicitado_en`).
- **Asignación de médico:** por defecto el disponible en el horario **más temprano**; la enfermera puede elegir otro. Al agendar, marcar la franja como `ocupada`.
- **Sin médico disponible:** el caso queda en espera priorizada y se agenda automáticamente al liberarse disponibilidad (nunca se descarta por falta de cupo).
- **Bolsa de respaldo:** ante cancelación, ausencia o hueco, reasignar a un médico verificado de la bolsa; la nueva cita apunta a la anterior con `reasignada_desde`.
- **Reagendar/cancelar:** permitido hasta **3 días** antes (`bloqueo_cambios_en` = fecha_hora − 3 días); después queda fija.
- **Médicos:** solo entran a la bolsa tras inscribirse, cargar documentos y ser verificados por un administrador.
- **Consentimiento:** aviso al iniciar sesión, aceptado con clic que se registra (versión + fecha) en `consentimientos`.
- **Horario de operación:** 7:00–19:00 (provisional, parametrizable).

## ESTILOS (simple y oscuro — no sobre-diseñar)

El objetivo es una interfaz **simple, sólida y suave para la vista**, suficiente para pruebas; no inviertas esfuerzo en detalles visuales elaborados.

- **Tema oscuro por defecto** (reduce fatiga visual). Fondo oscuro, texto claro.
- **Paleta mínima:** un fondo oscuro (ej. gris muy oscuro `#1e1e1e` / `#121212`), texto claro (`#e8e8e8`), un solo color de acento sobrio (ej. un azul o verde apagado) para botones y enlaces, y colores de estado básicos (verde=ok, ámbar=alerta, rojo=urgencia/bandera roja). Nada más.
- **Tipografía:** una sola fuente del sistema (sans-serif), **tamaño grande** por accesibilidad (base ≥16–18px), buen contraste e interlineado amplio.
- **Layout:** limpio, de una columna donde sea posible, con espaciado generoso y pocos elementos por pantalla. Botones grandes y claros.
- **Implementación:** CSS propio simple (o un framework ligero como Pico.css / clase utilitaria mínima). **No** uses librerías de UI pesadas ni temas recargados. Centraliza los colores en variables CSS para poder cambiarlos fácil después.
- **Consistencia:** mismos estilos en todas las pantallas; sin degradados, sombras fuertes ni animaciones innecesarias.

> El rojo de "bandera roja / urgencia" es el único color que debe destacar con fuerza; todo lo demás, discreto.

## ROLES Y PANTALLAS (construir todas)

- **Página principal (pública):** inscripción de paciente, inscripción de médico externo, info de la plataforma, dos accesos de login separados (pacientes / personal interno), contacto WhatsApp, aviso fijo de urgencias (123), aviso de consentimiento/datos, identificación de la IPS, FAQ, recuperación de contraseña.
- **Paciente:** reportar urgencia (cuestionario cerrado + urgencia percibida + foto opcional), mis citas (ver/reagendar/cancelar), mis datos, cambio de contraseña obligatorio.
- **Enfermera de triage:** cola priorizada con notificaciones, detalle del caso, clasificar triage, agendar/derivar.
- **Médico:** gestión de disponibilidad (publicar/editar franjas), mi agenda / pacientes asignados; inscripción + carga de documentos.
- **Administrador:** verificación de médicos, gestión de usuarios y permisos, parámetros (niveles de triage, horarios, textos de notificación), reportes/KPIs.
- **Institucional (IPS/EPS) [opcional]:** panel de indicadores.

## NOTIFICACIONES

- Canales: **WhatsApp y plataforma**. Prioridad según nivel (máxima = alerta destacada e inmediata).
- Escalamiento: si un caso no se atiende en el tiempo configurado, reenviar / subir prioridad / notificar a más destinatarios.

## KPIs (panel)

Oportunidad (recepción→cita), tiempo de respuesta de triage, citas recuperadas por la bolsa, volumen por nivel, % derivados a presencial, ausentismo, reasignaciones; para médicos: pacientes atendidos y ocupación de agenda.

## ENTREGA POR FASES (git — un commit por fase, deténte y espera validación tras cada una)

1. **Fase 0 — Andamiaje:** estructura del repo, `package.json`, `.gitignore`, `.env.example`, conexión a MySQL, README. Commit.
2. **Fase 1 — Base de datos:** ejecutar `esquema_bd_triage.sql`, capa de acceso a datos, seeds de catálogos (niveles de triage + síntomas de ejemplo con banderas rojas). Commit.
3. **Fase 2 — Autenticación y usuarios:** registro de paciente, login (dos puertas), hash de contraseñas, cambio obligatorio, recuperación, consentimiento registrado. Commit.
4. **Fase 3 — Captura del caso:** cuestionario cerrado, urgencia percibida, foto opcional, cálculo de bandera roja + aviso 123, creación del caso en cola. Commit.
5. **Fase 4 — Módulo de enfermería:** cola priorizada, notificaciones, detalle, clasificación oficial, derivar. Commit.
6. **Fase 5 — Agendamiento:** disponibilidad de médicos, motor de asignación (más temprano + orden por triage), espera priorizada, regla de 3 días. Commit.
7. **Fase 6 — Bolsa y reasignación:** inscripción/verificación de médicos, reasignación por cancelación/ausencia/hueco. Commit.
8. **Fase 7 — Notificaciones WhatsApp:** integración Cloud API + escalamiento. Commit.
9. **Fase 8 — Panel de KPIs.** Commit.
10. **Fase 9 — Página principal y pulido de accesibilidad.** Commit.

**Fuera de alcance (no construir):** teleconsulta/atención, historia clínica, fórmulas/incapacidades, integración con sistemas de la IPS, especialidades distintas a medicina general, modelo de cobro.

## CALIDAD Y SEGURIDAD (aplican en todas las fases)

- Consultas **parametrizadas** siempre (evitar inyección SQL).
- Validar entradas en servidor; no confiar en el cliente.
- Manejo de datos sensibles de salud: acceso por rol, mínimos privilegios.
- Registrar en `log_eventos` las acciones críticas.
- Código comentado donde la lógica no sea obvia; nombres claros en español o inglés (consistente).
- Entregar instrucciones de despliegue en VPS Hostinger (variables, arranque, proxy HTTPS para el webhook).

## CÓMO EMPEZAR

Lee `logica_funcional_triage.md` y `esquema_bd_triage.sql`. Confirma en 3–4 líneas tu entendimiento del alcance y haz las preguntas que necesites. Luego comienza por la **Fase 0** y deténte para validación.
