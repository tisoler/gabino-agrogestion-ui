import { test as base, type Page } from '@playwright/test'
import { requireAccounts, type RoleKey } from './env'

/**
 * Fixture de sesión real: loguea por UI con la cuenta del rol del proyecto
 * (asesor/productor) antes de cada test.
 *
 * No se usa storageState: Firebase persiste la sesión en IndexedDB y el
 * storageState del headless shell no la captura (queda vacío), así que la
 * sesión no se restauraba entre tests.
 */
export const test = base.extend<{ sessionPage: Page }>({
  sessionPage: async ({ page }, use, testInfo) => {
    const role = testInfo.project.name as RoleKey
    const { email, password } = requireAccounts([role])[role]
    await page.goto('/login')
    await page.locator('#email').fill(email)
    await page.locator('#password').fill(password)
    await page.getByRole('button', { name: /iniciar sesión/i }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 })
    // eslint-disable-next-line react-hooks/rules-of-hooks -- `use` de Playwright, no un hook de React
    await use(page)
  },
})

export { expect } from '@playwright/test'
