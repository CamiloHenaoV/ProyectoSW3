# Citas Médicas — Piedrazul

Aplicación web para la reserva autónoma de citas médicas y de terapia del centro Piedrazul. Los pacientes agendan su cita en línea, los agendadores consultan la agenda de cada profesional y el administrador define la disponibilidad y la configuración de atención de cada médico o terapista.

Proyecto del curso Ingeniería de Software III — Universidad del Cauca, Facultad de Ingeniería Electrónica y Telecomunicaciones, Programa de Ingeniería de Sistemas (2026-2).

---

## Contenido

1. [Descripción general](#1-descripción-general)
2. [Tecnologías](#2-tecnologías)
3. [Arquitectura](#3-arquitectura)
4. [Estructura del repositorio](#4-estructura-del-repositorio)
5. [Cómo ejecutar el proyecto](#5-cómo-ejecutar-el-proyecto)
6. [API REST](#6-api-rest)
7. [Release 1 — Primer corte](#7-release-1--primer-corte)
8. [Release 2 — Segundo corte](#8-release-2--segundo-corte)
9. [Release 3 — Tercer corte](#9-release-3--tercer-corte)


---

## 1. Descripción general

### ¿Qué problema resuelve?

Hoy las citas se coordinan en gran parte por WhatsApp y llamadas manuales. Ese flujo es lento, depende de la disponibilidad de una persona para responder y no ofrece una vista clara de la agenda. Esta aplicación centraliza el proceso para que el paciente pueda reservar de forma autónoma y el personal pueda consultar la agenda de manera más ordenada.

- El paciente se registra, inicia sesión, revisa la disponibilidad real y agenda su cita en pocos pasos.
- El agendador consulta las citas de un médico o terapista en una fecha determinada.
- El administrador configura la disponibilidad de cada profesional: días de atención, franja horaria, intervalo entre citas y cuántas semanas hacia adelante se habilita la agenda.

Las franjas que ve el paciente se calculan automáticamente según la configuración del profesional y las citas ya reservadas.

### Roles

| Rol | Qué puede hacer | Pantalla de inicio |
|---|---|---|
| Paciente | Registrarse, iniciar sesión, agendar citas y ver sus citas | /agendar |
| Agendador | Listar y exportar las citas de un médico o terapista por fecha; consultar el historial de un paciente por cédula | /citas |
| Médico / Terapista | Consultar y exportar su propia agenda; consultar el historial de un paciente por cédula; generar el reporte gráfico de citas por mes | /citas |
| Administrador | Configurar la disponibilidad de cada profesional, consultar agendas, historiales y el reporte de citas por mes | /admin/configuracion |

### Pantallas

| Ruta | Descripción | Acceso |
|---|---|---|
| /login | Inicio de sesión | Público |
| /registro | Registro de paciente | Público |
| /agendar | Elegir médico, fecha y franja; confirmar la cita | Paciente |
| /mis-citas | Historial de citas del paciente | Paciente |
| /citas | Listado de citas por médico y fecha, con exportación a CSV | Agendador, Médico, Terapista, Administrador |
| /historial | Historial de citas de un paciente por cédula | Agendador, Médico, Terapista, Administrador |
| /reportes | Reporte gráfico de cantidad de citas por mes y profesional en un año (RF7) | Médico, Terapista, Administrador |
| /admin/configuracion | Parámetros de agendamiento por médico | Administrador |
| /no-autorizado | Aviso cuando el rol no tiene acceso a una sección | Autenticado |

---

## 2. Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | Angular 21, TypeScript, SCSS |
| Diseño de UI | Atomic Design (atoms → molecules → organisms → templates → pages) |
| Backend | ASP.NET Core (.NET 10) con API REST |
| Persistencia | MongoDB con MongoDB.Driver |
| Seguridad | Keycloak 26 (OIDC, Authorization Code + PKCE), JWT Bearer y autorización por roles |
| Infraestructura local | Docker Compose para MongoDB, Mongo Express y Keycloak |

---

## 3. Arquitectura

El backend se implementa como un monolito modular: un único despliegue, pero dividido en módulos con límites claros. Cada módulo tiene sus capas Domain, Application, Infrastructure y Api, y se registra desde un punto de entrada común en Program.cs. Esto permite mantener una separación de responsabilidades sin introducir un sistema distribuido pesado para un proyecto de este alcance.

Los módulos no se acceden entre sí mediante sus repositorios directamente, sino a través de interfaces públicas de la capa Application. Por ejemplo, Scheduling consulta la disponibilidad o configuración de un profesional a través de IConfiguracionService.

```mermaid
flowchart LR
    U[Usuario<br/>Paciente / Agendador / Admin] --> SPA

    subgraph Navegador
        SPA[SPA Angular 21<br/>Atomic Design]
    end

    SPA -- "HTTP/JSON + JWT" --> API

    subgraph API["API ASP.NET Core — monolito modular"]
        direction TB
        SCH[Módulo Scheduling<br/>citas, médicos, franjas]
        CFG[Módulo Configuration<br/>parámetros de agendamiento]
        PAT[Módulo Patients<br/>registro y autenticación]
        SHR[Shared<br/>Mongo, repositorio genérico, seguridad JWT]
        SCH -- "IConfiguracionService" --> CFG
        SCH --> SHR
        CFG --> SHR
        PAT --> SHR
    end

    API -- "MongoDB.Driver" --> DB[(MongoDB)]
```

### Patrones y principios aplicados

| Patrón / principio | Dónde | Para qué |
|---|---|---|
| Repository | Shared/Infrastructure/MongoRepository<T> y repositorios por entidad | Aislar el dominio del detalle de persistencia |
| Strategy | IGeneradorFranjasStrategy / FranjasFijasStrategy | Cambiar el algoritmo de cálculo de franjas sin tocar la lógica principal |
| Inyección de dependencias | Servicios del backend | Reducir acoplamiento y mejorar la prueba automática |
| Módulos de aplicación | SchedulingModule, ConfigurationModule, PatientsModule | Encapsular el registro y las responsabilidades de cada área |
| Options Pattern | MongoDbSettings, JwtSettings | Configuración tipada e inyectable |
| DTO | Application/Dtos | Separar el contrato de API de los modelos de persistencia |
| Interceptor | authInterceptor en Angular | Adjuntar el token JWT a las peticiones sin repetir lógica |
| Atomic Design | frontend/src/app/shared | Componentes reutilizables con una sola responsabilidad |

---

## 4. Estructura del repositorio

```text
.
├── backend/
│   └── CitasMedicas.Api/
│       ├── Modules/
│       │   ├── Scheduling/        # citas, médicos y generación de franjas
│       │   ├── Configuration/     # configuración del agendamiento
│       │   └── Patients/          # registro, autenticación y roles
│       ├── Shared/
│       │   ├── Infrastructure/    # Mongo, repositorio base y convenios
│       │   └── Security/          # JWT y definición de roles
│       ├── Program.cs             # composición de dependencias
│       └── ...
├── frontend/
│   └── src/app/
│       ├── core/                 # modelos, servicios y autenticación
│       ├── pages/                # pantallas por caso de uso
│       └── shared/               # atoms, molecules, organisms, templates
├── keycloak/                     # realm piedrazul (roles, clientes y usuarios de prueba)
├── docs/                         # contratos de API del segundo corte
├── mongo-init/                   # script de limpieza y carga de datos de prueba
├── docker-compose.yml            # MongoDB, Mongo Express y Keycloak
├── CitasMedicas.slnx             # solución del proyecto
├── README.md                     # documentación principal
└── .gitignore
```

---

## 5. Cómo ejecutar el proyecto

### Requisitos

- .NET SDK 10
- Node.js LTS y npm
- MongoDB local con Docker o una instancia remota de MongoDB Atlas

### 1) Base de datos

#### Opción A: MongoDB local con Docker

```bash
docker compose up -d
```

Esto levanta MongoDB en localhost:27017, Mongo Express en http://localhost:8081 y Keycloak en http://localhost:8080 (consola de administración: `admin` / `admin`, solo desarrollo). Keycloak importa automáticamente el realm `piedrazul` desde `keycloak/realm-piedrazul.json`. Para cargar los datos de prueba:

```bash
docker exec -i piedrazul-mongo mongosh --quiet < mongo-init/reset-and-seed.js
```

> Este script borra y recrea las colecciones principales del sistema; úsalo solo en desarrollo.

#### Opción B: MongoDB Atlas

Crea un clúster, un usuario de base de datos y copia la cadena de conexión. Luego ejecuta el script de inicialización contra esa base para cargar los datos de prueba.

### 2) Backend

Los secretos no se guardan en el repositorio; cada entorno define sus valores con user-secrets.

```bash
cd backend/CitasMedicas.Api

dotnet user-secrets set "MongoDbSettings:ConnectionString" "<URI de MongoDB Atlas>"

dotnet run --launch-profile http
```

En desarrollo, la API valida los JWT con el realm Keycloak `piedrazul` (`http://localhost:8080/realms/piedrazul`) y la audiencia `piedrazul-api`, valores configurados en `appsettings.Development.json`. El registro usa la pantalla hospedada de Keycloak; el backend no necesita un secreto de cliente para crear usuarios.

Para Cloud-IAM, activa **User registration** y desactiva **Verify email** en el realm `piedrazul-keycloak`. Agrega el rol de realm `Paciente` a los roles predeterminados y confirma que los scopes `email`, `profile` y sus claims `given_name`/`family_name` estén disponibles para el cliente. El nombre y apellido del perfil se guardan desde esos claims; el formulario posterior solo solicita cédula y teléfono, y al guardar redirige al dashboard del paciente. Los usuarios podrán completar un perfil nuevo con su sesión de Keycloak sin recibir un correo de verificación. Por seguridad, un perfil MongoDB existente o pendiente solo se vincula cuando el correo de Keycloak está verificado; de lo contrario, la API rechaza esa vinculación. En `Clients → piedrazul-frontend → Settings → Valid redirect URIs`, permite `https://proyecto-sw-3-dusky.vercel.app/login`, `https://proyecto-sw-3-dusky.vercel.app/registro/perfil` y `https://proyecto-sw-3-dusky.vercel.app/silent-check-sso.html`; para desarrollo agrega las rutas equivalentes con `http://localhost:4200`.

Si `Keycloak:Authority` no está configurado, la API usa el esquema JWT local del primer corte y requiere `JwtSettings:Key` de al menos 32 caracteres.

La API queda en http://localhost:5039. La documentación OpenAPI se expose en http://localhost:5039/openapi/v1.json.

### 3) Frontend

```bash
cd frontend
npm install
npm start
```

La aplicación queda en http://localhost:4200. La URL de la API se configura en frontend/src/environments/environment.ts.

### 4) Usuarios de prueba

Desde el segundo corte los usuarios viven en Keycloak (ver la tabla en [frontend/README.md](frontend/README.md#usuarios-de-prueba)). La tabla siguiente corresponde al login propio del primer corte y al seed de MongoDB:

| Rol | Correo | Contraseña |
|---|---|---|
| Paciente | paciente@example.com | Paciente123 |
| Agendador | agendador@example.com | Agendador123 |
| Administrador | admin@example.com | Admin123 |

También se crean médicos de ejemplo con su configuración inicial para que la agenda pueda calcular franjas disponibles.

### 5) Pruebas

```bash
# Frontend
cd frontend
npm ci
npm test -- --watch=false
npm run build

# Backend
dotnet test backend/CitasMedicas.Api.Tests/CitasMedicas.Api.Tests.csproj --configuration Release
```

El backend incluye pruebas unitarias y pruebas de integración HTTP con `WebApplicationFactory`; estas últimas ejercitan rutas, autorización y serialización sin requerir Keycloak ni MongoDB. El workflow de GitHub Actions (`.github/workflows/ci.yml`) ejecuta las pruebas y compilaciones en cada pull request y push.

La suite Playwright completa la pirámide con recorridos de sistema y aceptación contra Angular, la API real, Keycloak y MongoDB. Desde `frontend/`, ejecuta `npx playwright install chromium` (una vez) y `npm run test:e2e`. La preparación usa únicamente la base local aislada `piedrazul_e2e`; el informe se genera en `frontend/playwright-report/`. GitHub Actions corre también estos E2E y conserva el informe como artefacto `playwright-e2e-report`. El resumen de resultados está en [runtime-validation-report.md](docs/reportes/runtime-validation-report.md).

### 6) Despliegue

La configuración y las variables necesarias para Vercel, Render, MongoDB Atlas y Keycloak están en [docs/despliegue-vercel-render.md](docs/despliegue-vercel-render.md). No se deben guardar secretos de producción en el repositorio.

---

## 6. API REST

Todas las rutas cuelgan de /api. Salvo las rutas públicas, requieren el encabezado Authorization: Bearer <token>.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | /auth/login | Público | Inicio de sesión y emisión del JWT |
| POST | /pacientes/registro | Paciente autenticado | Completa un perfil nuevo o vincula un perfil existente con correo verificado |
| GET | /pacientes/{id} | Autenticado | Consulta de datos del paciente |
| GET | /medicos | Autenticado | Lista de médicos y terapistas activos |
| GET | /medicos?incluirInactivos=true | Administrador | Lista todos los médicos y terapistas |
| PUT | /medicos/{medicoId}/estado | Administrador | Activa o desactiva un médico o terapista |
| GET | /citas?medicoId=&fecha= | Agendador, Administrador | Listado de citas por médico y fecha |
| GET | /citas/franjas-disponibles?medicoId=&fecha= | Autenticado | Cálculo de franjas disponibles |
| POST | /citas/agendar | Paciente | Registro de una cita |
| GET | /citas/mis-citas | Paciente | Citas del paciente autenticado |
| PUT | /citas/{id}/reagendar | Paciente (propia) | Cambia la fecha y la franja de una cita agendada |
| PUT | /citas/{id}/cancelar | Paciente (propia), Agendador, Administrador | Cancela una cita que no esté cancelada ni atendida. Cuerpo: `{ categoria: "Viaje" \| "Salud" \| "Trabajo" \| "Otro", motivo? }` (el motivo es obligatorio con «Otro») |
| GET | /politica-cancelacion | Usuario autenticado | Plazo mínimo de cancelación vigente, en horas (CR-01) |
| PUT | /politica-cancelacion | Administrador | Cambia el plazo: `{ horasAnticipacion }` entre 1 y 720 (CR-01) |
| DELETE | /citas/{id} | Administrador | Elimina una cita |
| GET | /reportes/citas-por-mes?anio=&incluirCanceladas=&medicoId= | Médico, Terapista, Administrador | Cantidad de citas por mes y profesional en un año (RF7) |
| GET | /configuracion | Administrador | Lista todas las configuraciones de médicos |
| GET | /configuracion/{medicoId} | Administrador | Consulta de configuración |
| PUT | /configuracion | Administrador | Creación o actualización de configuración |
| DELETE | /configuracion/{medicoId} | Administrador | Elimina la configuración de un médico |

Códigos de respuesta habituales: 200/201 para éxito, 400 para datos inválidos, 401 para sesión ausente o token vencido, 403 para permisos insuficientes, 404 para recursos no encontrados y 409 para reglas de negocio incumplidas.

---

## 7. Release 1 — Primer corte

Primera entrega del proyecto de curso. Incluye los tres requisitos funcionales de alto valor definidos en este corte, junto con la autenticación necesaria para que el agendamiento sea seguro.

### 7.1 Alcance

| Requisito | Descripción | Estado |
|---|---|---|
| RF1 | Listar las citas de un médico o terapista en una fecha | Implementado |
| RF2 | Registro de paciente y agendamiento por web con franja disponible | Implementado |
| RF3 | Configuración del administrador para disponibilidad por profesional | Implementado |
| Soporte | Inicio de sesión con JWT y control de acceso por rol | Implementado |
| Extra | Pantalla Mis citas para el paciente | Implementado |

### 7.2 Historias de usuario y criterios de aceptación

**HU-01 · Listar citas por médico y fecha (RF1)**
Como agendador de citas, quiero listar las citas de un profesional en una fecha determinada para ver el estado de la agenda.

- Dado que inicié sesión como Agendador o Administrador, cuando selecciono un médico y una fecha, entonces veo una tabla con los datos de cada cita.
- Dado que hay resultados, entonces las citas aparecen ordenadas por hora.
- Dado que no hay citas, entonces el sistema lo indica con un mensaje claro.
- Dado que soy Paciente, cuando intento acceder a esta vista, entonces el sistema me lo niega.

**HU-02 · Registro e inicio de sesión del paciente (RF2)**
Como paciente, quiero registrarme e iniciar sesión para poder agendar una cita de forma segura.

- Dado que completo el formulario con datos válidos, entonces se crea mi cuenta con rol Paciente.
- Dado que ya existe una cuenta con el mismo correo, entonces el sistema rechaza el registro con un mensaje claro.
- Dado que ingreso credenciales correctas, entonces inicio sesión y accedo al flujo de agendamiento.
- Dado que las credenciales son incorrectas, entonces el sistema responde con un error genérico.

**HU-03 · Agendar una cita (RF2)**
Como paciente, quiero agendar una cita desde la web viendo solo franjas disponibles.

- Dado que elegí un médico y una fecha, entonces el sistema muestra únicamente las franjas libres.
- Dado que una franja ya está ocupada, entonces no aparece como opción.
- Dado que la fecha excede la ventana permitida para ese profesional, entonces no se ofrecen franjas.
- Dado que confirmo la cita, entonces la cita queda registrada a mi nombre y aparece en Mis citas.

**HU-04 · Configurar la disponibilidad de los profesionales (RF3)**
Como administrador, quiero definir la disponibilidad del sistema para que el agendamiento se adapte a la agenda de cada profesional.

- Dado que soy Administrador, cuando selecciono un profesional, entonces veo su configuración actual.
- Dado que modifico días, horarios, intervalo y semanas habilitadas, cuando guardo, entonces la configuración queda almacenada.
- Dado que no soy Administrador, entonces no puedo consultar ni modificar la configuración.

### 7.3 Atributos de calidad prioritarios

#### Seguridad

| Elemento | Escenario |
|---|---|
| Contexto | Sistema con pacientes, agendadores y administrador |
| Estímulo | Un usuario sin el rol adecuado intenta acceder a una operación restringida |
| Respuesta | La API rechaza la solicitud con 401 o 403 validando el JWT y el rol |
| Medición | Se valida la autenticación y la autorización en el servidor; se evita guardar contraseñas en texto plano |
| Resultado esperado | Solo los roles autorizados acceden a cada operación |

#### Usabilidad

| Elemento | Escenario |
|---|---|
| Contexto | Un paciente quiere reservar una cita sin ayuda técnica |
| Estímulo | El paciente inicia sesión y elige médico, fecha y franja |
| Respuesta | El sistema guía la experiencia en pocos pasos y muestra solo horarios reales |
| Medición | La reserva se realiza con un flujo directo y claro |
| Resultado esperado | Agendar una cita es más simple y rápido que coordinarla por WhatsApp |

### 7.4 Diseño de software

- Modelo C4: los tres roles interactúan con la SPA; los contenedores son la SPA Angular, la API ASP.NET Core y la base MongoDB.
- Patrones de diseño: repository, strategy, inyección de dependencias y DTOs.
- Principios SOLID: responsabilidad única por servicio, dependencia de abstracciones y extensión del algoritmo de franjas sin modificar el servicio principal.

### 7.5 Pruebas

| Ámbito | Estado |
|---|---|
| Frontend | Pendiente: servicios, interceptor, guards y pruebas de UI |
| Backend — servicios clave | Verificado: pruebas unitarias de AuthService y CitaService en xUnit |
| Backend — estrategia de franjas | En revisión y ampliación |

En la validación del RNF3, xUnit reportó 77 pruebas del backend superadas; ver el [informe de ejecución](docs/reportes/runtime-validation-report.md).


### 7.6 Próximos pasos

- Cancelación y reprogramación de citas.
- Notificaciones al paciente por correo o mensajería.
- Límite de intentos de inicio de sesión.
- Almacenar el JWT en cookie HttpOnly en lugar de localStorage.
- Integración y despliegue continuos.



**Convención de commits:** [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) (`feat`, `fix`, `docs`, `test`, `chore`), con alcance opcional por requisito, por ejemplo `feat(RF2): registro de paciente`.

---

## 8. Release 2 — Segundo corte

### 8.1 Alcance

| Requisito | Descripción | Frontend |
|---|---|---|
| RF1 | Listar citas de un profesional por fecha, con filtros y cantidad | Implementado (filtros por estado y por paciente o cédula) |
| RF2 | Agendar por la web viendo las franjas disponibles | Implementado (disponibilidad semanal visible antes de elegir el día) |
| RF3 | Configurar la disponibilidad de cada profesional | Implementado (con validación en el formulario) |
| RF4 | Exportar las citas de un profesional y una fecha a CSV | Implementado (se genera en el navegador) |
| RF5 | Consultar el historial de citas de un paciente por cédula | Implementado (con autocompletado) |
| RNF1 | Autenticación y autorización con JWT emitidos por Keycloak | Implementado en el frontend; el realm se importa con Docker Compose |
| RNF2 | Pruebas con OWASP ZAP | Cabeceras de seguridad en el servidor de desarrollo y protección contra inyección en CSV |

### 8.2 Documentación

- [frontend/README.md](frontend/README.md): ejecución, arquitectura del frontend, patrones GoF, escenarios de calidad de seguridad y pruebas.

---

## 9. Release 3 — Tercer corte

### 9.1 Alcance

| Requisito | Descripción | Estado |
|---|---|---|
| RF7 | Reporte gráfico de cantidad de citas por mes y médico/terapista, eligiendo el año | Implementado (backend + frontend) |
| RF6 | Cancelación de citas por el paciente con justificación y anticipación mínima | Implementado |
| CR-01 | Regla de cancelación configurable: plazo en horas y justificación elegida de una lista | Implementado (backend + frontend) |
| CR-02 | Exportación de la jornada también a Excel (.xlsx) y PDF | Implementado (frontend) |
| RNF3 | Pirámide de pruebas: unitarias, integración HTTP, sistema y aceptación automatizadas | Implementado; E2E Playwright también se ejecuta en GitHub Actions |
| CI | Pruebas y compilaciones automáticas en cada push y pull request | Implementado en `.github/workflows/ci.yml` |
| CD | Despliegue al actualizar la rama conectada | No se configuró aquí; depende de conectar y configurar Vercel/Railway. Las pruebas E2E no despliegan a producción |
| Monitoreo | Monitoreo de la aplicación desplegada | Pendiente |

### 9.2 Historia de usuario

**HU-07 · Reporte gráfico de citas por mes y médico (RF7)**
Como médico o terapista, quiero generar un reporte gráfico de la cantidad de citas por mes y por profesional en un año para analizar la demanda de atención.

- Dado que inicié sesión como Médico, Terapista o Administrador, cuando abro «Reportes», entonces veo el reporte del año actual con un gráfico de barras: un grupo por mes y una barra por profesional.
- Dado que elijo otro año, entonces el gráfico, las cifras y la tabla se recalculan solo con las citas de ese año.
- Dado que elijo un profesional, entonces el reporte muestra únicamente sus citas, conservando el mismo color que tenía en el reporte general.
- Dado que no marco «Incluir citas canceladas», entonces las citas canceladas no se cuentan; al marcarlo, sí.
- Dado que paso el puntero o enfoco con el teclado un mes, entonces veo cuántas citas tuvo cada profesional en ese mes y el total.
- Dado que el año elegido no tiene citas, entonces el sistema lo indica con un mensaje en lugar de un gráfico vacío.
- Dado que necesito el reporte en papel o PDF, cuando pulso «Imprimir reporte», entonces se imprime sin el menú ni los filtros.
- Dado que soy Paciente o Agendador, cuando intento abrir `/reportes` o llamar `GET /api/reportes/citas-por-mes`, entonces el sistema me lo niega (pantalla «Sin permiso» y 403 en la API).

### 9.3 Diseño

```mermaid
flowchart LR
    P[pages/reporte-citas] --> RS[ReportesService]
    P --> G[organisms/grafico-barras-agrupadas]
    P --> T[organisms/tabla-reporte-citas]
    RS -- "GET /api/reportes/citas-por-mes" --> C[ReportesController]
    C --> S[ReporteCitasService]
    S --> R[IReporteCitasRepository]
    S --> M[IMedicoRepository]
    R -- "aggregate: $match + $group (médico, mes, estado)" --> DB[(MongoDB · citas)]
```

| Decisión | Por qué |
|---|---|
| La agregación se hace en MongoDB (`$match` por año + `$group` por médico, mes y estado) | La API recibe como máximo médicos × 12 × estados documentos, no todas las citas del año |
| `IReporteCitasRepository` separado de `ICitaRepository` (ISP) | Las consultas de lectura para reportes no obligan a los repositorios de escritura ni a sus dobles de prueba a implementarlas |
| `ReporteCitasService` separado de `CitaService` (SRP) | Consolidar conteos para un gráfico es una responsabilidad distinta del ciclo de vida de la cita |
| El gráfico es un organismo genérico (series + categorías), sin dependencias externas | Se puede reutilizar para otros reportes; no se agregó ninguna librería de gráficos al bundle |
| El color sigue al profesional, no a su posición | Filtrar por un profesional no le cambia el color; la paleta se validó para daltonismo |
| Tabla con los mismos datos debajo del gráfico | Los valores no dependen del color ni del puntero (accesibilidad) y se leen al imprimir |

### 9.4 Datos de prueba

`mongo-init/reset-and-seed.js` genera ahora un historial determinista de citas pasadas (año anterior y año actual hasta ayer) para los tres profesionales, respetando sus días y franjas, con ~12 % de canceladas. Así el reporte tiene datos para mostrar en la sustentación. La API simulada del frontend (`npm run mock-api`) también implementa el endpoint.

### 9.5 Pruebas

| Ámbito | Pruebas nuevas |
|---|---|
| Backend (xUnit) | `ReporteCitasServiceTests` (agrupación por mes, meses en cero, canceladas, filtro por médico, inactivos, rango de años) y `ReportesControllerTests` (roles autorizados, año por defecto, 400 y 404) |
| Frontend (Vitest) | Escala del eje, colores estables y agrupación en «Otros», resumen del reporte, geometría y tooltip del gráfico, parámetros del servicio y roles |

### 9.6 Solicitudes de cambio del cliente (CR-01 y CR-02)

**CR-01 · Regla de cancelación configurable.** El plazo dejó de estar quemado en el código:

- El administrador lo cambia en «Configuración → Política de cancelación» (por defecto 48 horas, entre 1 y 720). Se guarda en la colección `parametros_cancelacion`.
- `CitaService` lee el plazo en cada cancelación a través de `IPoliticaCancelacionService`, así que un cambio aplica de inmediato, sin volver a desplegar.
- `PoliticaCancelacion` (patrón Policy) recibe el plazo como parámetro y arma el mensaje con el plazo vigente, por ejemplo «48 horas (2 días)».
- La justificación se elige de una lista: Viaje, Salud, Trabajo u Otro. Con «Otro» el motivo escrito es obligatorio. Se guarda la categoría (`CategoriaCancelacion`) y el texto que se muestra (`MotivoCancelacion`).
- La cita cancelada libera su franja, igual que en RF6.

**CR-02 · Nuevo formato de exportación.** Se agregaron dos estrategias, `XlsxExportador` y `PdfExportador`, registradas en `ExportadorFactory`:

- No se modificó la pantalla de la agenda ni `ExportacionCitasService`.
- Los dos formatos usan las mismas columnas que el CSV (`COLUMNAS_JORNADA`).
- Se generan en el navegador sin librerías externas: el `.xlsx` es un ZIP de Office Open XML (`zip.ts`) y el PDF usa las fuentes estándar Helvetica.
- El único cambio fuera de las clases nuevas fue ampliar el tipo que devuelve `generar()` para aceptar contenido binario (`ContenidoExportado`).

| Ámbito | Pruebas nuevas o actualizadas |
|---|---|
| Backend (xUnit) | `PoliticaCancelacionServiceTests`: valor por defecto, guardado, rango 1–720, descripción del plazo y regla con varios plazos. En `CitaServiceTests`: plazos de 1, 24, 48 y 72 h, mensaje con el plazo vigente, cambio de plazo que aplica de inmediato, categorías, «Otro» con y sin motivo. En `CitasControllerTests`: la categoría llega al servicio. |
| Frontend (Vitest) | Utilidades de cancelación con varios plazos; justificación de lista; `PoliticaCancelacionService`; formulario del administrador; «Mis citas» con 12, 48 y 240 h; tabla de citas; ZIP (CRC-32 y estructura); `.xlsx` con los mismos datos que el CSV; PDF bien formado (xref, longitudes, paginación, escapes); fábrica y descarga de los nuevos formatos. |
