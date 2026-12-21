import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const AYER = new Date(Date.now() - 86_400_000).toISOString()
const producto = (id: string, codigo: string, nombre: string, unidad: string, precio: number) => ({
  id,
  proveedor_id: 'v1',
  codigo,
  codigo_barras: null,
  nombre,
  unidad,
  categoria: null,
  activo: true,
  version: 1,
  precios_producto: [{ precio_venta: precio, vigente_desde: AYER, vigente_hasta: null }],
})
const PRODUCTOS = [producto('pa', 'A-1', 'Artículo A', 'UNIDAD', 7.29), producto('pb', 'B-2', 'Artículo B', 'KG', 3.33)]
const TIENDA = {
  id: 't1',
  nombre: 'Doña Rosa',
  responsable: null,
  telefono: null,
  direccion: null,
  zona: 'Norte',
  notas: null,
  activo: true,
  credito_autorizado: false,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad: 'consignacion',
}

const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')

interface Envio {
  p_clave: string
  p_tienda_id: string
  p_lineas: { producto_id: string; cantidad: number }[]
  p_confirmar: boolean
  p_total_esperado: number | null
}

/** Simula tiendas, productos y la función guardar_distribucion con un cálculo en memoria. */
async function simular(page: Page) {
  const envios: Envio[] = []
  const distribuciones: Record<string, unknown>[] = []
  const anulaciones: unknown[] = []

  await page.route('**/rest/v1/tiendas**', (ruta) => ruta.fulfill({ json: esObjeto(ruta) ? TIENDA : [TIENDA] }))
  await page.route('**/rest/v1/productos**', (ruta) => ruta.fulfill({ json: PRODUCTOS }))
  await page.route('**/rest/v1/configuracion**', (ruta) =>
    ruta.fulfill({
      json: esObjeto(ruta) ? { valor: { nombre: 'Mi negocio', moneda: 'Bs' } } : [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }],
    }),
  )
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/rpc/precios_para_tienda', (ruta) =>
    ruta.fulfill({
      json: PRODUCTOS.map((p) => ({
        producto_id: p.id,
        precio_lista: p.precios_producto[0].precio_venta,
        tipo: null,
        valor: null,
        precio_final: p.precios_producto[0].precio_venta,
      })),
    }),
  )
  await page.route('**/rest/v1/rpc/guardar_distribucion', async (ruta) => {
    const e = ruta.request().postDataJSON() as Envio
    envios.push(e)
    const lineas = e.p_lineas.map((l, i) => {
      const p = PRODUCTOS.find((x) => x.id === l.producto_id)!
      const precio = p.precios_producto[0].precio_venta
      return {
        id: `l${i}`,
        producto_id: p.id,
        cantidad: l.cantidad,
        precio_unitario: precio,
        subtotal: Math.round(Math.round(l.cantidad * precio * 1e6) / 1e4) / 100,
        productos: { codigo: p.codigo, nombre: p.nombre, unidad: p.unidad },
      }
    })
    const total = Math.round(lineas.reduce((s, l) => s + l.subtotal * 100, 0)) / 100
    const ahora = new Date().toISOString()
    distribuciones.unshift({
      id: 'd1',
      numero: 1,
      tienda_id: e.p_tienda_id,
      total,
      observacion: null,
      estado: e.p_confirmar ? 'confirmada' : 'borrador',
      clave_operacion: e.p_clave,
      creado_por: OPERADOR.id,
      creado_en: ahora,
      confirmado_en: e.p_confirmar ? ahora : null,
      anulado_en: null,
      motivo_anulacion: null,
      version: 1,
      tiendas: { nombre: TIENDA.nombre },
      detalle_distribucion: lineas,
    })
    await ruta.fulfill({ json: 'd1' })
  })
  await page.route('**/rest/v1/rpc/anular_distribucion', async (ruta) => {
    anulaciones.push(ruta.request().postDataJSON())
    Object.assign(distribuciones[0], { estado: 'anulada', anulado_en: new Date().toISOString(), motivo_anulacion: 'Error de tienda' })
    await ruta.fulfill({ status: 204, body: '' })
  })
  await page.route('**/rest/v1/distribuciones**', (ruta) => {
    const lista = distribuciones.map(({ detalle_distribucion: _d, ...resto }) => resto)
    return ruta.fulfill({ json: esObjeto(ruta) ? distribuciones[0] : lista })
  })
  return { envios, anulaciones }
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('el operador deja mercadería en una tienda y el sistema calcula el total', async ({ page }) => {
  const { envios } = await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()

  await page.goto('/tiendas/t1')
  await page.getByRole('link', { name: 'Distribuir' }).click()
  await expect(page.getByText('Paso 2 de 3')).toBeVisible()

  // Cantidad con los botones + y escribiendo, con coma decimal.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Agregar uno de Artículo A' }).click()
  await page.getByLabel('Cantidad de Artículo B').fill('2,5')
  await expect(page.getByLabel('Total de la distribución')).toHaveText('Bs 30,20')

  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  await expect(page.getByText('Entregar a')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Detalle de la distribución' })).toContainText('3 UNIDAD × Bs 7,29')

  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Confirmar distribución' })).toContainText('Bs 30,20')
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()

  await expect(page.getByRole('heading', { name: 'DIS-000001' })).toBeVisible()
  await expect(page.getByText('Confirmada')).toBeVisible()
  expect(envios).toHaveLength(1)
  expect(envios[0]).toMatchObject({
    p_tienda_id: 't1',
    p_confirmar: true,
    p_total_esperado: 30.2,
    p_lineas: expect.arrayContaining([
      { producto_id: 'pa', cantidad: 3 },
      { producto_id: 'pb', cantidad: 2.5 },
    ]),
  })
  // El operador no puede anular.
  await expect(page.getByRole('button', { name: 'Anular distribución' })).toHaveCount(0)
})

test('una cantidad no válida no deja avanzar', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/ventas/distribuciones/nueva?tienda=t1')
  await page.getByLabel('Cantidad de Artículo A').fill('1,2345')
  await expect(page.getByText(/Revisa las cantidades/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente: resumen' })).toBeDisabled()
})

test('el administrador anula una distribución con motivo', async ({ page }) => {
  const { anulaciones } = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/ventas/distribuciones/nueva')
  await page
    .getByRole('list', { name: 'Elegir tienda' })
    .getByRole('button', { name: /Doña Rosa/ })
    .click()
  await page.getByRole('button', { name: 'Agregar uno de Artículo A' }).click()
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()
  await expect(page.getByRole('heading', { name: 'DIS-000001' })).toBeVisible()

  await page.getByRole('button', { name: 'Anular distribución' }).click()
  const anular = page.getByRole('button', { name: 'Anular', exact: true })
  await expect(anular).toBeDisabled()
  await page.getByLabel('Motivo (obligatorio)').fill('Error de tienda')
  await anular.click()
  await expect(page.getByText(/Anulada el .* Motivo: Error de tienda/)).toBeVisible()
  expect(anulaciones).toEqual([{ p_id: 'd1', p_motivo: 'Error de tienda' }])
})

test('la lista de Ventas muestra las distribuciones y el formulario cabe en el celular', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Barra inferior' }).getByRole('link', { name: 'Ventas' }).click()
  await expect(page.getByText('Todavía no hay distribuciones.')).toBeVisible()
  for (const ruta of ['/ventas', '/ventas/distribuciones/nueva', '/ventas/distribuciones/nueva?tienda=t1']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
