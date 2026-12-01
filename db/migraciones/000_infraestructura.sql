-- =====================================================================
--  000 · Infraestructura de la app (Fase 0)
--  Va antes del esquema original (001, intacto) porque el tick la necesita desde la Fase 0.
--  La tabla schema_migraciones la crea el propio migrador.
-- =====================================================================

-- Latido de los trabajos en segundo plano (02 §6). /salud/lista responde 503 si el último ciclo
-- tiene más de LATIDO_MAX_MIN minutos (prueba TK-04). Alimenta el indicador O-03.
CREATE TABLE IF NOT EXISTS trabajos_latido (
  trabajo           VARCHAR(60)  NOT NULL,             -- 'ciclo' = ciclo completo del ejecutor
  ultima_ejecucion  DATETIME(3)  NOT NULL,
  duracion_ms       INT UNSIGNED NOT NULL,
  resultado         VARCHAR(20)  NOT NULL,             -- 'ok' | 'con_errores' | 'pospuesto'
  detalle           JSON         NULL,                 -- origen del ciclo y resultado de cada trabajo
  PRIMARY KEY (trabajo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
