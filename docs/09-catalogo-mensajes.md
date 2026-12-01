# 09 · Catálogo de mensajes (borrador)

> **Estado: borrador para que la IPS lo apruebe.** Nada se ha enviado a Meta ([08-tramites](08-tramites.md)).
> Este catálogo es la única fuente de los textos del bot y de las notificaciones: el bot nunca redacta ni reenvía texto escrito por un usuario ([07](07-seguridad.md), principio 2).
> `{IPS}`, `{línea}`, `{hora}` y similares son valores del sistema o de `parametros`; `{{n}}` son variables de plantilla de Meta.

## 1. Reglas de redacción

1. **Trato de usted**, como el aviso del documento funcional, porque la mayoría de los usuarios son adultos mayores. La IPS puede cambiarlo al aprobar el catálogo.
2. **Lenguaje simple:** frases cortas, una idea por mensaje y sin siglas. Al paciente, *check-in* se le dice **"confirmar asistencia"**.
3. **Sin datos clínicos:** ningún mensaje menciona síntomas, nivel de triage ni diagnóstico (WA-05, BT-10).
4. **Sin texto escrito por usuarios** en los mensajes (A-04). Las variables solo llevan fechas, horas y datos que define el administrador (sede, dirección, línea de la IPS). Por eso los saludos no incluyen el nombre del paciente.
5. **Enlaces solo al dominio propio** y sin tokens en la URL: llevan al ingreso con documento + fecha de nacimiento (Q28).
6. **El 123 siempre a mano:** todo mensaje de espera, error o cierre recuerda "Si es una emergencia, llame al 123".
7. **Límites de WhatsApp** (se verifican con la documentación vigente de Meta al ejecutar T-03 y T-04):
   - máximo 3 botones de respuesta, con título de hasta 20 caracteres;
   - listas de hasta 10 filas, con título de hasta 24 caracteres y descripción de hasta 72;
   - cuerpo de hasta 1.024 caracteres;
   - una plantilla no puede empezar ni terminar con una variable.

## 2. Plantillas de WhatsApp

Se usan para los mensajes que la plataforma inicia, fuera de la ventana de 24 h. Si el paciente escribió en las últimas 24 h, el mismo texto puede salir como mensaje de sesión. Todas son de categoría **utilidad**, en español.

### 2.1 Para el paciente

| Nombre | Cuándo | Texto propuesto | Variables | Botones | Fase |
|---|---|---|---|---|---|
| `cita_agendada` | Se crea una cita (motor o enfermera) | Tiene una cita de medicina general el {{1}} a las {{2}} en la sede {{3}} ({{4}}). Podrá confirmar su asistencia desde 24 horas antes y hasta 3 horas antes de la cita. Si es una emergencia, llame al 123. | 1 fecha · 2 hora · 3 sede · 4 dirección | Ver mi cita · No podré asistir | 7 |
| `checkin_apertura` | Abre la ventana (24 h antes) | Ya puede confirmar su asistencia a la cita del {{1}} a las {{2}} en la sede {{3}}. Hágalo antes de las {{4}} para conservar su cupo. | 1 fecha · 2 hora · 3 sede · 4 hora de cierre | Confirmar asistencia · No podré asistir | 7 |
| `checkin_cierre` | 1 h antes del cierre (4 h antes de la cita) | Le queda 1 hora para confirmar su asistencia a la cita de las {{1}} en la sede {{2}}. Si no lo hace, el cupo podría usarse para una urgencia. | 1 hora · 2 sede | Confirmar asistencia · No podré asistir | 7 |
| `cita_reasignada` | Reasignación por ausencia del médico o cancelación administrativa | Su cita cambió. La nueva cita es el {{1}} a las {{2}} en la sede {{3}} ({{4}}). Disculpe las molestias. | 1 fecha · 2 hora · 3 sede · 4 dirección | Ver mi cita · No podré asistir | 7 |
| `cupo_liberado` | Su cupo pasó a una urgencia por falta de confirmación (CK-04) | Su cita del {{1}} a las {{2}} se canceló porque no recibimos la confirmación de asistencia y el cupo se usó para una urgencia. No necesita ir a la sede. Su caso sigue activo y le avisaremos cuando tenga una nueva cita. | 1 fecha · 2 hora | Empeoré | 7 |
| `cita_cancelada_ips` | Cancelación administrativa sin cupo inmediato | La IPS canceló su cita del {{1}} a las {{2}}. Su caso sigue activo y le avisaremos cuando tenga una nueva cita. | 1 fecha · 2 hora | Empeoré | 7 |
| `derivacion_presencial` | La enfermera deriva el caso | La enfermera revisó su caso y le indica acudir a un servicio de urgencias presencial lo antes posible. Si es una emergencia que pone en riesgo la vida, llame al 123. | — | — | 7 |
| `caso_cerrado` | La enfermera descarta el caso | La enfermera revisó su caso y lo cerró. Si tiene dudas o se siente peor, escríbanos a este número. Si es una emergencia, llame al 123. | — | — | 7 |
| `enfermera_necesita_info` | La enfermera escribe fuera de la ventana de 24 h | La enfermera que revisa su caso necesita más información. Responda a este mensaje para continuar. | — | Responder | 8 |
| `medida_inasistencia` | Se activa la medida pedagógica (G.2) | Registramos que no asistió a su cita del {{1}}. Para volver a confirmar su asistencia por este medio, vea un video corto y responda unas preguntas. Esto no afecta su atención de urgencias. | 1 fecha | Empezar | 8 |
| `aviso_cambio_celular` | Cambia el celular de la cuenta (Q28); se envía al número **anterior** | El número de contacto de su cuenta en {{1}} cambió. Si no fue usted, comuníquese con la IPS al {{2}} lo antes posible. | 1 nombre de la IPS · 2 línea de la IPS | — | 7 |

### 2.2 Para el personal

Van a los números del personal que autorizaron recibirlas. El botón abre la plataforma.

| Nombre | Cuándo | Texto propuesto | Variables | Botón | Fase |
|---|---|---|---|---|---|
| `alerta_prioridad_maxima` | Caso nuevo con bandera roja o "Empeoré" | Hay un caso nuevo de prioridad máxima. Ingrese a la plataforma para revisarlo. | — | Abrir la plataforma (URL) | 7 |
| `escalamiento` | Casos fuera del tiempo máximo | Hay {{1}} casos sin atender después del tiempo máximo. Ingrese a la plataforma para revisarlos. | 1 cantidad | Abrir la plataforma (URL) | 7 |
| `inicio_turno` | Apertura del horario de triage (F-01) | Inicio de turno: hay {{1}} casos en la cola y {{2}} son de prioridad máxima. Ingrese a la plataforma para revisarlos. | 1 casos · 2 de prioridad máxima | Abrir la plataforma (URL) | 7 |

## 3. Flow de triage

Formulario nativo de WhatsApp (Flow JSON 4.0 o superior, por el selector de fotos), con *endpoint* de datos: síntomas y sedes se cargan desde la BD, así que cambiar el catálogo no exige volver a publicar el Flow.

| Pantalla | Contenido | Validación | Destino en la BD |
|---|---|---|---|
| `QUIEN` (solo desde un número que no es el registrado) | ¿Quién escribe? Soy el paciente · Soy familiar o cuidador. Si es familiar: "Su nombre" (máx. 80 caracteres) | Obligatorio | `reportado_por`, `acudiente_nombre` |
| `SINTOMAS` | "¿Qué siente? Puede marcar varios." Casillas del catálogo aprobado + "Ninguno de estos" | Al menos 1 | `caso_sintomas` |
| `AVISO_123` (solo si hay bandera roja) | "Lo que marcó puede ser una emergencia. Llame al 123 o vaya a urgencias ahora mismo. Igual registraremos su caso con prioridad máxima." Botón **Entendido** | El *endpoint* evalúa la bandera roja al salir de `SINTOMAS` | `log_eventos` (aviso confirmado) |
| `EVOLUCION` | "¿Desde cuándo lo siente?" Menos de 1 hora · 1 a 6 horas · 6 a 24 horas · 1 a 3 días · Más de 3 días | Obligatorio | `tiempo_evolucion` |
| `URGENCIA` | "¿Qué tan urgente lo siente?" Las 5 etiquetas de §6 | Obligatorio | `urgencia_percibida` |
| `FOTO` | "Si quiere, agregue una foto (opcional)." | Máximo 1 foto de 5 MB | `foto_url` (en `RUTA_ARCHIVOS`, sin EXIF) |
| `SEDE` | "¿En qué sede prefiere su cita?" Lista de sedes activas + "¿Acepta otra sede si hay cita más pronto?" Sí · No | Obligatorio; "Sí" por defecto | `sede_preferida_id`, `acepta_otra_sede` |
| `CONFIRMAR` | Resumen sin datos clínicos + botón **Enviar** | — | Crea el caso con canal `whatsapp` |

- El servidor valida de nuevo cada respuesta (BT-03) y calcula la bandera roja con la misma función que la web (BT-04).
- **Respaldo por listas** (teléfonos sin Flows o Flow caído): las mismas preguntas paso a paso.
  - Primero las banderas rojas ("¿Tiene alguno de estos?", con "Ninguno de estos"), para dar el aviso 123 cuanto antes.
  - Después los demás síntomas por categoría, uno por vez, con la opción "Ya terminé".
  - El caso resultante es idéntico al del Flow (BT-05).

## 4. Conversaciones del bot (mensajes de sesión)

| Estado | Mensaje (borrador) | Opciones | Siguiente |
|---|---|---|---|
| `INICIO` (número registrado) | Hola, le saluda el asistente de {IPS}. Si es una emergencia que pone en riesgo la vida, llame al 123. ¿Qué necesita? | Lista: Reportar una urgencia · Mis citas · Preguntas frecuentes · Hablar con la IPS | Según opción |
| `INICIO` (otro número) | Hola, le saluda el asistente de {IPS}. Si es una emergencia que pone en riesgo la vida, llame al 123. Para continuar, elija el tipo de documento del paciente. | Lista: Cédula de ciudadanía · Tarjeta de identidad · Cédula de extranjería · Pasaporte · PPT · No estoy registrado | `DOCUMENTO` o `REGISTRO` |
| `DOCUMENTO` | Escriba el número de documento, solo con números. | Texto (solo dígitos) | `FECHA` |
| `FECHA` | Escriba la fecha de nacimiento así: día/mes/año. Por ejemplo: 25/03/1950. | Texto (fecha válida) | `QUIEN` o `IDENT_FALLIDA` |
| `IDENT_FALLIDA` | Los datos no coinciden. Revíselos e inténtelo de nuevo. *(Mismo texto exista o no el documento, A-09.)* | — | `DOCUMENTO` |
| `IDENT_BLOQUEADA` (3 fallos en 1 h) | No pudimos verificar los datos. Puede llamar a la IPS al {línea}. Si es una emergencia, llame al 123. | — | Fin |
| `QUIEN` | ¿Quién escribe? | Botones: Soy el paciente · Familiar o cuidador | `MENU` |
| `REGISTRO` | Para registrarse, entre a {dominio}/registro. Si prefiere, la IPS le ayuda al {línea}. Si es una emergencia, llame al 123. | — | Fin |
| `CONSENTIMIENTO` | {Aviso corto de la IPS}. Puede leer la política completa en {dominio}/privacidad. ¿Acepta? | Botones: Acepto · No acepto | `FORMULARIO` o `SIN_CONSENTIMIENTO` |
| `SIN_CONSENTIMIENTO` | Sin su autorización no podemos registrar el caso. Si es una emergencia, llame al 123 o acuda a urgencias. También puede llamar a la IPS al {línea}. | — | Fin |
| `FORMULARIO` | Responda unas preguntas cortas sobre lo que siente. | Botón del Flow: Empezar | Flow (§3) |
| `BANDERA_ROJA` | Lo que marcó puede ser una emergencia. Llame al 123 o vaya a urgencias ahora mismo. Una enfermera revisará su caso de inmediato. *(Fuera de horario: "La enfermería empieza a las {hora} y su caso será el primero.")* | Botón: Entendido | `ESPERA` |
| `CASO_RECIBIDO` | Recibimos su caso. Una enfermera lo revisará y le escribiremos por aquí. Si se siente peor, toque "Empeoré". Si es una emergencia, llame al 123. *(Fuera de horario: "La enfermería atiende desde las {hora}.")* | Botón: Empeoré | `ESPERA` |
| `SEGUNDO_CASO` | Ya tiene un caso abierto. ¿Qué desea hacer? | Botones: Empeoré · Agregar información · Menú | Según opción |
| `EMPEORE` | ¿Tiene ahora alguno de estos síntomas? | Lista: banderas rojas del catálogo + Ninguno de estos | `BANDERA_ROJA`, o "Avisamos a la enfermera. Revisará su caso con prioridad." |
| `MIS_CITAS` | Su próxima cita: {fecha} a las {hora}, sede {sede} ({dirección}). *(Sin citas: "No tiene citas programadas.")* | Botones según el caso: Confirmar asistencia · No podré asistir · Reagendar | Según opción |
| `CHECKIN_OK` | Listo, su asistencia quedó confirmada. Le esperamos el {fecha} a las {hora} en la sede {sede}. Llegue {minutos_antes} minutos antes. | — | `MENU` |
| `CHECKIN_FUERA` | La confirmación se abre 24 horas antes de la cita y se cierra 3 horas antes. *(Si ya cerró: "Puede confirmar en la recepción de la sede antes de la cita, si el cupo sigue disponible.")* | — | `MENU` |
| `NO_PODRE` | ¿Seguro que no podrá asistir a la cita del {fecha}? El cupo quedará libre para otra persona. | Botones: Sí, liberar cupo · No, volver | `NUEVA_CITA` o `MIS_CITAS` |
| `NUEVA_CITA` | Listo, liberamos el cupo. ¿Necesita una nueva cita? | Botones: Sí, otra cita · No la necesito | Caso vuelve a la espera, o se retira (Q19) |
| `REAGENDAR` (más de 3 días antes) | Elija el nuevo horario: | Lista: hasta 9 cupos ("Lun 7 dic · 8:20 a. m.", descripción con la sede) + Ninguno me sirve | Confirmación o `MENU` |
| `FAQ` | ¿Sobre qué tiene dudas? | Lista: Cómo funciona · Qué atendemos · Horarios · Mis datos · Hablar con la IPS | Textos de §6 |
| `HABLAR_IPS` | Puede llamar a la IPS al {línea}, {horario}. Si es una emergencia, llame al 123. | — | `MENU` |

## 5. Respuestas fijas de seguridad

| # | Cuándo | Texto | Control |
|---|---|---|---|
| R-01 | Audio, sticker, ubicación, contacto, reacción, mensaje editado o borrado | Por ahora solo puedo leer las opciones del menú. Elija una opción o escriba "menú". Si es una emergencia, llame al 123. | A-13 |
| R-02 | Respuesta que no corresponde al paso | No entendí su respuesta. Por favor elija una de las opciones. *(Se repiten las opciones.)* | A-05 |
| R-03 | 3 respuestas inválidas seguidas | Parece que las opciones no le sirven. Puede llamar a la IPS al {línea}. Si es una emergencia, llame al 123. *(Botón: Menú)* | A-05 |
| R-04 | 10 inválidas en 1 h o inundación | Vamos a pausar esta conversación por 30 minutos. Si es una emergencia, llame al 123. *(Después, silencio hasta que venza.)* | A-06 |
| R-05 | Falla interna | Tuvimos un problema. Si es una emergencia, llame al 123. Inténtelo de nuevo en unos minutos. | A-21 |
| R-06 | Bot pausado desde el panel | En este momento no podemos atenderle por este medio. Llame a la IPS al {línea}. Si es una emergencia, llame al 123. | SB-16 |
| R-07 | Tope de pasos o de duración | Esta conversación se reinició. Escriba "menú" para empezar de nuevo. | A-05 |
| R-08 | Regresa tras 30 min de inactividad | ¿Desea continuar donde quedó? *(Botones: Continuar · Empezar de nuevo)* | 06 §9 |
| R-09 | Supera el máximo de casos por número o por paciente | Ya registramos un caso para usted. Si se siente peor, toque "Empeoré". Si es una emergencia, llame al 123. | A-07 |
| R-10 | Palabras de alarma en texto libre | Mismo texto de `BANDERA_ROJA`, sin consultar a la IA | IA-03 |

## 6. Textos que entrega o aprueba la IPS

- **Aviso de consentimiento** (corto, para WhatsApp y la web) y **política de tratamiento de datos** completa: borrador "versión 0" hasta que la jurídica entregue el definitivo (T-06).
- **Preguntas frecuentes:** cómo funciona, qué atiende (solo urgencias de medicina general), horarios, cómo actualizar los datos y a quién llamar.
- **Etiquetas de urgencia percibida** (borrador para el líder médico, T-05):

  | Nivel | Etiqueta |
  |---|---|
  | 1 | Muy grave: no puedo esperar |
  | 2 | Grave: necesito atención hoy |
  | 3 | Moderado: hoy o mañana |
  | 4 | Leve: puedo esperar unos días |
  | 5 | Muy leve: es una consulta |

  Propuesta para el líder médico: si el paciente elige la 1, se muestra también el aviso 123.
- **Datos de la institución:** nombre del asistente, minutos de anticipación para llegar a la cita y textos de llegada por sede.

## 7. Cómo se cargan

- Los mensajes de sesión y las respuestas fijas se cargan desde una semilla versionada (`db/semillas/`) como pares clave → texto. El administrador puede editarlos; cada cambio crea una versión nueva y queda en `log_eventos`.
- Las plantillas se referencian por nombre e idioma. El panel solo **elige** entre las aprobadas por Meta; cambiar un texto aprobado exige una nueva revisión (F-05).
- Una prueba recorre el catálogo y verifica dos cosas (BT-12):
  - que cada texto respete los límites del §1;
  - que ninguna plantilla empiece o termine con variable ni contenga datos clínicos.
