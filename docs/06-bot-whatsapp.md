# 06 · Bot de WhatsApp y triage remoto

> Decisión del 2026-10-20 (Q6, Q10, Q17): la innovación central es el **triage remoto por WhatsApp**. El paciente reporta desde un menú; la enfermera de triage lo atiende de forma remota desde la plataforma y, si lo considera, agenda una cita prioritaria.

## 1. Principios

1. **El bot es determinista**: menús, botones y formularios. Toda regla clínica (bandera roja, prioridad) usa las mismas funciones del dominio que la web. Por eso es más estable, como pediste.
2. **La IA es opcional y nunca está en la ruta crítica.** Con la IA apagada el bot funciona completo. La IA solo traduce texto libre ("quiero cancelar mi cita") a una opción del menú. **No clasifica, no diagnostica, no aconseja.** Lo exige el principio 1 del documento funcional: la plataforma no clasifica.
3. **Un dominio, dos canales.** La web y el bot llaman a los mismos servicios (`casos.crear`, `citas.checkin`, …). Ninguna regla se duplica.
4. **La enfermera trabaja solo en la plataforma**, nunca desde su WhatsApp personal. Así todo queda registrado (R6) y los datos de salud no salen de la plataforma.
5. **Mínimo de datos de salud en WhatsApp.** Los mensajes salientes no repiten síntomas, nivel ni diagnóstico.
6. **Seguridad ante abuso:** respuestas solo desde un catálogo fijo ([09-catalogo-mensajes](09-catalogo-mensajes.md)), máquina de estados estricta y límites en todo. Ver [07-seguridad](07-seguridad.md).

## 2. Recorrido del paciente

```mermaid
flowchart TD
  A["Paciente escribe al número de la IPS"] --> B{"¿Número registrado?"}
  B -->|Sí| C["Saludo + menú completo"]
  B -->|No| D["Identificación: documento + fecha de nacimiento"]
  D -->|"Datos correctos · ¿Quién reporta?"| C
  D -->|No registrado| R["Enlace al registro en la plataforma o ayuda de la IPS"]
  C --> U["Reportar urgencia"]
  C --> CI["Mis citas: ver · check-in · no podré asistir · reagendar"]
  C --> F["Preguntas frecuentes y horario"]
  U --> K{"¿Consentimiento vigente?"}
  K -->|No| KA["Aviso + botón Acepto (queda registrado)"] --> Q
  K -->|Sí| Q["Formulario de triage (WhatsApp Flow)"]
  Q --> RF{"¿Bandera roja?"}
  RF -->|Sí| RR["Aviso 123 + botón Entendido · prioridad máxima"]
  RF -->|No| RC["Caso en cola · aviso de tiempos"]
  RR --> E["La enfermera lo atiende desde la plataforma"]
  RC --> E
```

## 3. Identificación (Q9, Q28)

| Desde | Cómo se identifica | Acceso |
|---|---|---|
| Número registrado del paciente | Directo | Menú completo |
| Otro número (familiar, cuidador o el mismo paciente con otro teléfono) | Tipo y número de documento + fecha de nacimiento del paciente. Se pregunta "¿Quién reporta?" (paciente, o familiar/cuidador con su nombre) | Menú completo, igual que en la web (Q28) |

Es la misma credencial de la web: el acudiente que conoce los datos del paciente puede reportar por él y gestionar sus citas (Q9). El riesgo de suplantación está aceptado y mitigado ([07 A-10](07-seguridad.md#2-modelo-de-amenazas)): si el paciente cambia su celular, se avisa al número anterior.

Límite: 3 intentos fallidos por número y por documento cada hora. Al superarlo, el bot da la línea de la IPS y el 123.

## 4. Formulario de triage (WhatsApp Flow)

Los WhatsApp Flows son formularios nativos dentro del chat. Permiten:
- **Síntomas con selección múltiple** (casillas), tomados del catálogo aprobado por el líder médico.
- **Tiempo de evolución**: desde cuándo se presenta (menos de 1 h · 1–6 h · 6–24 h · 1–3 días · más de 3 días). Los rangos los valida el líder médico.
- **Urgencia percibida**: opción única y obligatoria.
- **Foto opcional** con el selector de fotos (Flow JSON 4.0 o superior). El selector admite hasta 25 MB, pero se configura con un máximo de 5 MB y 1 foto ([07 §4](07-seguridad.md#4-límites-configurables-valores-iniciales)). Llega por el webhook, se descarga como cualquier archivo de WhatsApp y se reprocesa sin EXIF.
- "¿Quién reporta?", cuando aplica.
- **Sede preferida** (lista desplegable, admite más de 10 sedes) y "¿Aceptas otra sede si hay cita más pronto?". En el respaldo por listas, si hay más de 10 sedes, primero se pregunta la ciudad.

Al terminar, Meta envía la respuesta al webhook (`nfm_reply`). El servidor **valida todo de nuevo**, porque no confía en el cliente, y crea el caso con canal `whatsapp`.

**Respaldo:** si el teléfono no soporta Flows o el formulario falla, el bot hace las mismas preguntas con listas y botones, paso a paso. Una lista admite hasta 10 opciones y los botones hasta 3. Es más lento, pero funciona en cualquier teléfono.

## 5. Bandera roja y fuera de horario

- **Bandera roja:** de inmediato se envía "Si es una emergencia que pone en riesgo la vida, llame al 123 o acuda a urgencias" con el botón **Entendido**, que queda registrado. El caso entra con prioridad máxima y se alerta a enfermería.
- **Fuera del horario de triage:** además se informa a qué hora será revisado el caso (F-01).
- **Botón "Empeoré"** en todo mensaje de espera: repite el tamizaje de banderas rojas, sube el caso a revisión prioritaria y alerta a enfermería. Si el paciente intenta abrir un segundo caso, el bot le ofrece esta opción.

## 6. La enfermera atiende el caso (Q10)

- El caso llega a la **bandeja de triage de la plataforma**, igual que uno web, marcado con su canal.
- **Alertas a la enfermera:** en la plataforma, con sonido para prioridad máxima. Para prioridad máxima, también un aviso a su WhatsApp **sin datos clínicos** (plantilla `alerta_prioridad_maxima`, [09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)).
- **Conversación del caso:** desde el detalle, la enfermera escribe al paciente. El mensaje sale por WhatsApp y la respuesta vuelve al mismo caso (`mensajes_caso`).
  - Dentro de las 24 h siguientes al último mensaje del paciente puede escribir libremente.
  - Después solo puede usar la plantilla aprobada `enfermera_necesita_info` ([09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)).
- La enfermera clasifica y decide:
  - **Agendar una cita prioritaria**, si lo considera, incluso en un cupo liberable (§7).
  - **Derivar a presencial.** Para los niveles configurados en `niveles_solo_derivacion` (por defecto I y II), derivar es la única opción.

## 7. Citas y *check-in* (Q5, Q20)

- **Las citas son presenciales** por ahora (Q21). El mensaje de cita incluye sede, dirección y hora de llegada.
- Desde WhatsApp el paciente puede ver su próxima cita, hacer *check-in*, avisar "No podré asistir" y reagendar. Reagendar sigue la regla de 3 días, configurable.
- **Ventana de *check-in* virtual:** abre 24 h antes y **cierra 3 h antes** de la cita; ambos plazos son configurables.
- **Recordatorios:** uno al abrir la ventana y otro 1 h antes del cierre (plantillas `checkin_apertura` y `checkin_cierre`, [09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)). Al paciente, el *check-in* se le presenta como **"confirmar asistencia"**.
- **Sin *check-in* al cierre, la cita queda *liberable*:**
  - Si llega un caso de **mayor prioridad** de triage y no hay cupos libres, el motor o la enfermera pueden usar ese cupo.
  - Al paciente desplazado se le avisa de inmediato, para que no viaje. Su cita queda cancelada con origen `sistema` y su caso **vuelve a la espera priorizada con su hora de solicitud original**.
  - Si nadie toma el cupo, el paciente aún puede hacer ***check-in* presencial** en la IPS antes de la cita. Lo registra un usuario administrativo (recepción).

## 8. IA: adaptador opcional (Q17)

```text
interpretarTexto(texto) → { intencion: 'reportar' | 'citas' | 'checkin' | 'cancelar' | 'faq' | 'desconocida', confianza }
```

**Funcionamiento**
- El proveedor se elige por configuración: `ninguno` (por defecto), `gratuito` (temporal), `gpt` o `claude`. Cambiarlo no toca el bot.
- Si la confianza es baja, o si la IA falla o tarda más de 3 s, el bot muestra el menú. La conversación nunca se bloquea por la IA.
- **La IA nunca redacta lo que lee el paciente.** Solo elige una opción; el texto siempre sale del catálogo aprobado. Así, aunque alguien la engañe con preguntas capciosas, no puede hacer que el bot diga algo indebido ([07 §3](07-seguridad.md#3-ia-controles-según-el-owasp-top-10-para-llm-2025)).
- Antes de llamar a la IA se buscan **palabras de alarma** (dolor de pecho, no puedo respirar, convulsión…) con reglas fijas. Si aparecen, se responde con el aviso 123 sin consultar a la IA.

**Datos**
- Una API gratuita normalmente no ofrece contrato de tratamiento de datos y puede usar lo que recibe para entrenar. Por eso **la API gratuita se usa solo en pruebas con datos ficticios, nunca con pacientes reales.**
- Con pacientes reales, solo un proveedor con contrato de tratamiento de datos, sin uso para entrenamiento e informado en el consentimiento (Ley 1581: transferencia de datos sensibles).
- A la IA solo se envía el texto libre del mensaje, sin nombre, documento ni teléfono.

## 9. Estado de la conversación

- La tabla `conversaciones_whatsapp` guarda número, paso actual, datos parciales, paciente y expiración. Si la app se reinicia, la conversación no se pierde.
- La máquina de estados es pura (`dominio/conversacion.js`): cada mensaje entrante produce una transición. Todo paso tiene salida a "Menú" y "Cancelar".
- Tras 30 min de inactividad, al volver el bot pregunta: "¿Desea continuar donde quedó?" (R-08 en [09 §5](09-catalogo-mensajes.md#5-respuestas-fijas-de-seguridad)).
- Cada mensaje entrante se procesa una sola vez (ID de Meta en `webhook_eventos`).

## 10. Requisitos con Meta

Se planifican en [08-tramites](08-tramites.md) y se ejecutan solo con tu autorización. Mientras tanto, el bot se construye contra un simulador de Meta.
- Número dedicado para la IPS, **distinto del de LegalMédica**.
- Flow de triage publicado en la cuenta de WhatsApp Business ([09 §3](09-catalogo-mensajes.md#3-flow-de-triage)).
- Plantillas aprobadas, todas de categoría utilidad y sin datos clínicos ([09 §2](09-catalogo-mensajes.md#2-plantillas-de-whatsapp)). No hay plantilla de código de verificación: el acceso no usa códigos (Q28).
- Un bot al que el paciente escribe primero tiene menos riesgo de bajar la calidad del número que los envíos masivos. Es la lección de LegalMédica.

## 11. ¿Es viable el triage remoto? (Q6)

**Sí, con condiciones.** El triage por teléfono o por mensajes a cargo de enfermería ya se usa en otros sistemas de salud. Aquí la virtualidad es solo el canal y la enfermera toma las decisiones: eso es lo que hace segura la propuesta.

Aporta valor en tres frentes:
- atiende a quien no puede desplazarse;
- orienta a quien no sabe qué tan urgente es lo suyo;
- permite llegar a la IPS con la cita ya asignada, en lugar de esperar en sala.

| Condición para que sea seguro | Cómo se cumple |
|---|---|
| Protocolo clínico aprobado | Cuestionario, banderas rojas, rangos de evolución y la regla **"ante la duda, presencial"**, validados por el líder médico |
| Las emergencias nunca esperan | Bandera roja → aviso 123 inmediato, decidido por reglas fijas y no por la IA |
| El paciente puede avisar si empeora | Botón "Empeoré" en todo mensaje de espera |
| La enfermera puede preguntar más | Conversación del caso y solicitud de fotos |
| Nadie queda olvidado | Tiempos máximos por nivel con escalamiento automático |
| Medir que funciona | En la cita presencial, el médico marca si el nivel asignado a distancia fue **adecuado, subestimado o sobrestimado**. Es la evidencia de que el modelo es seguro y la base para ajustarlo (Q25). Para tu propuesta a la IPS, es el dato más convincente |
| Alternativas para quien no usa WhatsApp | Web, línea telefónica de la IPS y atención presencial |
| Habilitación | La IPS debe confirmar que su habilitación cubre esta actividad de telesalud (Res. 2654 y 3100 de 2019). Según el documento funcional, esa responsabilidad es de la IPS |
