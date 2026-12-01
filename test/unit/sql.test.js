import { describe, expect, it } from 'vitest';
import { dividirSentencias } from '../../src/db/sql.js';

describe('dividirSentencias', () => {
  it('separa sentencias por punto y coma', () => {
    expect(dividirSentencias('SELECT 1; SELECT 2;\nSELECT 3')).toEqual([
      'SELECT 1',
      'SELECT 2',
      'SELECT 3',
    ]);
  });

  it('no corta en un punto y coma dentro de una cadena (caso real del esquema original)', () => {
    const sql =
      "INSERT INTO t (a,b) VALUES (1,'Atención inmediata; riesgo vital'),(2,'Otra');\nSELECT 1;";
    expect(dividirSentencias(sql)).toEqual([
      "INSERT INTO t (a,b) VALUES (1,'Atención inmediata; riesgo vital'),(2,'Otra')",
      'SELECT 1',
    ]);
  });

  it('ignora comentarios de línea y de bloque, aunque tengan punto y coma', () => {
    const sql = `-- comentario; con punto y coma
CREATE TABLE t (
  documento VARCHAR(30) NOT NULL,  -- identidad; también usuario
  /* bloque; */ x INT # otro; comentario
);`;
    const [sentencia] = dividirSentencias(sql);
    expect(dividirSentencias(sql)).toHaveLength(1);
    expect(sentencia).toContain('CREATE TABLE t');
    expect(sentencia).not.toContain('identidad');
    expect(sentencia).not.toContain('bloque');
  });

  it('respeta comillas escapadas, duplicadas e identificadores entre comillas invertidas', () => {
    const sql = "SELECT 'it''s; ok', 'a\\'b;c', `col;umna` FROM t; SELECT 2";
    expect(dividirSentencias(sql)).toEqual([
      "SELECT 'it''s; ok', 'a\\'b;c', `col;umna` FROM t",
      'SELECT 2',
    ]);
  });

  it('no confunde "--" sin espacio con un comentario', () => {
    expect(dividirSentencias('SELECT 5--3; SELECT 1')).toEqual(['SELECT 5--3', 'SELECT 1']);
  });

  it('devuelve una lista vacía si solo hay comentarios o espacios', () => {
    expect(dividirSentencias('-- nada\n  \n/* nada */')).toEqual([]);
  });
});
