# agenda
Plataforma de agendamiento médico: triage asincrónico y agendamiento de urgencias de medicina general, con triage remoto por WhatsApp.

## Desarrollo local

Requisitos: Node 22 o 24 y Docker.

```sh
npm ci
docker compose up -d       # MySQL 8.4 (puerto 3307) y MariaDB 11.4 (puerto 3308)
cp .env.example .env       # y reemplace TICK_SECRETO por un valor generado
npm run migrar             # aplica db/migraciones a la BD local
npm run dev                # http://localhost:3000/salud
```

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias + integración en MySQL y MariaDB (requiere `docker compose up -d`) |
| `npm run test:unit` | Solo unitarias (no necesitan BD) |
| `npm run cobertura` | Pruebas con cobertura (mínimo 80 % de líneas; integración en MySQL) |
| `npm run lint` · `npm run format:check` · `npm run typecheck` | Calidad estática |
| `npm run migrar:staging` · `npm run diagnostico-entorno` | Contra staging, con `.env.staging` ([guía](docs/10-despliegue-hostinger.md)) |

La app arranca por `app.cjs` (entrada CommonJS que importa el código ESM), porque así la carga LiteSpeed en Hostinger.

## Documentación de diseño

0. [Prompt v2](docs/00-prompt-v2.md): objetivos del prompt original + decisiones; instrucción vigente para la IA de desarrollo
1. [Diagnóstico del prompt y del esquema](docs/01-diagnostico.md): hallazgos, cambios de BD aprobados y registro de decisiones
2. [Arquitectura recomendada](docs/02-arquitectura.md)
3. [Estrategia de pruebas](docs/03-estrategia-pruebas.md)
4. [Plan de fases revisado](docs/04-plan-fases.md)
5. [Catálogo de indicadores](docs/05-indicadores.md)
6. [Bot de WhatsApp y triage remoto](docs/06-bot-whatsapp.md)
7. [Ciberseguridad y modelo de amenazas](docs/07-seguridad.md)
8. [Trámites con terceros](docs/08-tramites.md): planificados, sin ejecutar
9. [Catálogo de mensajes](docs/09-catalogo-mensajes.md): plantillas, Flow, conversaciones y respuestas (borrador)
10. [Despliegue en Hostinger](docs/10-despliegue-hostinger.md): staging y prototipo, paso a paso

Insumos originales (documento funcional, prompt y esquema): [docs/insumos/](docs/insumos/).
