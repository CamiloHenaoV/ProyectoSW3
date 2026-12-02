# Informe de validación de ejecución

**Generado:** 2026-11-30T00:02:49-05:00  
**Proyecto:** ProyectoSW3

## Resumen

| Validación | Estado | Código | Evidencia |
|---|---:|---:|---|
| Instalación limpia | PASS | 0 | `npm ci` |
| Pruebas unitarias frontend | PASS | 0 | 27 archivos, 116 pruebas |
| Pruebas backend | PASS | 0 | 77 pruebas unitarias e integración HTTP |
| TypeScript E2E | PASS | 0 | `npm run typecheck:e2e` |
| Build frontend producción | PASS | 0 | `npm run build` |
| Sistema y aceptación | PASS | 0 | 5 pruebas Playwright con Angular, API, MongoDB y Keycloak reales |

## Entorno y alcance

- Docker: disponible, servidor 29.8.0.
- Node.js: v24.21.0.
- Playwright: 1.65.1, Chromium instalado.
- .NET SDK: 10.0.401.
- Infraestructura local: MongoDB `mongo:7` y Keycloak 26.8.2.
- Datos E2E: solo se reinicia la base local aislada `piedrazul_e2e`; se crean y eliminan usuarios temporales de Keycloak.
- Los servicios productivos de Vercel, Railway y Cloud-IAM no se usan en las pruebas.

## Evidencia de recorridos Playwright

| Recorrido | Estado | Verificación |
|---|---:|---|
| Perfil paciente | PASS | Login, creación de perfil y consulta de «Mis citas» vacío desde la API real |
| Reserva de cita | PASS | Login, perfil, disponibilidad, reserva y lectura posterior de la cita |
| Configuración administrativa | PASS | Cambio de intervalo y comprobación después de recargar la aplicación |
| Autorización | PASS | Un paciente no accede a configuración administrativa |
| Acceso anónimo | PASS | La API responde 401 y la ruta protegida redirige al login |

**Ejecución:** `cd frontend && npm run test:e2e` — 5 pasaron, 0 fallaron, código 0.  
**Informe HTML:** `frontend/playwright-report/index.html` (se genera localmente y se adjunta como artefacto `playwright-e2e-report` en GitHub Actions).

## Veredicto

```text
environment:
  docker: AVAILABLE — 29.8.0
  node: AVAILABLE — v24.21.0
  playwright: AVAILABLE — 1.65.1 + Chromium
  infra-tier: PRIMARY(Docker-based) — MongoDB y Keycloak locales
  browser-tier: PRIMARY(Playwright)
startup: PASS — `npm run test:e2e`; API `/health` y frontend `http://localhost:4200` disponibles
integration: PASS — exit_code: 0, passed: 77, failed: 0, skipped: 0; WebApplicationFactory HTTP tests
e2e: PASS — exit_code: 0, passed: 5, failed: 0; perfil, reserva, persistencia y autorización
overall: PASS
```

La suite `WebApplicationFactory` valida integración HTTP con dependencias simuladas; la suite Playwright complementa esa cobertura usando MongoDB y Keycloak reales. El despliegue continuo no se configuró ni ejecutó en este cambio: depende de la conexión de rama y ajustes que haga el usuario en Vercel y Railway.
