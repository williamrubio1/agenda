/**
 * Informe del entorno para la Fase 0 (04, "npm run diagnostico-entorno"). Responde lo que
 * Hostinger no documenta:
 * - motor y versión de la BD, límite de conexiones y permisos (P-07, 02 §1);
 * - proxies delante de la app, para fijar `trust proxy` (02 §9, SE-07);
 * - PID del proceso: varios PID distintos en llamadas seguidas = varios procesos de la app;
 * - escritura, disco e inodos de RUTA_ARCHIVOS (O-05);
 * - si los binarios de argon2 y sharp cargan en este servidor (02 §12).
 * Nunca incluye contraseñas: SHOW GRANTS se redacta.
 */
import fs from 'node:fs';
import os from 'node:os';
import { rutaArchivosEscribible } from '../archivos/rutaArchivos.js';
import { consultar } from '../db/pool.js';

/**
 * @param {() => Promise<unknown>} fn
 * @returns {Promise<unknown>}
 */
async function intentar(fn) {
  try {
    return await fn();
  } catch (error) {
    return { error: String(error?.message ?? error).slice(0, 300) };
  }
}

/** @param {string} modulo */
async function cargable(modulo) {
  try {
    await import(modulo);
    return 'ok';
  } catch (error) {
    return `falla: ${String(error?.message ?? error).slice(0, 200)}`;
  }
}

/** @param {number} bytes */
const gb = (bytes) => Math.round((bytes / 1024 ** 3) * 100) / 100;

/**
 * @param {{
 *   pool: import('mysql2/promise').Pool,
 *   config: Pick<import('../config/index.js').Config, 'TRUST_PROXY' | 'MODO_TRABAJOS' | 'DB_CONEXIONES'>,
 *   rutaArchivos: string,
 *   dirApp: string,
 * }} dependencias
 */
export function crearDiagnostico({ pool, config, rutaArchivos, dirApp }) {
  /** @param {import('express').Request} req */
  return async function diagnosticar(req) {
    const xff = req.get('x-forwarded-for');

    const bd = await intentar(async () => {
      const [fila] = await consultar(
        pool,
        `SELECT VERSION() AS version, @@max_connections AS max_connections,
                @@max_user_connections AS max_user_connections, @@session.time_zone AS zona_sesion,
                @@global.time_zone AS zona_global, @@sql_mode AS sql_mode, NOW() AS ahora_bd`,
      );
      const permisos = (await consultar(pool, 'SHOW GRANTS')).map((filaPermiso) =>
        String(Object.values(filaPermiso)[0]).replace(
          /IDENTIFIED BY (PASSWORD )?'[^']*'/gi,
          "IDENTIFIED BY '[redactado]'",
        ),
      );
      return {
        motor: /mariadb/i.test(String(fila.version)) ? 'MariaDB' : 'MySQL',
        ...fila,
        pool_configurado: config.DB_CONEXIONES,
        permisos,
      };
    });

    const disco = await intentar(async () => {
      const s = await fs.promises.statfs(rutaArchivos);
      const total = s.blocks * s.bsize;
      const libre = s.bavail * s.bsize;
      return {
        total_gb: gb(total),
        libre_gb: gb(libre),
        uso_pct: total ? Math.round(((total - libre) / total) * 100) : null,
        inodos_total: s.files,
        inodos_libres: s.ffree,
        inodos_uso_pct: s.files ? Math.round(((s.files - s.ffree) / s.files) * 100) : null,
        nota: 'Es el sistema de archivos; la cuota del plan se revisa en hPanel',
      };
    });

    return {
      generado_en: new Date().toISOString(),
      proceso: {
        node: process.version,
        pid: process.pid,
        plataforma: `${process.platform} ${process.arch}`,
        tiempo_activo_s: Math.round(process.uptime()),
        memoria_rss_mb: Math.round(process.memoryUsage().rss / 1024 ** 2),
        tz: process.env.TZ ?? null,
        hora_local: new Date().toString(),
        cpus: os.cpus().length,
        dir_app: dirApp,
        modo_trabajos: config.MODO_TRABAJOS,
      },
      proxy: {
        trust_proxy_configurado: config.TRUST_PROXY,
        ip_calculada: req.ip,
        ips: req.ips,
        x_forwarded_for: xff ?? null,
        saltos_x_forwarded_for: xff ? xff.split(',').length : 0,
        x_forwarded_proto: req.get('x-forwarded-proto') ?? null,
        protocolo: req.protocol,
      },
      bd,
      archivos: { ruta: rutaArchivos, escribible: rutaArchivosEscribible(rutaArchivos), disco },
      modulos_nativos: { argon2: await cargable('argon2'), sharp: await cargable('sharp') },
    };
  };
}
