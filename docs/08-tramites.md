# 08 · Trámites con terceros (planificación)

> **Estado: planificado, sin ejecutar** (decisión del 2026-11-29). Ningún trámite se inicia sin tu autorización explícita. Mientras tanto, cada fase avanza con el sustituto indicado, de modo que la construcción no se detiene.
> Los textos que estos trámites necesitan (plantillas, Flow, conversaciones y respuestas) están en borrador en [09-catalogo-mensajes](09-catalogo-mensajes.md).

## 1. Resumen y ruta crítica

| # | Trámite | Responsable | Necesario para | Sustituto mientras tanto | Estado |
|---|---|---|---|---|---|
| T-01 | Portafolio empresarial y verificación del negocio en Meta | IPS + SOLUCTIA | Fase 7 (envíos reales) | Simulador de Meta | Planificado |
| T-02 | Número de WhatsApp dedicado (distinto del de LegalMédica) | IPS + SOLUCTIA | Fase 7 | Simulador de Meta | Planificado |
| T-03 | Plantillas de WhatsApp ([09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)) | SOLUCTIA redacta · IPS aprueba textos · Meta aprueba | Fases 7 y 8 | Catálogo en borrador + simulador | Planificado |
| T-04 | Flow de triage con su endpoint cifrado ([09 §3](09-catalogo-mensajes.md#3-flow-de-triage)) | SOLUCTIA | Fase 8 | Respuestas del Flow fabricadas por el simulador + respaldo por listas | Planificado |
| T-05 | Protocolo de triage remoto (§3) | Líder médico de la IPS | Fases 3–5 y 8; **obligatorio antes del piloto** | Catálogo de ejemplo con datos ficticios, marcado "no válido para pacientes" | Planificado |
| T-06 | Textos legales: consentimiento, política de tratamiento y contrato de transmisión (§4) | Jurídica de la IPS + SOLUCTIA | Fase 2 (borrador) y piloto (definitivo) | Texto "versión 0 — borrador no válido" | Planificado |
| T-07 | Validación de la medida pedagógica (Q22) | Jurídica de la IPS | Fase 6 | Medida desactivada (valor por defecto) | Planificado |
| T-08 | Video educativo y cuestionario por inasistencia | IPS | Fase 6 | Video y preguntas de ejemplo | Planificado |
| T-09 | Habilitación de la IPS para el triage remoto (telesalud) | IPS | Antes del piloto | No bloquea la construcción | Planificado |
| T-10 | Datos de la institución: nombre, logo, línea telefónica, sedes, horarios, festivos y personal inicial (§5) | IPS | Fases 2, 3 y 10 | Datos ficticios | Planificado |
| T-11 | Proveedor de IA con contrato de tratamiento de datos | SOLUCTIA | Fase 8, solo si se activa la IA | Proveedor `ninguno` | Planificado |
| T-12 | Prueba de penetración externa | SOLUCTIA contrata | Fase 11 | ZAP y `sqlmap` propios | Planificado |
| T-13 | Hostinger: app y BD de staging; después, la del prototipo | SOLUCTIA (recurso propio) | Fase 0 y Fase 11 | Docker local | Se ejecuta con la Fase 0 |

**Ruta crítica.** Lo más lento es Meta (T-01 → T-02 → T-03 y T-04), porque depende de documentos de la IPS y de revisiones de Meta. Le sigue el protocolo clínico (T-05). Cuando autorices, conviene arrancar en paralelo T-01, T-05, T-06 y T-10.

## 2. Meta y WhatsApp (T-01 a T-04)

### 2.1 Puntos abiertos, a decidir antes de ejecutar

| Punto | Recomendación | Motivo |
|---|---|---|
| ¿En qué portafolio empresarial queda el número? | En el de la **IPS**, con SOLUCTIA como socio con acceso a la cuenta de WhatsApp Business | La IPS es la responsable del tratamiento y el nombre visible es el suyo. Si la relación termina, el número y su historial siguen siendo de la IPS |
| Nombre visible | El nombre de la IPS | Meta lo revisa contra la marca del negocio verificado |
| Línea | Una línea nueva, sin WhatsApp activo, distinta de la de LegalMédica | Se separa la reputación de los números |
| Pago de conversaciones | Tarjeta del titular del portafolio | Las plantillas tienen costo por mensaje entregado |
| ¿Un número para staging y otro para el prototipo? | Sí. En staging, el número de prueba que Meta da a cada app, para no gastar la reputación del número real | Las pruebas de equipo rojo (Fase 8) no deben afectar al número de los pacientes |

### 2.2 Pasos, para ejecutar después

1. **Verificación del negocio** (T-01): documentos de la IPS (RUT, certificado de existencia y representación legal), dominio o sitio web con su nombre y datos de contacto.
2. **App en Meta for Developers** (tipo empresa) con el producto WhatsApp, vinculada a la cuenta de WhatsApp Business del portafolio.
3. **Número** (T-02): alta, nombre visible, verificación por SMS o llamada y PIN de verificación en dos pasos.
4. **Credenciales:** usuario del sistema con token permanente (permisos de mensajería y de gestión de WhatsApp Business). El token y el *app secret* van a las variables de entorno de hPanel, nunca al repositorio.
5. **Webhook:** `https://<dominio>/whatsapp/webhook`, con token de verificación y suscripción a mensajes. La firma `X-Hub-Signature-256` se valida con el *app secret* (A-12).
6. **Plantillas** (T-03): se envían las de [09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp), en español y categoría utilidad, con los ejemplos de variables que Meta exige.
7. **Flow** (T-04):
   - se crea con el JSON de [09 §3](09-catalogo-mensajes.md#3-flow-de-triage) y se configura el *endpoint* de datos, que carga síntomas y sedes desde la BD;
   - se genera un par de claves: la pública se sube a Meta y la privada va a `.env`;
   - se prueba en la vista previa y se publica.
8. **Pruebas reales:** primero en staging con los teléfonos del equipo; después, el número del prototipo.

### 2.3 Riesgos y controles

- **Calidad del número** (lección de LegalMédica): sin envíos masivos; el paciente escribe primero; las plantillas son solo transaccionales.
- **Recategorización:** Meta puede pasar una plantilla de utilidad a marketing, lo que cambia su costo y sus reglas. Por eso los textos no llevan promociones ni invitaciones abiertas.
- **Flow con *endpoint*:** si el *endpoint* falla, el Flow no carga. El bot pasa al respaldo por listas (BT-05).
- **Cambios en un texto aprobado:** exigen una nueva revisión de Meta. El panel solo **elige** entre plantillas aprobadas (F-05).

## 3. Protocolo de triage remoto (T-05, líder médico)

Se entrega en una hoja de cálculo con formato fijo, que se convierte en semilla versionada (`db/semillas/`):

1. Catálogo de síntomas: texto corto (máximo 30 caracteres, para que quepa en una casilla del Flow), categoría, orden y si es **bandera roja**.
2. Rangos de tiempo de evolución (borrador: menos de 1 h · 1–6 h · 6–24 h · 1–3 días · más de 3 días).
3. Etiquetas en lenguaje simple para la urgencia percibida (borrador en [09 §6](09-catalogo-mensajes.md#6-textos-que-entrega-o-aprueba-la-ips)).
4. Tiempos máximos por nivel: sin tomar, sin clasificar y sin agendar.
5. Confirmación de `niveles_solo_derivacion` (I y II por defecto).
6. Regla "ante la duda, presencial", redactada para la enfermera.
7. Palabras de alarma que el bot resuelve con el aviso 123 sin consultar a la IA ([06 §8](06-bot-whatsapp.md#8-ia-adaptador-opcional-q17)).
8. Guion de 30 casos simulados con el nivel esperado, para la prueba de aceptación con enfermeras.

## 4. Jurídica (T-06, T-07)

- **Consentimiento y política de tratamiento de datos.** Deben mencionar:
  - WhatsApp (Meta) como canal;
  - el proveedor de IA, si se activa;
  - la retención de fotos (90 días después del cierre del caso);
  - los derechos de consulta, corrección y supresión.
- **Contrato de transmisión de datos:** la IPS es responsable y SOLUCTIA, encargado.
- **Riesgo aceptado de Q28:** presentar a la IPS el acceso con documento + fecha de nacimiento y sus mitigaciones ([01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29)). Como responsable del tratamiento, la IPS debe conocerlo y aceptarlo.
- **Transferencia internacional:** dónde están los servidores de Hostinger y de Meta.
- **Medida pedagógica por inasistencia** (Q22): validación por escrito; sin multas.

## 5. IPS: operación y contenidos (T-08 a T-10)

- Nombre, logo, NIT, dirección y línea telefónica de la institución (van en `parametros`).
- Sedes: nombre, dirección, ciudad, teléfono e indicaciones de llegada; horario de citas por sede; festivos y cierres.
- Personal inicial: enfermeras, administrativos por sede, médicos de planta.
- Video educativo y cuestionario (3 a 5 preguntas, con puntaje mínimo).
- Aprobación de los textos de [09](09-catalogo-mensajes.md) y de las preguntas frecuentes.
- Confirmación de que la habilitación cubre el triage remoto (Res. 2654 y 3100 de 2019).

## 6. Otros

- **Proveedor de IA** (T-11), solo si se activa: contrato de tratamiento de datos, sin uso para entrenamiento, tope de costo, informado en el consentimiento. Nunca con pacientes reales antes de eso.
- **Prueba de penetración** (T-12): alcance web, bot y webhook, en staging, antes del piloto.
- **Hostinger** (T-13): subdominio `staging.`, app Node desde la rama `main`, BD, variables de entorno, cron del tick y monitor externo. Es un recurso propio y se configura al ejecutar la Fase 0.

## 7. Cómo se autoriza

Cada trámite pasa de "Planificado" a "Autorizado" solo con tu instrucción. Se registra la fecha en la tabla del §1 y, al terminar, se marca "Hecho" con la evidencia (por ejemplo, el ID de la plantilla aprobada).
