/**
 * Carpeta de fotos de pacientes y documentos de médicos (P-27, D13).
 * Debe quedar FUERA de la carpeta de la app: Hostinger sobrescribe esa carpeta en cada despliegue
 * y lo que hubiera allí se pierde.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ErrorConfiguracion } from '../config/index.js';

/**
 * Expande "~" a la carpeta personal, para escribir la ruta igual en Hostinger y en local.
 * @param {string} ruta
 */
export function resolverRuta(ruta) {
  if (ruta === '~' || ruta.startsWith('~/') || ruta.startsWith('~\\')) {
    return path.join(os.homedir(), ruta.slice(1));
  }
  return path.resolve(ruta);
}

/**
 * @param {string} destino
 * @param {string} dirApp
 */
function estaDentro(destino, dirApp) {
  const relativa = path.relative(path.resolve(dirApp), destino);
  return (
    relativa === '' ||
    (relativa !== '..' && !relativa.startsWith(`..${path.sep}`) && !path.isAbsolute(relativa))
  );
}

/**
 * Prueba escribir y borrar un archivo: es la única comprobación fiable en Linux y en Windows.
 * @param {string} destino
 */
function probarEscritura(destino) {
  const prueba = path.join(destino, `.prueba-escritura-${process.pid}`);
  fs.writeFileSync(prueba, 'ok');
  fs.rmSync(prueba);
}

/**
 * Valida RUTA_ARCHIVOS al arrancar (prueba AR-06): fuera de la app, existente (la crea si falta)
 * y con permiso de escritura. Si algo falla, la app no arranca.
 * @param {string} ruta
 * @param {string} dirApp
 * @returns {string} Ruta absoluta.
 */
export function prepararRutaArchivos(ruta, dirApp) {
  const destino = resolverRuta(ruta);
  if (estaDentro(destino, dirApp)) {
    throw new ErrorConfiguracion(
      'RUTA_ARCHIVOS: debe estar fuera de la carpeta de la app, porque Hostinger la sobrescribe en cada despliegue',
    );
  }
  try {
    fs.mkdirSync(destino, { recursive: true });
    probarEscritura(destino);
  } catch (error) {
    throw new ErrorConfiguracion(
      `RUTA_ARCHIVOS: no se puede escribir en la carpeta (${error.code ?? error.message})`,
    );
  }
  return destino;
}

/**
 * Comprobación para /salud/lista: no lanza, responde sí o no.
 * @param {string} destino
 */
export function rutaArchivosEscribible(destino) {
  try {
    probarEscritura(destino);
    return true;
  } catch {
    return false;
  }
}
