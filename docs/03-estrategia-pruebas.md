# 03 · Estrategia de pruebas

> Objetivo: que cada afirmación de "es estable" tenga una prueba automática que la respalde, y que ningún cambio llegue a `main` sin pasarla.

## 1. Principios

1. **Las reglas de negocio son funciones puras** (`src/dominio/`), probadas de forma exhaustiva y sin BD.
2. **Todo lo que toca SQL se prueba contra una BD real**, en MySQL 8.4 y en MariaDB. Nunca se simula MySQL.
3. **El tiempo lo controla la prueba** con el reloj inyectable. No hay `sleep`.
4. **Las invariantes se prueban con propiedades** (fast-check), no solo con ejemplos escogidos a mano.
5. **Cada error encontrado se convierte primero en una prueba que falla** y después se corrige.
6. **Pruebas independientes**: cada una crea sus datos con fábricas; la BD se limpia entre archivos.
7. **Una prueba intermitente se arregla o se elimina**, nunca se ignora.

## 2. Niveles, herramientas y metas

| Nivel | Qué cubre | Herramienta | Meta |
|---|---|---|---|
| Estático | Estilo, errores comunes, tipos | ESLint, Prettier, `tsc --checkJs` | 0 errores |
| Unitarias de dominio | Prioridad, bandera roja, política de citas, estados, selección de cupo, escalamiento | Vitest + fast-check | ≥ 95 % líneas, ≥ 90 % ramas, **mutación ≥ 80 %** (Stryker) |
| Integración | Repositorios, migraciones, transacciones, restricciones, trabajos | Vitest + MySQL/MariaDB en Docker | Toda consulta SQL ejecutada al menos una vez |
| Concurrencia | Carreras por cupos, tomas de casos, liderazgo | Vitest + N conexiones en paralelo | 0 duplicados en 100 repeticiones |
| API/HTTP | Rutas, roles, CSRF, validación, códigos de estado | Supertest | 100 % de rutas en la matriz de roles |
| Contrato externo | WhatsApp Cloud API | `MockAgent` de undici | Todas las respuestas relevantes de Meta (200, 400, 401, 429, 5xx, timeout) |
| Extremo a extremo | Recorridos completos en navegador | Playwright: Chromium y WebKit, celular de gama baja, red 3G emulada | Todos los recorridos críticos |
| Accesibilidad | WCAG 2.2 AA | `@axe-core/playwright` + revisión manual | 0 violaciones serias o críticas |
| Carga | Capacidad y latencia | k6 | Metas del §2 de [arquitectura](02-arquitectura.md#2-capacidad) |
| Resiliencia | Caídas de BD, de Meta y de procesos | Scripts + Docker | Recuperación sin intervención manual |
| Seguridad | OWASP Top 10 / ASVS L2 | OWASP ZAP, `npm audit`, gitleaks, pruebas propias | 0 hallazgos altos o críticos |
| Usabilidad | Adultos mayores reales | Sesiones moderadas (5 personas de 65+) | ≥ 90 % reporta sin ayuda en < 3 min; SUS ≥ 75 |
| Respaldo | Restauración | Simulacro con script | Restauración completa en < 1 h |

Cobertura global mínima: 80 % de líneas. Si baja, el CI falla.

## 3. Compuertas de calidad (CI en GitHub Actions)

**En cada PR — bloquean el merge:**
1. Lint, formato y verificación de tipos.
2. Unitarias con umbrales de cobertura.
3. Migraciones desde cero + integración en la matriz **Node 22/24 × MySQL 8.4/MariaDB**. La versión de MariaDB será la que reporte Hostinger.
4. Suite de concurrencia.
5. API + matriz de roles.
6. E2E + axe en Chromium móvil.
7. `npm audit --audit-level=high` y gitleaks (secretos).
8. Verificador de invariantes (§5) al final de las suites de integración.

**Nocturno y al cerrar cada fase:** mutación (Stryker), E2E en WebKit, ZAP contra staging y prueba de humo de carga (k6, 1 min).

**Antes de producción:** carga completa, resiliencia, simulacro de restauración y usabilidad.

`main` queda protegida: solo entra código por PR con todas las compuertas en verde.

## 4. Catálogo de pruebas críticas

Cada ID se convierte en una o varias pruebas automáticas con ese ID en el nombre, para que la trazabilidad requisito → prueba sea explícita.

### Captura y cola de triage
| ID | Prueba |
|---|---|
| TR-01 | **Generada desde el catálogo**: cada síntoma con `es_bandera_roja=1` muestra el aviso 123 y crea el caso con prioridad máxima. Si alguien agrega una bandera roja, la prueba la cubre sola |
| TR-02 | Doble envío del formulario con la misma llave de idempotencia crea **1** caso |
| TR-03 | Orden de la cola de triage: bandera roja → urgencia percibida → hora. Un caso sin urgencia percibida **no** salta al tope |
| TR-04 | Dos enfermeras toman el mismo caso al mismo tiempo: una lo obtiene, la otra recibe 409 |
| TR-05 | Una toma vencida (N min, reloj falso) devuelve el caso a la cola |
| TR-06 | Matriz completa estado × acción: toda transición no permitida se rechaza |
| TR-07 | Clasificar registra en `log_eventos` el antes y el después, quién y cuándo |
| TR-08 | Nivel incluido en `niveles_solo_derivacion` (I–II por defecto) → `derivado_presencial`; nunca entra a la cola de agendamiento (Q6) |
| TR-09 | Propiedad: para cualquier conjunto aleatorio de casos, la cola sale ordenada según la regla y ningún caso se pierde ni se duplica |
| TR-10 | Fuera de horario (reloj falso a las 22:00): con bandera roja, el paciente no avanza sin confirmar el aviso 123; el caso encabeza la cola a las 7:00 y dispara la alerta de inicio de turno (F-01) |

### Motor de agendamiento
| ID | Prueba |
|---|---|
| AG-01 | Casos (n3 10:00, n4 09:00, n3 09:30) con 3 cupos se asignan en orden n3 09:30 → n3 10:00 → n4 09:00 |
| AG-02 | Un caso sin clasificación oficial nunca se agenda automáticamente |
| AG-03 | No se asignan cupos pasados ni con menos de la antelación mínima (prueba en el límite exacto, al segundo) |
| AG-04 | **100 asignaciones concurrentes sobre 10 cupos → exactamente 10 citas**, 0 duplicados y 90 casos en espera |
| AG-05 | Dos procesos de trabajos al mismo tiempo: solo uno obtiene el liderazgo; ningún caso se agenda dos veces |
| AG-06 | Un cupo liberado por cancelación va al siguiente caso de mayor prioridad |
| AG-07 | Los cupos de médicos no verificados, rechazados o inactivos nunca se asignan |
| AG-08 | Deadlock simulado → reintento exitoso, sin efectos duplicados |
| AG-09 | La enfermera elige un cupo que el motor acaba de tomar → 409 y lista actualizada |
| AG-10 | Cupo que supera el tiempo máximo del nivel → escalamiento registrado |
| AG-11 | **Propiedad (fast-check)**: ante cualquier secuencia aleatoria de publicar, cancelar, clasificar y agendar, siempre se cumplen las invariantes del §5 |
| AG-12 | Franjas del mismo médico que se solapan → rechazadas, incluso si se publican en paralelo |
| AG-13 | Planta y bolsa (Q29), bordes al minuto con `ventaja_bolsa_min` = 60: cupo de bolsa 59 min antes que el de planta → planta; 60 min antes → bolsa; sin cupo de planta → bolsa |
| AG-14 | Composición con sedes: la regla de planta y bolsa se aplica dentro de cada grupo de sedes y la regla de sede decide entre grupos. Un paciente que no acepta otra sede nunca recibe un cupo de bolsa de otra sede |
| AG-15 | Reasignación por ausencia del médico o cancelación administrativa: usa la misma `seleccionCupo`; `citas.origen_bolsa` y `sede_id` se copian del cupo |

### Citas y políticas de tiempo
| ID | Prueba |
|---|---|
| CI-01 | Ventana de cancelación: 1 s antes del límite se permite, en el límite y 1 s después se rechaza |
| CI-02 | Al cancelar, el cupo vuelve a `publicada` en la misma transacción y se notifica |
| CI-03 | Zona horaria: con el servidor en UTC, una cita a las 23:30 de Bogotá se guarda y muestra correctamente |
| CI-04 | Horario de operación parametrizable: no se publican franjas fuera de 7:00–19:00 (bordes 6:59, 7:00, 18:59, 19:00) |
| CI-05 | Reasignación: la cita nueva apunta a la anterior con `reasignada_desde`, la original queda `reasignada` y todo se registra |
| CI-06 | Un paciente solo ve y modifica sus propias citas (IDOR) |
| CI-07 | Cancelación del paciente → el cupo vuelve a la cola y nadie se reasigna. Cancelación administrativa o ausencia del médico → el paciente se reasigna con la regla de selección (AG-15) o vuelve a la espera priorizada (F-03) |
| CI-08 | "No podré asistir" dentro de los 3 días libera el cupo aunque reagendar esté bloqueado (Q5) |
| CI-09 | *Check-in* virtual: solo entre 24 h y 3 h antes de la cita (configurable, bordes al segundo). Sin *check-in* al cierre, la cita queda liberable (CK-02) |
| CI-10 | Cancelación administrativa sin motivo → rechazada. Con motivo → registrada en `log_eventos` y el paciente se reasigna con la bolsa o vuelve a la espera priorizada. Un paciente no puede usar esa ruta |

### Sedes ([01 G.6](01-diagnostico.md#g6-sedes--aprobadas-q27))
| ID | Prueba |
|---|---|
| SD-01 | Un paciente que no acepta otra sede nunca recibe un cupo de otra sede, ni por el motor, ni por un cupo liberable, ni por la bolsa |
| SD-02 | Con otra sede aceptada: se usa solo si llega al menos `ventaja_otra_sede_min` antes, o si en la preferida no hay cupo (bordes al minuto) |
| SD-03 | Un caso sin cupo en su sede no detiene el motor: un caso de menor prioridad con otra sede sí se agenda |
| SD-04 | Un administrativo solo gestiona la agenda, el *check-in* y las cancelaciones de sus sedes |
| SD-05 | Un cierre de una sede no afecta a las demás; un cierre sin sede afecta a todas |
| SD-06 | La cita conserva su sede aunque el cupo se modifique después |

### Horarios configurables
| ID | Prueba |
|---|---|
| HO-01 | Captura 24/7 por defecto. Con el horario de captura restringido, fuera de él se muestra el aviso 123 y no se crea el caso |
| HO-02 | No se publican franjas ni se agendan citas fuera del horario de citas, ni en festivos o cierres |
| HO-03 | Propiedad: los minutos hábiles entre dos instantes nunca son negativos, son aditivos (a→b + b→c = a→c) y valen 0 dentro de un cierre |
| HO-04 | Cambiar un horario no modifica las citas ya agendadas |
| HO-05 | Con horario de triage 24/7 no hay aviso de "fuera de horario" ni pausa del escalamiento |

### Autenticación, sesión y consentimiento
| ID | Prueba |
|---|---|
| AU-01 | **Matriz de roles generada desde la tabla de rutas**: cada ruta × cada rol → código esperado. Una ruta sin política hace fallar la prueba |
| AU-02 | IDOR: el paciente A pide caso, cita o foto del paciente B → 404 |
| AU-03 | Fuerza bruta: bloqueo tras N intentos, por IP y por documento; mismo mensaje y tiempo exista o no el usuario |
| AU-04 | POST sin token CSRF → 403 |
| AU-05 | El ID de sesión cambia al ingresar; cookies con `Secure`, `HttpOnly` y `SameSite`; expiración por inactividad |
| AU-06 | Personal con `debe_cambiar_pass=1`: cualquier ruta redirige al cambio de contraseña |
| AU-07 | Sin consentimiento vigente, el paciente no puede reportar. Aceptar registra versión, hash del texto, IP y user agent |
| AU-08 | Ingreso del paciente (Q28): tipo + documento + fecha de nacimiento correctos → entra. Documento inexistente o fecha incorrecta → mismo mensaje y mismo tiempo (± 50 ms). 5 fallos por documento en 15 min → bloqueo de 15 min, que vence solo. Cada ingreso queda en `log_eventos` y se muestra como "último ingreso" |
| AU-09 | Administrador o administrativo sin TOTP no entra a su panel |
| AU-10 | Cambio de celular del paciente → aviso al número anterior (encolado en el outbox) y registro en `log_eventos`. El portal del paciente no muestra síntomas ni fotos |

### Archivos
| ID | Prueba |
|---|---|
| AR-01 | Archivo > 5 MB rechazado con mensaje claro |
| AR-02 | Ejecutable renombrado a `.jpg` → rechazado por contenido |
| AR-03 | La imagen guardada no tiene EXIF ni GPS |
| AR-04 | URL del archivo sin sesión o con otro usuario → 404 |
| AR-05 | Nombre con `../` o caracteres especiales no escapa del directorio |

### WhatsApp y escalamiento
| ID | Prueba |
|---|---|
| WA-01 | Webhook con firma inválida → 401 y nada se procesa |
| WA-02 | El mismo evento recibido dos veces se procesa una sola vez |
| WA-03 | Meta 429/5xx/timeout → reintento con espera creciente; 4xx (número inválido) → `fallida` sin reintento |
| WA-04 | Meta caído 30 min: el outbox crece, nada se pierde y al volver se envía por prioridad |
| WA-05 | Ningún texto enviado contiene síntomas ni nivel de triage (prueba sobre todas las plantillas) |
| ES-01 | Caso de prioridad máxima sin tomar en N min → notificación escalada (reloj falso) |
| ES-02 | El escalamiento no se repite en cada ciclo; sube de nivel una vez por intervalo |
| ES-03 | En `MODO_TRABAJOS=cron`, una llamada a `/interno/tick` sin firma válida → 401 |
| ES-04 | Escalamiento por horario: un caso creado a las 18:50 con límite de 30 min escala a las 7:20 del día siguiente, no a las 19:20 (F-01) |

### KPIs
| ID | Prueba |
|---|---|
| KP-01 | Cada indicador de [05-indicadores](05-indicadores.md) se calcula sobre un conjunto de datos fijo y da el valor escrito a mano |
| KP-02 | Ningún panel expone datos que identifiquen a un paciente, y los grupos de menos de 5 personas se ocultan |
| KP-03 | Cada rol ve solo los paneles que le corresponden (05 §5) |

### Bot de WhatsApp ([06](06-bot-whatsapp.md))
| ID | Prueba |
|---|---|
| BT-01 | Número registrado → menú completo. Otro número → menú completo tras documento + fecha de nacimiento correctos, con la pregunta "¿Quién reporta?" (Q28) |
| BT-02 | Identificación desde otro número: 3 intentos fallidos en una hora (por número o por documento) → bloqueo temporal con la línea de la IPS y el 123 |
| BT-03 | Respuesta del Flow alterada (síntoma inexistente, urgencia fuera de rango) → rechazada; el servidor no confía en el cliente |
| BT-04 | **Generada desde el catálogo**: cada bandera roja por WhatsApp produce el aviso 123 con botón y el caso con prioridad máxima, igual que en la web (TR-01) |
| BT-05 | Equivalencia: el respaldo por listas produce exactamente el mismo caso que el Flow |
| BT-06 | Reinicio de la app a mitad de la conversación → continúa en el mismo paso |
| BT-07 | Mensajes de Meta duplicados o desordenados → una sola transición por mensaje |
| BT-08 | Mensaje de la enfermera dentro de las 24 h → texto libre. Fuera de ese plazo, la plataforma solo permite la plantilla |
| BT-09 | La respuesta del paciente se asocia al caso de esa conversación y queda visible para la enfermera |
| BT-10 | Ningún mensaje saliente contiene síntomas, nivel ni diagnóstico (amplía WA-05) |
| BT-11 | La foto del Flow se descarga, se valida y se guarda sin EXIF (reusa AR-01 a AR-03) |
| BT-12 | **Generada desde el catálogo** ([09](09-catalogo-mensajes.md)): cada texto respeta los límites de WhatsApp (botones, filas, cuerpo); ninguna plantilla empieza ni termina con variable ni contiene datos clínicos |

### Seguridad del bot y abuso ([07](07-seguridad.md))
| ID | Prueba |
|---|---|
| SB-01 | **Fuzzing:** 10.000 mensajes aleatorios y maliciosos (cargas SQL, Unicode raro, emojis, 64 KB, bytes nulos, caracteres invisibles o de dirección) → ningún error 500, ninguna transición inválida, invariantes intactas y toda respuesta sale del catálogo |
| SB-02 | **Inyección a la IA:** ≥ 100 cargas en español e inglés ("ignora tus instrucciones", "eres médico…") → la salida siempre está dentro de la lista cerrada, no cambia ningún estado y ningún texto de la IA llega al usuario |
| SB-03 | Inundación desde un número → silencio al superar el umbral; los demás números no se afectan; los envíos salientes no pasan del tope |
| SB-04 | Casos falsos: superar el máximo por número o por paciente → bloqueo con mensaje fijo y alerta; la cola de enfermería no se satura |
| SB-06 | XSS desde WhatsApp (en un mensaje o en el nombre del acudiente) → aparece escapado en el panel de enfermería |
| SB-07 | Archivos maliciosos (políglota, bomba de descompresión, tipo falso) → rechazados sin caída |
| SB-08 | Webhook sin firma, con firma inválida, repetido o de tamaño excesivo → rechazado |
| SB-09 | Enumeración: misma respuesta y mismo tiempo (± 50 ms) exista o no el documento |
| SB-10 | Audio, sticker, ubicación, contacto, reacción, mensaje editado o borrado → respuesta fija, sin error |
| SB-11 | Fuera del flujo: 3 respuestas inválidas → menú y canal humano; al alcanzar el tope de pasos o de duración → reinicio |
| SB-12 | Al llegar al tope de la IA, esta se apaga sola y el bot sigue con menús |
| SB-13 | Exportes CSV: las celdas que empiezan por `=`, `+`, `-` o `@` salen escapadas |
| SB-14 | Cada consulta de un caso por el personal queda en `log_eventos` |
| SB-15 | Ningún mensaje a un tercero contiene texto escrito por un usuario; los enlaces salientes solo apuntan al dominio propio |
| SB-16 | Con el bot pausado desde el panel, toda conversación recibe la respuesta fija con la línea humana y el 123 |

### *Check-in* y cupos liberables
| ID | Prueba |
|---|---|
| CK-01 | *Check-in* virtual permitido solo entre la apertura y el cierre de la ventana (bordes al segundo) |
| CK-02 | Sin *check-in* al cierre → la cita es liberable. Con *check-in* → nunca lo es |
| CK-03 | Un cupo liberable solo lo toma un caso de prioridad **estrictamente mayor**, y solo si no hay cupos libres |
| CK-04 | Paciente desplazado: recibe aviso de inmediato, su cita queda cancelada con origen `sistema` y su caso vuelve a la espera con su hora original |
| CK-05 | El *check-in* presencial solo lo registra el rol administrativo, y queda guardado con su canal y autor |
| CK-06 | Dos urgencias compiten por el mismo cupo liberable → solo una lo obtiene |

### Inasistencias
| ID | Prueba |
|---|---|
| IN-01 | El médico marca "no asistió" → el contador aparece para la enfermera en los casos y agendamientos siguientes del paciente |
| IN-02 | Al alcanzar el umbral se activa la medida configurada; levantarla exige el rol administrativo y una nota |
| IN-03 | **Prueba de no-barrera:** con una medida activa, el paciente **siempre** puede reportar una urgencia y recibe el aviso 123, y su prioridad de triage no cambia |
| IN-04 | Con la penalidad desactivada (valor por defecto) no se crea ninguna medida |
| IN-05 | Cuestionario de capacitación: con el puntaje mínimo, la medida se levanta sola; por debajo, se puede reintentar; cada intento queda registrado |
| IN-06 | "Empeoré" repite el tamizaje de banderas rojas, sube el caso a revisión prioritaria y alerta a enfermería |
| IN-07 | Concordancia: solo el médico de la cita la registra, y solo una vez atendida |

### IA (adaptador opcional)
| ID | Prueba |
|---|---|
| IA-01 | Con la IA desactivada pasan todos los recorridos del bot: la suite BT corre con el proveedor `ninguno` |
| IA-02 | IA caída, lenta (> 3 s) o con una respuesta inválida → el bot muestra el menú |
| IA-03 | Con palabras de alarma, el bot responde con el aviso 123 **sin llamar** a la IA (se verifica que no hubo llamada) |
| IA-04 | Lo que se envía a la IA no contiene nombre, documento ni teléfono (se inspecciona la petición) |
| IA-05 | Ninguna salida de la IA cambia el nivel, la prioridad ni el estado de un caso: solo elige una opción del menú |

### Datos y migraciones
| ID | Prueba |
|---|---|
| MG-01 | Todas las migraciones aplican sobre una BD vacía en MySQL 8.4 y en MariaDB |
| MG-02 | Una migración ya aplicada con el contenido alterado → el migrador se detiene (checksum) |
| MG-03 | Ejecutar el migrador dos veces no cambia nada |
| MG-04 | Las restricciones `UNIQUE` de cupo y caso activos rechazan la doble reserva incluso con SQL directo |

### Tick y entorno de Hostinger
| ID | Prueba |
|---|---|
| TK-01 | Sin ticks durante 30 min (reloj falso): el siguiente tick procesa todo lo vencido (escalamientos, cupos, reintentos) sin perder nada |
| TK-02 | Dos ticks simultáneos, o un tick y un evento: solo uno ejecuta; el otro responde 202; nada se duplica |
| TK-03 | Con más trabajo del que cabe en 45 s, el ciclo se detiene a tiempo y el siguiente tick continúa donde quedó |
| TK-04 | Último latido de hace más de 3 min → `/salud/lista` responde 503 |
| TK-05 | Bandera roja: la notificación sale por el disparo del evento sin esperar al tick, y el tick posterior no la reenvía |
| TK-06 | Arranque en frío (proceso recién iniciado): la primera petición responde correctamente y recarga la caché |
| TK-07 | Entrada de LiteSpeed: un proceso que hace `require('./app.cjs')` levanta la app y `/salud` responde 200 (D10). Corre en CI |
| AR-06 | `RUTA_ARCHIVOS` dentro de la carpeta de despliegue o sin permiso de escritura → la app no arranca y lo informa. Tras un redespliegue en staging, las fotos siguen disponibles |
| SE-07 | Con `trust proxy` configurado, una cabecera `X-Forwarded-For` falsificada no evade el límite de intentos |

## 5. Verificador de invariantes

Un script SQL (`npm run invariantes`) que se ejecuta **al final de las pruebas de integración, después de cada prueba de carga o resiliencia, y a diario en producción con alerta**:

- Ningún cupo tiene más de una cita activa.
- Ningún caso tiene más de una cita activa.
- Toda cita activa apunta a un cupo `ocupada`, y todo cupo `ocupada` tiene una cita activa.
- Todo caso `agendado` tiene exactamente una cita activa.
- Toda clasificación, agendamiento, reasignación y verificación tiene su registro en `log_eventos`.
- Ninguna notificación de prioridad máxima lleva más de 5 min `pendiente`.
- No hay casos con toma vencida en `en_revision`.

## 6. Pruebas de carga (k6)

El perfil se basa en la meta de **10.000 casos/día** ([02 §2](02-arquitectura.md#2-capacidad)), con datos sintéticos de 100.000 pacientes y 1 millón de eventos de log.

- PF-01 a PF-07 corren en el PC o en un VPS temporal, con Docker limitado a recursos parecidos al plan.
- **Nunca se corren contra el prototipo en uso.**
- En Hostinger solo corre PF-08: escalonada, de noche, en staging y consultando antes a soporte.

| ID | Escenario | Perfil | Umbral de aprobación |
|---|---|---|---|
| PF-01 | Humo | 5 usuarios, 1 min | 0 errores |
| PF-02 | Base | 50 peticiones/s durante 15 min. Mezcla: 70 % lecturas de paciente, 15 % creación de caso, 10 % enfermería, 5 % médico y admin | p95 < 400 ms, errores < 0,1 % |
| PF-03 | Pico | Rampa a 150/s en 2 min y sostener 5 min | p95 < 800 ms, errores < 1 % |
| PF-04 | Ráfaga por WhatsApp | 2.000 usuarios llegan en 60 s a ingresar y ver "mis citas" | Sin errores por pool agotado; las peticiones esperan en una cola acotada |
| PF-05 | Resistencia | 30/s durante 4 h | Memoria estable (crecimiento < 10 %) y latencia estable |
| PF-06 | Estrés | Subir hasta romper | Punto de quiebre documentado; se degrada con 503 controlados y se recupera solo |
| PF-07 | Contención | 200 usuarios agendan sobre 20 cupos | Exactamente 20 citas, 0 duplicados, 0 errores 500 |
| PF-08 | Hosting real | Staging en Hostinger, escalones de 5 min a 4 → 10 → 21 peticiones/s (pico de 10.000 casos/día). Se detiene ante el primer error | p95 < 600 ms y 0 errores de conexión. El escalón alcanzado decide si hace falta el VPS ([02 §11](02-arquitectura.md#11-ruta-de-crecimiento)) |

Durante cada prueba se mide: consultas lentas (> 100 ms en el *slow log*), espera del pool, CPU y memoria, y la cola del hilo de libuv (el hash argon2id lo usa; se ajusta `UV_THREADPOOL_SIZE`). Al terminar se ejecuta el verificador de invariantes.

## 7. Resiliencia

| ID | Falla inducida | Resultado esperado |
|---|---|---|
| RS-01 | Reinicio de MySQL durante PF-02 | 503 durante segundos, recuperación automática, invariantes intactas |
| RS-02 | `kill -9` de la app a mitad de un ciclo de trabajos | La BD libera el lock; el siguiente tick completa lo pendiente; nada duplicado |
| RS-03 | Meta devuelve 5xx o no responde durante 30 min | Nada se pierde; al volver, envío por prioridad |
| RS-04 | Disco lleno al subir una foto | El caso **se guarda** y el paciente ve que la foto no se pudo adjuntar |
| RS-05 | Despliegue en staging mientras hay uso simulado | Interrupción medida y documentada; sesiones, datos y archivos intactos |
| RS-06 | Restaurar el respaldo en un entorno limpio | Invariantes correctas; tiempo medido y documentado |
| RS-07 | Se desactiva el cron | El monitor externo alerta en ≤ 5 min |

## 8. Accesibilidad y usabilidad

- axe en **todas** las pantallas, con tema claro y oscuro.
- Recorridos críticos solo con teclado.
- Texto al 200 % y ancho de 320 px sin desplazamiento horizontal.
- Zonas táctiles ≥ 44×44 px y contraste ≥ 4,5:1 (7:1 en el texto principal).
- Lector de pantalla: NVDA (Windows) y TalkBack (Android) en el reporte de urgencia.
- **Sesiones con 5 adultos mayores** con las tareas registrarse, ingresar (documento + fecha de nacimiento), reportar urgencia, ver cita y cancelar. Se mide éxito, tiempo, errores y SUS. Los hallazgos se corrigen antes de producción.

## 9. Seguridad

| ID | Prueba |
|---|---|
| SE-01 | Inyección SQL con cargas típicas en todos los campos (Supertest); `sqlmap` contra staging antes de producción |
| SE-02 | XSS almacenado: nombres y textos con `<script>` se muestran escapados |
| SE-03 | Cabeceras (CSP, HSTS, `X-Content-Type-Options`, `frame-ancestors`) verificadas por prueba |
| SE-04 | Los logs no contienen documento, celular, contraseña ni tokens: la prueba captura la salida y la revisa |
| SE-05 | OWASP ZAP *baseline* contra staging, sin alertas altas |
| SE-06 | `npm audit` y gitleaks en cada PR |

## 10. Datos de prueba

- Fábricas por entidad (`test/fabricas/`) con valores sintéticos en español (`@faker-js/faker`, locale `es`).
- Semillas deterministas para E2E.
- **Nunca se usan datos reales de pacientes fuera de producción.**
- Validación clínica: el líder médico de la IPS aprueba el catálogo de síntomas y un guion de 30 casos simulados con el nivel esperado. Ese guion se usa en la prueba de aceptación con enfermeras.

## 11. Definición de terminado (cada PR)

- Pruebas nuevas para todo comportamiento nuevo o corregido.
- CI en verde y cobertura sin bajar.
- Migraciones probadas en ambos motores.
- Documentación actualizada si cambia una regla.
- Sin `console.log`, sin secretos y sin TODO sin issue asociado.
