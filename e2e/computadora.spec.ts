import { expect, test } from '@playwright/test'
import { ADMIN, ingresar, simularSupabase } from './supabaseFalso'

test('en pantallas grandes se usa el menú lateral en vez de la barra inferior', async ({ page }) => {
  await simularSupabase(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Barra inferior' })).toBeHidden()
})
