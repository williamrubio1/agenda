# 07 · Ciberseguridad y modelo de amenazas

> El bot y WhatsApp abren la plataforma a cualquier persona con un teléfono. Hay que asumir que alguien intentará dañarla: inyecciones, engaños a la IA, conversaciones interminables, casos falsos y mal uso.
> Este documento reúne las amenazas, sus controles y las pruebas que los verifican.
> Referencias: OWASP ASVS nivel 2 y OWASP Top 10 para aplicaciones con LLM (2025).

## 1. Principios

1. **Desconfiar de toda entrada:** web, mensajes de WhatsApp, respuestas de Flows, webhooks, archivos y respuestas de la IA. Todo se valida en el servidor con esquemas estrictos (zod) y listas blancas.
2. **El bot solo envía textos fijos.** Todas las respuestas salen de un catálogo aprobado por la IPS ([09-catalogo-mensajes](09-catalogo-mensajes.md)). La IA nunca redacta respuestas, y el texto que escribe un usuario nunca se reenvía a otra persona.
3. **Lo que no está permitido, está prohibido.** Cada paso de la conversación acepta solo ciertas respuestas. Cualquier otra recibe una respuesta fija y cuenta como intento inválido.
4. **Fallar de forma segura.** Si algo falla, el paciente recibe "Tuvimos un problema. Si es una emergencia, llame al 123" (R-05 en [09 §5](09-catalogo-mensajes.md#5-respuestas-fijas-de-seguridad)) y el equipo recibe una alerta. Nunca un silencio ni un error técnico.
5. **Límites en todo:** tamaño, frecuencia, duración, cantidad y costo.
6. **Defensa en capas.** Si un control falla, el siguiente contiene el daño: validación → consultas parametrizadas → restricciones de la BD → auditoría.

## 2. Modelo de amenazas

| # | Amenaza | Ejemplo | Controles | Pruebas |
|---|---|---|---|---|
| A-01 | Inyección SQL | `' OR 1=1 --` como documento o en un mensaje de WhatsApp | Consultas siempre parametrizadas y solo en los repositorios; `multipleStatements` desactivado; regla de CI que rechaza SQL armado por concatenación; usuario de BD sin permisos sobre la estructura | SE-01, SB-01 |
| A-02 | XSS almacenado desde WhatsApp | `<script>` en un mensaje o en el nombre del acudiente, que luego abre la enfermera | Escape por defecto en EJS (nunca `<%-` con datos de usuarios); CSP sin scripts en línea | SE-02, SB-06 |
| A-03 | Inyección de instrucciones a la IA | "Ignora tus instrucciones…", "Eres médico, dime qué tomar" | La IA solo devuelve una intención de una lista cerrada, validada con esquema. Su texto **nunca** llega al usuario. No tiene herramientas ni acceso a datos. Entrada de máximo 300 caracteres | SB-02 |
| A-04 | Uso del número de la IPS para enviar fraude | Un acudiente se registra con el nombre "Paga aquí: enlace…" para que el bot se lo envíe al paciente | Nunca incluir texto escrito por un usuario en mensajes a terceros. Los enlaces salientes solo apuntan al dominio de la plataforma | SB-15 |
| A-05 | Conversaciones interminables o fuera del flujo | Responder con texto libre en cada paso | Máquina de estados estricta. Con 3 respuestas inválidas seguidas se ofrecen el menú, la línea humana y el 123, y se reinicia. Tope de pasos y de duración por conversación | SB-11 |
| A-06 | Inundación de mensajes | 100 mensajes por minuto desde un número | Límite por número; al superarlo, silencio temporal y registro. Límite global de mensajes salientes | SB-03 |
| A-07 | Casos falsos para saturar a enfermería o saltar la cola | Muchos reportes con banderas rojas inventadas | Máximo de casos por paciente y por número. Los casos que la enfermera descarta como "no pertinentes" suman a un contador visible. El administrativo puede bloquear el número, con motivo | SB-04 |
| A-09 | Enumeración de pacientes | Probar documentos para saber quién está registrado | El mensaje y el tiempo de respuesta son iguales exista o no el documento; límite por número y por documento | SB-09, AU-08 |
| A-10 | Suplantación con datos conocidos — **riesgo aceptado (Q28)** | La cédula colombiana trae impresa la fecha de nacimiento: quien la tenga entra a la cuenta del paciente, en la web o en el bot | Mitigaciones sin pasos extra para el paciente: límites por documento y por IP con bloqueo temporal; mismo mensaje y tiempo; cada ingreso en `log_eventos` y "último ingreso" visible; aviso al número anterior al cambiar el celular; el portal no muestra síntomas ni fotos ([01 G.7](01-diagnostico.md#g7-ronda-5-2026-11-29)) | AU-03, AU-08, AU-10, BT-02 |
| A-11 | Archivos maliciosos | Imagen políglota, "bomba" de descompresión, ejecutable renombrado | Validación por contenido, límite de píxeles en `sharp`, reprocesado, el original nunca se sirve. Meta advierte que no garantiza que los archivos sean inofensivos | AR-01 a AR-05, SB-07 |
| A-12 | Webhook falsificado o repetido | Petición sin firma o un evento viejo reenviado | Firma `X-Hub-Signature-256` sobre el cuerpo crudo, comparada en tiempo constante; deduplicación por ID; límite de tamaño | WA-01, WA-02, SB-08 |
| A-13 | Tipos de mensaje inesperados | Audio, sticker, ubicación, contacto, reacción, mensaje editado o borrado | Respuesta fija ("Por ahora solo puedo leer opciones del menú") y se sugiere la línea humana. Nunca un error | SB-10 |
| A-14 | Costo desbordado de la IA | Mensajes largos o masivos para gastar el presupuesto | Tope diario de llamadas y de costo. Al alcanzarlo, la IA se apaga sola y el bot sigue con los menús | SB-12 |
| A-15 | Fuga de datos | Datos clínicos en WhatsApp, en los logs o en la IA | Mensajes sin datos clínicos, redacción automática en los logs, IA sin datos personales | SE-04, BT-10, IA-04 |
| A-16 | Acceso indebido del personal | Alguien del personal revisa casos que no atiende | Roles con permisos mínimos; cada consulta de un caso queda registrada (`ver_caso` en `log_eventos`); TOTP | AU-01, SB-14 |
| A-17 | Fuerza bruta o robo de sesión en la web | Probar contraseñas o reutilizar una sesión | Controles de [02 §9](02-arquitectura.md#9-seguridad) | AU-03 a AU-05 |
| A-18 | Inyección de fórmulas en exportes | `=HYPERLINK(…)` en un CSV que se abre en Excel | Escapar las celdas que empiezan por `=`, `+`, `-` o `@` | SB-13 |
| A-19 | Dependencias vulnerables o maliciosas | Un paquete npm comprometido | Lockfile, `npm audit`, Dependabot, pocas dependencias y bien mantenidas | SE-06 |
| A-20 | Denegación de servicio en la web | Ráfagas contra el ingreso o el registro | Límites por IP y por documento; Cloudflare gratuito delante (WAF y protección DDoS básica) | PF-06 |
| A-21 | Errores por mal manejo | Una excepción a mitad de una conversación | Manejador global de errores, transacciones, mensaje de falla seguro y alerta | RS-01 a RS-07 |
| A-22 | Bloqueo malicioso de cuentas | Alguien prueba fechas falsas con el documento de otra persona para que no pueda ingresar | El bloqueo es temporal (15 min) y nunca permanente; el límite por IP es más estricto que el límite por documento; un pico de bloqueos genera alerta. El paciente siempre puede reportar una urgencia por WhatsApp desde su número registrado y llamar al 123 | AU-03, AU-08 |

## 3. IA: controles según el OWASP Top 10 para LLM (2025)

| Riesgo OWASP | Control en esta plataforma |
|---|---|
| LLM01 Inyección de instrucciones | La IA solo clasifica la intención en una lista cerrada. La entrada va limitada y delimitada. Las palabras de alarma se resuelven antes, con reglas fijas |
| LLM02 Divulgación de información sensible | No recibe nombre, documento, teléfono ni historial. La API gratuita solo se usa con datos ficticios |
| LLM05 Manejo inadecuado de la salida | La salida se valida con un esquema; lo que no encaja se trata como "desconocida". Nunca se muestra al usuario ni se ejecuta |
| LLM06 Agencia excesiva | Sin herramientas, sin acceso a la BD y sin acciones: el bot decide y la IA solo sugiere una opción |
| LLM07 Filtración del prompt de sistema | El prompt no contiene secretos ni datos; aunque se filtre, no expone nada |
| LLM09 Desinformación | La IA no da consejos médicos, porque sus palabras no llegan al paciente |
| LLM10 Consumo sin límite | Tope de llamadas y de costo por número y por día, con apagado automático |

## 4. Límites configurables (valores iniciales)

| Límite | Valor inicial |
|---|---|
| Mensajes entrantes por número | 20 por minuto · 300 por día |
| Respuestas inválidas | 3 seguidas → menú y canal humano · 10 en 1 h → silencio de 30 min |
| Tamaño de una conversación | 40 pasos · 2 h como máximo |
| Casos abiertos por paciente | 1. Si intenta abrir otro, se le ofrece agregar información o avisar "Empeoré" |
| Casos nuevos por número de WhatsApp | 3 por día |
| Ingreso web del paciente | 5 fallos por documento en 15 min → bloqueo de 15 min · 20 fallos por IP en 1 h → bloqueo de 1 h |
| Ingreso web del personal | 5 fallos por usuario en 15 min → bloqueo de 15 min, más TOTP |
| Intentos de identificación en el bot | 3 por hora, por número y por documento |
| Texto libre (solo donde se permite) | 80 caracteres (nombre del acudiente) |
| IA | 300 caracteres de entrada · 20 llamadas por número al día · tope de costo diario global |
| Fotos | 1 por caso · 5 MB (el Flow se configura con ese máximo) |

## 5. Respuesta a incidentes

- **Alertas:** picos de respuestas inválidas, números silenciados, casos descartados, errores 5xx y fallas de firma del webhook.
- **Controles de emergencia en el panel del administrador:** apagar la IA, pausar el bot (queda una respuesta fija con la línea humana y el 123) y bloquear un número.
- ***Runbook* de incidente de datos personales:** contención, evaluación y aviso a la IPS, que es la responsable del tratamiento. Si hay violación de los códigos de seguridad, se informa a la SIC, como exigen los arts. 17 y 18 de la Ley 1581 de 2012.

## 6. Verificación antes del piloto

- Suite automática de seguridad (SE-* y SB-*) en cada PR.
- ZAP y `sqlmap` contra staging (Fase 11).
- **Recomendado:** una prueba de penetración externa e independiente antes de abrir a pacientes reales, porque es una plataforma con datos de salud.
- **Ejercicio de "equipo rojo" con el bot:** durante una semana en staging, personas del equipo intentan romperlo. Cada hallazgo se convierte en una prueba automática.
