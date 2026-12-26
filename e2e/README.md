# E2E (Playwright)

Tests end-to-end de los catálogos: **Cultivos, Labores, Costos, Insumos y Seguros**
(crear → editar → desactivar), **Productores** (crear → renombrar) y **Lotes**
(crear con campo nuevo → editar → desactivar), como **asesor**, y acceso
denegado como productor. Más los tests **mock de admin** (ver abajo), que
simulan la vista sys-admin sin backend ni credenciales reales.

## Tests mock de admin (`mock/`)

El comportamiento de sys-admin no se testea contra entornos reales (nada de
credenciales admin en CI). En su lugar, el proyecto `mock-admin` intercepta
**toda** la red de la página con `page.route()` (`mock/support/mock-backend.ts`):

- Firebase Auth (`identitytoolkit`/`securetoken`) → login simulado con un JWT
  bien formado para el SDK.
- `/api/*` → fixtures en memoria; cada request queda registrada para asertar
  (ej: que el alta de cultivo mande `alcance: 'global'`).
- Sólo pasa el dev server local (`127.0.0.1`); cualquier otro host se aborta.

Corren contra el front local (`webServer`), sin `.env.local` ni secrets:

```bash
pnpm test:e2e --project=mock-admin
```

## Cuentas (secretos)

Las credenciales **nunca** van en el repo. Y **sin cuenta admin**: a propósito
no hay credenciales sys-admin en CI (sería peligroso tenerlas en Secrets). El
comportamiento de admin se testea aparte (mocks/manual); acá sólo corren
cuentas de prueba sin privilegios, con acceso a una empresa test:

- **GitHub (CI)**: Secrets `E2E_ASESOR_EMAIL`, `E2E_ASESOR_PASSWORD`,
  `E2E_PRODUCTOR_EMAIL`, `E2E_PRODUCTOR_PASSWORD` (y `VITE_FIREBASE_*` /
  `VITE_API_URL` o Vars `E2E_API_URL`).
- **Local**: copiar `.env.local.example` → `.env.local` (gitignoreado) y
  completar. Playwright lo lee desde `e2e/support/env.ts`.

Ambas cuentas deben existir en Firebase Auth, estar verificadas y tener su
documento en Firestore (`usuarios/{uid}` con roles/permisos e `idEmpresas`),
igual que cualquier usuario real. Además, el backend destino necesita al
menos una categoría de insumo activa (las categorías las crea sys-admin;
no se siembra ninguna). Cada test real hace login por UI con la fixture
`sessionPage` (`e2e/support/session.ts`): el `storageState` no captura la
sesión de Firebase, que vive en IndexedDB.

## Datos de prueba y limpieza

- Cada corrida usa un prefijo único (`E2E_RUN_PREFIX`, ej: `E2E-m1abc2`), que
  genera `playwright.config.ts` al arrancar.
- **Limpieza**: `afterAll` por spec + **global teardown** (corre aunque falle
  un test) borran físicamente (`POST /e2e/limpiar`) todo ítem cuyo nombre
  empieza con el prefijo de la corrida, usando el token del asesor de prueba:
  el servidor sólo borra ítems E2E propios del asesor (sys-admin: cualquiera;
  referenciados: se saltean). Si la API destino todavía no tiene el endpoint,
  se cae al soft-delete histórico (`activo=false`).

## Correr

```bash
pnpm exec playwright install chromium   # primera vez
cp .env.local.example .env.local        # completar cuentas y Firebase
pnpm test:e2e
pnpm test:e2e --project=asesor          # sólo un rol
```

Por defecto levanta el front con Vite en `127.0.0.1:5173` apuntando a
`E2E_API_URL` (default `http://localhost:3063/api`). Para correr contra un
backend ya levantado, definir `E2E_BASE_URL` (externa) y no levanta webServer.
Los tests `mock-*` no necesitan cuentas ni backend: si sólo corren esos, el
global setup saltea la preparación real.

## CI (PR a main)

`.github/workflows/pr-tests.yml`:

- Job **unit** (UI): Vitest + build.
- Job **e2e-mock**: `--project=mock-admin` contra el front local con la API
  simulada. Sin secrets ni backend: es el gate determinista del PR.
- Job **e2e**: proyectos `asesor`/`productor` contra `E2E_API_URL`
  (staging/prod desplegado), con las cuentas de Secrets; se saltea en PRs
  desde forks. Sube el reporte HTML como artefacto.
- En el repo **API**, `.github/workflows/pr-tests.yml` corre Jest + build en
  cada PR a `main`.
