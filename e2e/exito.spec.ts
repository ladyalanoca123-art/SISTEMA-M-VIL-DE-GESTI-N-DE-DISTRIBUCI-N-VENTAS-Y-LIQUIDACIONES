import { expect, type Page, test } from '@playwright/test'
import { ADMIN, ingresar, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const TIENDA = {
  id: 't1',
  nombre: 'Doña Rosa',
  responsable: 'Rosa',
  telefono: null,
  direccion: 'Mercado central',
  zona: null,
  notas: null,
  activo: true,
  credito_autorizado: false,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad: 'firme',
}

/** Al guardar la tienda, la base de datos responde con `alGuardar`. */
async function editarTienda(page: Page, alGuardar: { status: number; headers?: Record<string, string>; json?: unknown }) {
  await simularSupabase(page)
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/distribuciones**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/tiendas**', (ruta) => {
    if (ruta.request().method() === 'PATCH') return ruta.fulfill(alGuardar)
    const objeto = (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
    return ruta.fulfill({ json: objeto ? TIENDA : [TIENDA] })
  })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/tiendas/t1/editar')
  await expect(page.getByLabel('Nombre o apodo')).toHaveValue('Doña Rosa')
  await page.getByRole('button', { name: 'Guardar' }).click()
}

const expuesta = { 'access-control-expose-headers': 'content-range' }
const aviso = (page: Page) => page.getByRole('button', { name: 'Tienda guardada exitosamente' })

test('al guardar sale el aviso verde, sigue al cambiar de pantalla y se cierra al tocarlo', async ({ page }) => {
  await editarTienda(page, { status: 204, headers: { ...expuesta, 'content-range': '*/1' } })
  await expect(page).toHaveURL(/\/tiendas\/t1$/)
  await expect(aviso(page)).toBeInViewport({ ratio: 1 })
  await aviso(page).click()
  await expect(aviso(page)).toHaveCount(0)
})

test('el aviso verde se va solo', async ({ page }) => {
  await editarTienda(page, { status: 204, headers: { ...expuesta, 'content-range': '*/1' } })
  await expect(aviso(page)).toBeVisible()
  await expect(aviso(page)).toHaveCount(0, { timeout: 8000 })
})

for (const [caso, respuesta, mensaje] of [
  ['la base de datos rechaza el cambio', { status: 403, json: { code: '42501', message: 'x' } }, 'No tienes permiso'],
  ['no se cambió ninguna fila', { status: 204, headers: { ...expuesta, 'content-range': '*/0' } }, 'No se guardó el cambio'],
] as const) {
  test(`si ${caso}, sale el error y no el aviso verde`, async ({ page }) => {
    await editarTienda(page, respuesta)
    await expect(page.getByRole('alert')).toContainText(mensaje)
    await expect(page.getByText('exitosamente')).toHaveCount(0)
  })
}
