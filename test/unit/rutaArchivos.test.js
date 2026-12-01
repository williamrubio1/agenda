import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  prepararRutaArchivos,
  resolverRuta,
  rutaArchivosEscribible,
} from '../../src/archivos/rutaArchivos.js';
import { ErrorConfiguracion } from '../../src/config/index.js';
import { DIR_APP } from '../../src/util/rutas.js';
import { carpetaTemporal } from '../apoyo/app.js';

describe('RUTA_ARCHIVOS (AR-06)', () => {
  it('dentro de la carpeta de la app → no arranca', () => {
    expect(() => prepararRutaArchivos(path.join(DIR_APP, 'archivos'), DIR_APP)).toThrow(
      ErrorConfiguracion,
    );
    expect(() => prepararRutaArchivos(DIR_APP, DIR_APP)).toThrow(/fuera de la carpeta/);
  });

  it('sin permiso de escritura (la ruta es un archivo, no una carpeta) → no arranca', () => {
    const archivo = path.join(carpetaTemporal(), 'no-es-carpeta');
    fs.writeFileSync(archivo, 'x');
    expect(() => prepararRutaArchivos(archivo, DIR_APP)).toThrow(/no se puede escribir/);
  });

  it('fuera de la app: la crea si falta y comprueba que se pueda escribir', () => {
    const destino = path.join(carpetaTemporal(), 'nueva', 'archivos');
    expect(prepararRutaArchivos(destino, DIR_APP)).toBe(destino);
    expect(fs.existsSync(destino)).toBe(true);
    expect(rutaArchivosEscribible(destino)).toBe(true);
    expect(fs.readdirSync(destino)).toEqual([]);
  });

  it('una carpeta hermana con nombre parecido no cuenta como "dentro"', () => {
    const base = carpetaTemporal();
    const dirApp = path.join(base, 'app');
    const hermana = path.join(base, 'app-archivos');
    expect(prepararRutaArchivos(hermana, dirApp)).toBe(hermana);
    expect(() => prepararRutaArchivos(path.join(dirApp, 'sub'), dirApp)).toThrow(
      ErrorConfiguracion,
    );
  });

  it('"~" se expande a la carpeta personal', () => {
    expect(resolverRuta('~/agenda_privado/archivos')).toBe(
      path.join(os.homedir(), 'agenda_privado', 'archivos'),
    );
  });

  it('rutaArchivosEscribible responde falso sin lanzar', () => {
    expect(rutaArchivosEscribible(path.join(carpetaTemporal(), 'no-existe'))).toBe(false);
  });
});
