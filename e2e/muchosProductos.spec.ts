import { expect, type Page, test } from '@playwright/test'
import { ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Catálogo genérico de 100 productos.
const AYER = new Date(Date.now() - 86_400_000).toISOString()
const PRODUCTOS = Array.from({ length: 100 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  return {
    id: `p${n}`,
    proveedor_id: 'v1',
    codigo: `C-${n}`,
    codigo_barras: null,
    nombre: `Artículo ${n}`,
    unidad: 'UNIDAD',
    categoria: null,
    activo: true,
    version: 1,
    precios_producto: [{ precio_venta: 5, vigente_desde: AYER, vigente_hasta: null }],
  }
})
const TIENDA = {
  id: 't1',
  nombre: 'Doña Rosa',
  responsable: null,
  telefono: null,
  direccion: null,
  zona: null,
  notas: null,
  activo: true,
  credito_autorizado: false,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad: 'consignacion',
}

async function simular(page: Page) {
  await simularSupabase(page)
  await page.route('**/rest/v1/tiendas**', (ruta) => ruta.fulfill({ json: [TIENDA] }))
  await page.route('**/rest/v1/productos**', (ruta) => ruta.fulfill({ json: PRODUCTOS }))
  await page.route('**/rest/v1/configuracion**', (ruta) => ruta.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/rpc/precios_para_tienda', (ruta) =>
    ruta.fulfill({ json: PRODUCTOS.map((p) => ({ producto_id: p.id, precio_lista: 5, tipo: null, valor: null, precio_final: 5 })) }),
  )
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) =>
    ruta.fulfill({
      json: PRODUCTOS.map((p) => ({ producto_id: p.id, entregado: 10, vendido: 0, devuelto: 0, en_poder: 10, ultimo_movimiento: AYER })),
    }),
  )
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
}

const siguiente = (page: Page) => page.getByRole('button', { name: 'Siguiente: resumen' })

test('distribución: un producto en 0 no impide avanzar y no se entrega', async ({ page }) => {
  await simular(page)
  await page.goto('/ventas/distribuciones/nueva?tienda=t1')
  await expect(page.getByText('Pon cantidad solo a los productos que lleva.')).toBeVisible()
  await page.getByLabel('Cantidad de Artículo 001').fill('2')
  for (const cero of ['0', '0,', '0,00', '']) {
    await page.getByLabel('Cantidad de Artículo 050').fill(cero)
    await expect(siguiente(page)).toBeEnabled()
  }
  await page.getByLabel('Cantidad de Artículo 050').fill('0')
  await expect(siguiente(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('Total · 1 producto', { exact: true })).toBeVisible()
  await siguiente(page).click()
  const detalle = page.getByRole('list', { name: 'Detalle de la distribución' })
  await expect(detalle.getByRole('listitem')).toHaveCount(1)
  await expect(detalle).toContainText('Artículo 001')
})

test('distribución: se ven solo los elegidos, se quitan y el orden no cambia', async ({ page }) => {
  await simular(page)
  await page.goto('/ventas/distribuciones/nueva?tienda=t1')
  const filas = page.getByRole('list', { name: 'Productos' }).getByRole('listitem')
  await page.getByLabel('Cantidad de Artículo 001').fill('2')
  await page.getByLabel('Cantidad de Artículo 050').fill('x')
  await expect(filas.nth(49)).toContainText('Artículo 050')
  // El aviso nombra el producto que hay que corregir.
  await expect(page.getByText(/Revisa las cantidades de Artículo 050/)).toBeVisible()
  await expect(siguiente(page)).toBeDisabled()

  await page.getByRole('button', { name: 'Elegidos (2)' }).click()
  await expect(filas).toHaveCount(2)
  // Borrar para escribir otra cantidad no hace desaparecer la fila.
  await page.getByLabel('Cantidad de Artículo 001').fill('')
  await expect(filas).toHaveCount(2)
  await page.getByLabel('Cantidad de Artículo 001').fill('3')
  await page.getByRole('button', { name: 'Quitar Artículo 050', exact: true }).click()
  await expect(filas).toHaveCount(1)
  await expect(siguiente(page)).toBeEnabled()
  await expect(page.getByLabel('Total de la distribución')).toHaveText('Bs 15,00')
  await page.getByRole('button', { name: 'Todos' }).click()
  await expect(filas).toHaveCount(100)
})

test('venta: buscar, quitar y dejar en 0 no impiden avanzar', async ({ page }) => {
  await simular(page)
  await page.goto('/ventas/ventas/nueva?tienda=t1')
  await page.getByLabel('Cantidad vendida de Artículo 001').fill('2')
  await page.getByLabel('Cantidad vendida de Artículo 003').fill('0,')
  await expect(siguiente(page)).toBeEnabled()
  await page.getByLabel(/Buscar producto/).fill('050')
  await page.getByLabel('Cantidad vendida de Artículo 050').fill('11')
  await expect(page.getByText('Revisa Artículo 050, o toca Quitar.')).toBeVisible()
  await expect(siguiente(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Elegidos (2)' }).click()
  await page.getByRole('button', { name: 'Quitar Artículo 050', exact: true }).click()
  await expect(siguiente(page)).toBeEnabled()
  await expect(page.getByLabel('Total de la venta')).toHaveText('Bs 10,00')

  // Al contar lo que queda, 0 sí cuenta: se vendió todo.
  await page.getByText('Contar lo que queda').click()
  await page.getByLabel('Queda de Artículo 001').fill('0')
  await expect(page.getByText('vendió 10')).toBeVisible()
})

test('un descuento de la tienda mayor al precio deja llegar al resumen, donde se corrige', async ({ page }) => {
  await simular(page)
  await page.route('**/rest/v1/rpc/precios_para_tienda', (ruta) =>
    ruta.fulfill({ json: [{ producto_id: 'p001', precio_lista: 5, tipo: 'monto', valor: 9, precio_final: 5 }] }),
  )
  for (const [ruta, campo] of [
    ['/ventas/distribuciones/nueva?tienda=t1', 'Cantidad de Artículo 001'],
    ['/ventas/ventas/nueva?tienda=t1', 'Cantidad vendida de Artículo 001'],
  ]) {
    await page.goto(ruta)
    await page.getByLabel(campo).fill('2')
    await siguiente(page).click()
    await expect(page.getByText('Paso 3 de 3')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled()
  }
})

test('del primer producto se pasa al tercero sin llenar el segundo, también con poca altura', async ({ page }) => {
  await simular(page)
  const barra = page.getByLabel('Total de la distribución').locator('../..')
  for (const height of [839, 560, 320]) {
    await page.setViewportSize({ width: 360, height })
    await page.goto('/ventas/distribuciones/nueva?tienda=t1')
    const uno = page.getByLabel('Cantidad de Artículo 001')
    const tres = page.getByLabel('Cantidad de Artículo 003')
    await uno.fill('2')
    await uno.press('Enter')
    await expect(uno).not.toBeFocused()
    // Al enfocar una casilla, la barra del total no la tapa.
    await tres.focus()
    await expect(tres).toBeInViewport({ ratio: 1 })
    const [caja, total] = [(await tres.boundingBox())!, (await barra.boundingBox())!]
    expect(caja.y + caja.height <= total.y || caja.y >= total.y + total.height, `casilla tapada con alto ${height}`).toBe(true)
    await tres.fill('4')
    await expect(page.getByRole('list', { name: 'Productos' }).getByRole('listitem').nth(2)).toContainText('Artículo 003')
    await siguiente(page).click()
    await expect(page.getByRole('list', { name: 'Detalle de la distribución' }).getByRole('listitem')).toHaveCount(2)
  }
})
