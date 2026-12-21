# E2E (Playwright)

Tests end-to-end de los catálogos: **Cultivos, Labores, Costos, Insumos y Seguros**
(crear → editar → desactivar), como admin y como asesor, y acceso denegado como
productor.

## Cuentas (secretos)

Las credenciales **nunca** van en el repo:

- **GitHub (CI)**: Secrets `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`,
  `E2E_ASESOR_EMAIL`, `E2E_ASESOR_PASSWORD`, `E2E_PRODUCTOR_EMAIL`,
  `E2E_PRODUCTOR_PASSWORD` (y `VITE_FIREBASE_*` / `VITE_API_URL` o Vars
  `E2E_API_URL`).
- **Local**: copiar `.env.local.example` → `.env.local` (gitignoreado) y
  completar. Playwright lo lee desde `e2e/support/env.ts`.

Las tres cuentas deben existir en Firebase Auth, estar verificadas y tener su
documento en Firestore (`usuarios/{uid}` con roles/permisos e `idEmpresas`),
igual que cualquier usuario real. El global setup hace login real por UI para
cada rol y guarda el `storageState` en `e2e/.auth/` (gitignoreado).

## Datos de prueba y limpieza

- Cada corrida usa un prefijo único (`E2E_RUN_PREFIX`, ej: `E2E-m1abc2`), que
  genera `playwright.config.ts` al arrancar.
- **Seed**: al inicio se limpia por prefijo y se asegura una categoría de
  insumos E2E vía API (sys-admin).
- **Limpieza**: `afterAll` por spec + **global teardown** (corre aunque falle
  un test) desactivan (`activo=false`) todo ítem cuyo nombre empieza con el
  prefijo, usando el token de sys-admin. No hay borrado físico de catálogos.

## Correr

```bash
pnpm exec playwright install chromium   # primera vez
cp .env.local.example .env.local        # completar cuentas y Firebase
pnpm test:e2e
pnpm test:e2e --project=admin           # sólo un rol
```

Por defecto levanta el front con `pnpm dev` apuntando a `E2E_API_URL`
(default `http://localhost:3063/api`). Para correr contra un backend ya
levantado, definir `E2E_BASE_URL` (externa) y no levanta webServer.

## CI (PR a main)

`.github/workflows/pr-tests.yml`:

- Job **unit** (UI): Vitest + build.
- Job **e2e**: Playwright contra `E2E_API_URL` (staging/prod desplegado),
  con las cuentas de Secrets. Sube el reporte HTML como artefacto.
- En el repo **API**, `.github/workflows/pr-tests.yml` corre Jest + build en
  cada PR a `main`.
