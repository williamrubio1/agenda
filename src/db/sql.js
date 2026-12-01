/**
 * Divide un archivo SQL en sentencias, para ejecutarlas una a una con `multipleStatements`
 * desactivado.
 *
 * Ignora los punto y coma que están dentro de cadenas, identificadores entre comillas invertidas
 * y comentarios. Es necesario: el esquema original tiene "Atención inmediata; riesgo vital" dentro
 * de un INSERT y comentarios con punto y coma.
 *
 * @param {string} texto
 * @returns {string[]}
 */
export function dividirSentencias(texto) {
  const sentencias = [];
  let actual = '';
  /** @type {string | null} */
  let comilla = null;
  let i = 0;
  const n = texto.length;

  const cerrar = () => {
    const limpia = actual.trim();
    if (limpia) sentencias.push(limpia);
    actual = '';
  };

  while (i < n) {
    const c = texto[i];
    const siguiente = texto[i + 1];

    if (comilla) {
      actual += c;
      // Escape con barra invertida dentro de cadenas ('…\'…' o "…\"…").
      if (c === '\\' && comilla !== '`' && i + 1 < n) {
        actual += siguiente;
        i += 2;
        continue;
      }
      if (c === comilla) {
        // Comilla duplicada ('') = comilla literal; la cadena sigue.
        if (siguiente === comilla) {
          actual += siguiente;
          i += 2;
          continue;
        }
        comilla = null;
      }
      i += 1;
      continue;
    }

    // Comentario de línea: "-- " (con espacio o fin de línea) o "#".
    const esGuiones = c === '-' && siguiente === '-' && (i + 2 >= n || /\s/.test(texto[i + 2]));
    if (esGuiones || c === '#') {
      while (i < n && texto[i] !== '\n') i += 1;
      continue;
    }

    // Comentario de bloque.
    if (c === '/' && siguiente === '*') {
      const fin = texto.indexOf('*/', i + 2);
      i = fin === -1 ? n : fin + 2;
      actual += ' ';
      continue;
    }

    if (c === "'" || c === '"' || c === '`') {
      comilla = c;
      actual += c;
      i += 1;
      continue;
    }

    if (c === ';') {
      cerrar();
      i += 1;
      continue;
    }

    actual += c;
    i += 1;
  }

  cerrar();
  return sentencias;
}
