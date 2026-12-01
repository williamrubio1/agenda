-- =====================================================================
--  Plataforma de Triage asincrónico y agendamiento de urgencias
--  Esquema de base de datos — MySQL 8+ (InnoDB, utf8mb4)
--  Derivado del documento funcional. Compatible con Hostinger (MySQL).
--
--  Decisiones de diseño aplicadas:
--   a) Login unificado en `usuarios` + perfiles `pacientes` / `medicos`.
--   b) Médico y médico de disponibilidad = misma tabla, columna `tipo`.
--      Todo médico se registra; `estado_verificacion` controla su ingreso.
--   c) Trazabilidad: timestamps en cada tabla + tabla central `log_eventos`
--      para las acciones clínicas críticas.
--
--  Convenciones:
--   - Claves primarias BIGINT AUTO_INCREMENT.
--   - utf8mb4 para acentos y emojis.
--   - creado_en / actualizado_en en cada tabla.
--   - ENUM para estados fijos; tablas de catálogo para triage y síntomas.
--   - Contraseñas: se guarda SOLO el hash (nunca texto plano).
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- =====================================================================
-- 1. USUARIOS (login y credenciales — común a todos los roles)
-- =====================================================================
CREATE TABLE usuarios (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  documento           VARCHAR(30)  NOT NULL,                 -- identidad; también usuario de acceso
  password_hash       VARCHAR(255) NOT NULL,                 -- hash (bcrypt/argon2). Inicial = documento.
  debe_cambiar_pass   TINYINT(1)   NOT NULL DEFAULT 1,       -- obliga cambio en primer ingreso (R11)
  rol                 ENUM('paciente','enfermera','medico','administrador','institucional') NOT NULL,
  nombre              VARCHAR(150) NOT NULL,
  celular             VARCHAR(20)  NULL,                     -- para WhatsApp
  email               VARCHAR(150) NULL,
  estado              ENUM('activo','inactivo','bloqueado') NOT NULL DEFAULT 'activo',
  ultimo_acceso       DATETIME     NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_documento (documento),
  KEY idx_usuarios_rol (rol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 2. PACIENTES (perfil específico)
-- =====================================================================
CREATE TABLE pacientes (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id          BIGINT UNSIGNED NOT NULL,
  fecha_nacimiento    DATE         NULL,
  sexo                ENUM('M','F','otro','no_informa') NULL,
  direccion           VARCHAR(255) NULL,
  eps                 VARCHAR(150) NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pacientes_usuario (usuario_id),
  CONSTRAINT fk_pacientes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 3. ENFERMERAS (perfil específico — tipo remota/presencial)
-- =====================================================================
CREATE TABLE enfermeras (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id          BIGINT UNSIGNED NOT NULL,
  tipo                ENUM('remota','presencial') NOT NULL DEFAULT 'remota',
  registro_profesional VARCHAR(50) NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enfermeras_usuario (usuario_id),
  CONSTRAINT fk_enfermeras_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 4. MEDICOS (perfil específico)
--    tipo: 'general' = médico de planta ; 'disponibilidad' = bolsa de respaldo.
--    Todo médico se registra; estado_verificacion controla su admisión.
-- =====================================================================
CREATE TABLE medicos (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id          BIGINT UNSIGNED NOT NULL,
  registro_profesional VARCHAR(50) NOT NULL,
  tipo                ENUM('general','disponibilidad') NOT NULL DEFAULT 'general',
  en_bolsa            TINYINT(1)   NOT NULL DEFAULT 0,       -- participa en la bolsa de respaldo
  estado_verificacion ENUM('inscrito','en_verificacion','verificado','rechazado') NOT NULL DEFAULT 'inscrito',
  verificado_por      BIGINT UNSIGNED NULL,                  -- usuario administrador que verificó
  fecha_verificacion  DATETIME     NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_medicos_usuario (usuario_id),
  UNIQUE KEY uq_medicos_registro (registro_profesional),
  KEY idx_medicos_estado (estado_verificacion),
  CONSTRAINT fk_medicos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_medicos_verificador FOREIGN KEY (verificado_por) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 5. DOCUMENTOS_MEDICO (soportes cargados para verificación)
-- =====================================================================
CREATE TABLE documentos_medico (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  medico_id           BIGINT UNSIGNED NOT NULL,
  tipo_documento      VARCHAR(80)  NOT NULL,                 -- 'titulo','tarjeta_profesional','cedula',...
  archivo_url         VARCHAR(500) NOT NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_docmed_medico (medico_id),
  CONSTRAINT fk_docmed_medico FOREIGN KEY (medico_id) REFERENCES medicos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 6. CATÁLOGO: NIVELES_TRIAGE (lista cerrada)
-- =====================================================================
CREATE TABLE niveles_triage (
  id                  TINYINT UNSIGNED NOT NULL,             -- 1=más grave ... 5=menos grave
  nombre              VARCHAR(60)  NOT NULL,
  descripcion         VARCHAR(255) NULL,
  prioridad_orden     TINYINT UNSIGNED NOT NULL,             -- menor número = mayor prioridad en la cola
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Carga sugerida (ajustable por la IPS):
INSERT INTO niveles_triage (id,nombre,descripcion,prioridad_orden) VALUES
 (1,'Nivel I - Reanimación','Atención inmediata; riesgo vital',1),
 (2,'Nivel II - Emergencia','Atención muy prioritaria',2),
 (3,'Nivel III - Urgencia','Atención prioritaria',3),
 (4,'Nivel IV - Urgencia menor','Puede esperar',4),
 (5,'Nivel V - No urgente','Consulta de baja prioridad',5);

-- =====================================================================
-- 7. CATÁLOGO: SINTOMAS (cuestionario cerrado; marca banderas rojas)
-- =====================================================================
CREATE TABLE sintomas (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  descripcion         VARCHAR(200) NOT NULL,
  es_bandera_roja     TINYINT(1)   NOT NULL DEFAULT 0,       -- true = posible urgencia vital (R1)
  activo              TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 8. CASOS_URGENCIA (el reporte del paciente y su triage)
-- =====================================================================
CREATE TABLE casos_urgencia (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  paciente_id         BIGINT UNSIGNED NOT NULL,
  canal               ENUM('plataforma','whatsapp') NOT NULL DEFAULT 'plataforma',
  urgencia_percibida  TINYINT UNSIGNED NULL,                 -- autorreporte del paciente (prioriza cola, R2)
  bandera_roja        TINYINT(1)   NOT NULL DEFAULT 0,       -- calculada en la captura (R1)
  foto_url            VARCHAR(500) NULL,                     -- opcional
  nivel_triage_oficial TINYINT UNSIGNED NULL,                -- lo confirma la enfermera (R2)
  enfermera_id        BIGINT UNSIGNED NULL,                  -- quién clasificó
  estado              ENUM('recibido','en_cola','en_revision','clasificado',
                           'agendado','derivado_presencial','descartado') NOT NULL DEFAULT 'recibido',
  solicitado_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP, -- usado para desempate por orden (R8)
  clasificado_en      DATETIME     NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_casos_estado (estado),
  KEY idx_casos_cola (nivel_triage_oficial, solicitado_en),  -- soporta el orden de agendamiento (R8)
  CONSTRAINT fk_casos_paciente FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
  CONSTRAINT fk_casos_enfermera FOREIGN KEY (enfermera_id) REFERENCES enfermeras(id),
  CONSTRAINT fk_casos_nivel FOREIGN KEY (nivel_triage_oficial) REFERENCES niveles_triage(id),
  CONSTRAINT fk_casos_urg_perc FOREIGN KEY (urgencia_percibida) REFERENCES niveles_triage(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 9. CASO_SINTOMAS (respuestas del cuestionario: N síntomas por caso)
-- =====================================================================
CREATE TABLE caso_sintomas (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  caso_id             BIGINT UNSIGNED NOT NULL,
  sintoma_id          BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_caso_sintoma (caso_id, sintoma_id),
  CONSTRAINT fk_cs_caso FOREIGN KEY (caso_id) REFERENCES casos_urgencia(id),
  CONSTRAINT fk_cs_sintoma FOREIGN KEY (sintoma_id) REFERENCES sintomas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 10. DISPONIBILIDAD (franjas horarias que publica el médico)
-- =====================================================================
CREATE TABLE disponibilidad (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  medico_id           BIGINT UNSIGNED NOT NULL,
  fecha               DATE         NOT NULL,
  hora_inicio         TIME         NOT NULL,
  hora_fin            TIME         NOT NULL,
  estado              ENUM('publicada','ocupada','vencida') NOT NULL DEFAULT 'publicada',
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_disp_busqueda (estado, fecha, hora_inicio),        -- "disponible más temprano" (R3)
  CONSTRAINT fk_disp_medico FOREIGN KEY (medico_id) REFERENCES medicos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 11. CITAS (el agendamiento)
-- =====================================================================
CREATE TABLE citas (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  caso_id             BIGINT UNSIGNED NOT NULL,
  paciente_id         BIGINT UNSIGNED NOT NULL,
  medico_id           BIGINT UNSIGNED NOT NULL,
  disponibilidad_id   BIGINT UNSIGNED NULL,                  -- franja ocupada, si aplica
  fecha_hora          DATETIME     NOT NULL,
  tipo                ENUM('virtual','presencial') NOT NULL DEFAULT 'virtual',
  estado              ENUM('programada','confirmada','atendida','cancelada',
                           'reasignada','no_asistio') NOT NULL DEFAULT 'programada',
  agendada_por        BIGINT UNSIGNED NULL,                  -- usuario (enfermera) o NULL si automática
  es_automatica       TINYINT(1)   NOT NULL DEFAULT 0,       -- asignada por el motor
  reasignada_desde    BIGINT UNSIGNED NULL,                  -- cita previa que originó esta (bolsa, R5)
  bloqueo_cambios_en  DATETIME     NULL,                     -- fecha_hora - 3 días: límite para reagendar/cancelar (R10)
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_citas_estado (estado),
  KEY idx_citas_medico_fecha (medico_id, fecha_hora),
  CONSTRAINT fk_citas_caso FOREIGN KEY (caso_id) REFERENCES casos_urgencia(id),
  CONSTRAINT fk_citas_paciente FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
  CONSTRAINT fk_citas_medico FOREIGN KEY (medico_id) REFERENCES medicos(id),
  CONSTRAINT fk_citas_disp FOREIGN KEY (disponibilidad_id) REFERENCES disponibilidad(id),
  CONSTRAINT fk_citas_agendada_por FOREIGN KEY (agendada_por) REFERENCES usuarios(id),
  CONSTRAINT fk_citas_reasignada FOREIGN KEY (reasignada_desde) REFERENCES citas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 12. CONSENTIMIENTOS (aceptación registrada — versión + fecha)
-- =====================================================================
CREATE TABLE consentimientos (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id          BIGINT UNSIGNED NOT NULL,              -- paciente que acepta
  version_texto       VARCHAR(30)  NOT NULL,                 -- versión del aviso aceptado
  aceptado_en         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_origen           VARCHAR(45)  NULL,                     -- evidencia adicional (opcional)
  PRIMARY KEY (id),
  KEY idx_consent_usuario (usuario_id),
  CONSTRAINT fk_consent_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 13. NOTIFICACIONES (WhatsApp y plataforma)
-- =====================================================================
CREATE TABLE notificaciones (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  destinatario_id     BIGINT UNSIGNED NOT NULL,              -- usuario destino
  canal               ENUM('whatsapp','plataforma') NOT NULL,
  tipo                VARCHAR(60)  NOT NULL,                 -- 'caso_nuevo','cita_confirmada','reasignacion',...
  prioridad           ENUM('normal','alta','maxima') NOT NULL DEFAULT 'normal',
  mensaje             TEXT         NULL,
  caso_id             BIGINT UNSIGNED NULL,                  -- referencia opcional
  cita_id             BIGINT UNSIGNED NULL,
  estado              ENUM('pendiente','enviada','entregada','fallida','leida') NOT NULL DEFAULT 'pendiente',
  enviada_en          DATETIME     NULL,
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_destino (destinatario_id, estado),
  CONSTRAINT fk_notif_destino FOREIGN KEY (destinatario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_notif_caso FOREIGN KEY (caso_id) REFERENCES casos_urgencia(id),
  CONSTRAINT fk_notif_cita FOREIGN KEY (cita_id) REFERENCES citas(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- 14. LOG_EVENTOS (trazabilidad central de acciones clínicas críticas, R6)
--     Registra: clasificación, agendamiento, reasignación, aceptación de
--     consentimiento, verificación de médico, cancelaciones, etc.
-- =====================================================================
CREATE TABLE log_eventos (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id          BIGINT UNSIGNED NULL,                  -- quién ejecutó (NULL si es el motor automático)
  accion              VARCHAR(60)  NOT NULL,                 -- 'clasificar_triage','agendar','reasignar',...
  entidad             VARCHAR(40)  NOT NULL,                 -- 'caso','cita','medico','consentimiento',...
  entidad_id          BIGINT UNSIGNED NULL,
  detalle             JSON         NULL,                     -- antes/después u otros datos del evento
  creado_en           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_log_entidad (entidad, entidad_id),
  KEY idx_log_usuario (usuario_id),
  KEY idx_log_fecha (creado_en),
  CONSTRAINT fk_log_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- NOTAS DE IMPLEMENTACIÓN (para la IA de código)
--  1. Contraseña inicial = documento, con debe_cambiar_pass=1; forzar cambio
--     en el primer login y poner debe_cambiar_pass=0 al cambiarla (R11).
--  2. bandera_roja se calcula al guardar el caso: TRUE si algún sintoma
--     marcado tiene es_bandera_roja=1. En ese caso, mostrar aviso 123 y
--     crear notificación prioridad 'maxima' (R1).
--  3. Orden de la cola para agendamiento automático: ORDER BY
--     COALESCE(nivel_triage_oficial, urgencia_percibida) ASC, solicitado_en ASC (R8).
--  4. "Médico disponible más temprano": seleccionar disponibilidad con
--     estado='publicada' ORDER BY fecha, hora_inicio (R3). Al agendar,
--     marcar la franja como 'ocupada'.
--  5. Sin disponibilidad: el caso permanece 'clasificado' en espera; un
--     proceso reintenta agendar cuando aparezcan franjas (R9).
--  6. Al crear una cita, fijar bloqueo_cambios_en = fecha_hora - 3 días;
--     rechazar reagendar/cancelar después de esa marca (R10).
--  7. Registrar en log_eventos toda clasificación, agendamiento,
--     reasignación, verificación y aceptación de consentimiento (R6).
--  8. Reasignación por la bolsa: nueva cita con reasignada_desde = cita
--     original; marcar la original como 'reasignada' (R5).
-- =====================================================================
