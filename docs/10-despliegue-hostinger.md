# 10 · Despliegue en el hosting gestionado de Hostinger

> **Staging:** `aienda.soluctiasas.com`, desde la rama `main`. Mientras la Fase 0 no tenga merge, apunta temporalmente a la rama `fase-0-andamiaje`.
> **Prototipo:** dominio por definir, desde la rama `prototipo` (Fase 11).
> Los pasos de hPanel los hace el dueño de la cuenta; es el mismo flujo de las apps Node que ya corren allí (por ejemplo, SSGT). **Ningún secreto se escribe en este repositorio.**

## 1. Antes de empezar

- El PR de la fase tiene el CI en verde.
- Genere un `TICK_SECRETO` propio para staging (y otro distinto para el prototipo):

  ```sh
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
  ```

## 2. Staging paso a paso

1. **Subdominio.** Cree `aienda.soluctiasas.com`, con SSL activo.
2. **Base de datos.** Cree una BD MySQL y su usuario, con todos los permisos sobre esa BD. Anote el nombre completo, que incluye el prefijo de la cuenta (`u…_`).
3. **App Node.js** desde GitHub: repositorio `williamrubio1/agenda`, rama `fase-0-andamiaje` (después del merge, `main`). Datos del formulario de despliegue:

   | Campo | Valor | Por qué |
   |---|---|---|
   | Framework preset | **Express** (si no aparece: *Other*) | La app es Express 5 sin paso de compilación |
   | Node version | **22.x** | Versión fijada en `package.json` (`engines`) y probada en el CI |
   | Root directory | **`./`** (raíz del repositorio, o vacío) | `package.json` y `app.cjs` están en la raíz del repo |
   | Package manager | **npm** | El repo trae `package-lock.json` |
   | Entry file | **`app.cjs`** | LiteSpeed carga la entrada con `require()`; con una entrada ESM la app no arranca (D10) |

   Si el formulario muestra *Build command* u *Output directory*, déjelos vacíos: no hay nada que compilar.
4. **Variables de entorno** de la app:

   | Variable | Valor en staging |
   |---|---|
   | `NODE_ENV` | `production` |
   | `LOG_NIVEL` | `info` |
   | `DB_HOST` | `127.0.0.1` (no `localhost`: resuelve a IPv6 y falla) |
   | `DB_PORT` | `3306` |
   | `DB_USER` · `DB_PASSWORD` · `DB_NAME` | Los del paso 2 |
   | `DB_CONEXIONES` | `5` (se ajusta con el diagnóstico, paso 9) |
   | `RUTA_ARCHIVOS` | `~/agenda_privado/staging/archivos`: fuera de la carpeta de la app, que Hostinger sobrescribe en cada despliegue. La app la crea si no existe |
   | `TICK_SECRETO` | El generado en el §1 |
   | `MODO_TRABAJOS` | `cron` |
   | `TRUST_PROXY` | `1` (se confirma con el diagnóstico) |
   | `LATIDO_MAX_MIN` | `3` |

   `PORT` lo asigna el hosting; no lo defina salvo que hPanel lo pida. Si falta o sobra una variable, la app no arranca y el registro de la app en hPanel nombra la variable.
5. **Migraciones desde su PC** (02 §10):
   1. En hPanel → Remote MySQL, permita su IP pública para esa BD.
   2. En la carpeta del repositorio cree `.env.staging` (no se versiona: `.gitignore` lo excluye):

      ```ini
      DB_HOST=<servidor MySQL remoto que muestra hPanel>
      DB_PORT=3306
      DB_USER=<usuario>
      DB_PASSWORD=<contraseña>
      DB_NAME=<base de datos>
      URL_BASE=https://aienda.soluctiasas.com
      TICK_SECRETO=<el mismo de las variables de la app>
      ```

   3. Ejecute `npm run migrar:staging`. Solo imprime versiones, nunca credenciales.
   4. Al terminar puede quitar su IP de Remote MySQL.
6. **Comprobación inicial:**
   - `https://aienda.soluctiasas.com/salud` → `{"estado":"ok"}`.
   - `/salud/lista` responde 503 con `latido: false` hasta que corra el primer tick. Es lo esperado.
7. **Cron cada minuto** (hPanel → Cron Jobs). Primero cree la carpeta `~/logs`. El registro guarda solo las fallas; los ciclos correctos quedan en la tabla `trabajos_latido`:

   ```sh
   curl -fsS -m 55 -o /dev/null -X POST -H "X-Tick-Token: <TICK_SECRETO>" https://aienda.soluctiasas.com/interno/tick 2>> ~/logs/agenda-staging-tick.log
   ```

   Si el servidor no tuviera `curl`, la misma llamada con PHP:

   ```sh
   php -r '$c=stream_context_create(["http"=>["method"=>"POST","header"=>"X-Tick-Token: <TICK_SECRETO>","timeout"=>55]]); if(@file_get_contents("https://aienda.soluctiasas.com/interno/tick",false,$c)===false){fwrite(STDERR,date("c")." tick falló\n");}' 2>> ~/logs/agenda-staging-tick.log
   ```

   El token queda escrito en el comando del cron, que solo ve el dueño de la cuenta en hPanel.
8. **Monitor externo** (UptimeRobot o Better Stack, plan gratuito):
   - monitor HTTPS a `https://aienda.soluctiasas.com/salud/lista` cada 5 minutos;
   - alerta por correo cuando no responda 200.

   Detecta en ≤ 5 min si el cron deja de correr (RS-07).
9. **Diagnóstico del entorno:** `npm run diagnostico-entorno` (usa `.env.staging`). Con el resultado se ajustan:

   | Dato | Para qué |
   |---|---|
   | Motor y versión de la BD | Imágenes de `docker-compose.yml` y de la matriz del CI |
   | `max_user_connections` | `DB_CONEXIONES` siempre por debajo |
   | Saltos de `X-Forwarded-For` | `TRUST_PROXY` (02 §9, SE-07) |
   | PID en 3 llamadas | Cuántos procesos de la app levanta el hosting |
   | `argon2` y `sharp` | Si sus binarios cargan; si no, se usan las alternativas de 02 §12 |
   | Disco e inodos | Línea base del indicador O-05 |

   El resultado se registra en 02 §1.
10. **Noche completa (criterio de salida de la Fase 0):**
    - a la mañana siguiente, el monitor externo no muestra caídas;
    - `~/logs/agenda-staging-tick.log` está vacío o solo tiene fallas aisladas y recuperadas;
    - `trabajos_latido` muestra un ciclo del último minuto.

    Como `/salud/lista` exige un latido de menos de 3 minutos, un monitor sin caídas prueba que no hubo huecos.

## 3. Despliegues siguientes

- Hostinger despliega desde la rama configurada (automáticamente o con el botón de desplegar).
- **Si el cambio trae una migración, se ejecuta `npm run migrar:staging` antes de desplegar.** Mientras falte, `/salud/lista` responde 503.
- Vuelta atrás: push del commit anterior a la rama (Hostinger borra los builds viejos).

## 4. Prototipo (Fase 11)

Igual que staging, pero con valores propios:
- dominio por definir y rama `prototipo`;
- BD, `TICK_SECRETO`, cron y monitor propios;
- `RUTA_ARCHIVOS=~/agenda_privado/prototipo/archivos`.

## 5. Problemas comunes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| Página 503 de Hostinger (`Server: hcdn`) en todas las rutas | La app no arrancó: variable faltante o inválida, `RUTA_ARCHIVOS` dentro de la app, o un archivo de entrada distinto de `app.cjs` | Revisar el registro de la app en hPanel: el error nombra la causa |
| `/salud` responde, pero `/salud/lista` da 503 | Una comprobación falló; la respuesta dice cuál | `bd`: credenciales o `DB_HOST` · `migraciones`: `npm run migrar:staging` · `archivos`: `RUTA_ARCHIVOS` · `latido`: el cron |
| El tick responde 401 | El token del cron no coincide con `TICK_SECRETO` | Copiar de nuevo el valor en ambos lados |
| El tick responde 202 | Ya había un ciclo corriendo | Normal si pasa a veces; si es constante, revisar ciclos que agotan los 45 s |
