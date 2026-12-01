/** Rutas fijas del proyecto, calculadas desde la ubicación de este archivo. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Carpeta raíz de la app (donde está app.cjs). Hostinger la sobrescribe en cada despliegue. */
export const DIR_APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DIR_MIGRACIONES = path.join(DIR_APP, 'db', 'migraciones');
