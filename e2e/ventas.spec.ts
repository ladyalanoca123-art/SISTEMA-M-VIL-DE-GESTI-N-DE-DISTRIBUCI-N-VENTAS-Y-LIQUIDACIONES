import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const AYER = new Date(Date.now() - 86_400_000).toISOString()
const PRODUCTOS = [
  {
    id: 'pa',
    proveedor_id: 'v1',
    codigo: 'A-1',
    codigo_barras: null,
    nombre: 'Artículo A',
    unidad: 'UNIDAD',
    categoria: null,
    activo: true,
    version: 1,
    precios_producto: [{ precio_venta: 7.29, vigente_desde: AYER, vigente_hasta: null }],
  },
]
const tienda = (id: string, nombre: string, modalidad: 'consignacion' | 'firme', credito = false) => ({
  id,
  nombre,
  responsable: null,
  telefono: null,
  direccion: null,
  zona: null,
  notas: null,
  activo: true,
  credito_autorizado: credito,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad,
})
const TIENDAS = [tienda('tc', 'Tienda en consignación', 'consignacion'), tienda('tf', 'Tienda en firme', 'firme', true)]

const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
const idDe = (ruta: Route) => new URL(ruta.request().url()).searchParams.get('id')?.replace('eq.', '')

/** descuentoGuardado: precio especial de la tienda en consignación para el Artículo A. */
async function simular(page: Page, descuentoGuardado: { tipo: 'monto' | 'porcentaje'; valor: number; final: number } | null = null) {
  const llamadas: Record<string, Record<string, unknown>[]> = { venta: [], devolucion: [], distribucion: [] }
  await page.route('**/rest/v1/tiendas**', (ruta) => {
    const id = idDe(ruta)
    const fila = TIENDAS.find((t) => t.id === id)
    return ruta.fulfill({ json: esObjeto(ruta) ? fila : TIENDAS })
  })
  await page.route('**/rest/v1/productos**', (ruta) => ruta.fulfill({ json: PRODUCTOS }))
  await page.route('**/rest/v1/configuracion**', (ruta) => ruta.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/medios_pago**', (ruta) => ruta.fulfill({ json: [{ id: 'm1', nombre: 'Efectivo', activo: true }] }))
  await page.route('**/rest/v1/motivos_devolucion**', (ruta) => ruta.fulfill({ json: [{ id: 'mo1', nombre: 'Dañado', activo: true }] }))
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) => {
    const tiendaId = new URL(ruta.request().url()).searchParams.get('tienda_id')?.replace('eq.', '')
    return ruta.fulfill({
      json: tiendaId === 'tc' ? [{ producto_id: 'pa', entregado: 10, vendido: 0, devuelto: 0, en_poder: 10, ultimo_movimiento: AYER }] : [],
    })
  })
  await page.route('**/rest/v1/distribuciones**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/rpc/devoluciones_activas', (ruta) => ruta.fulfill({ json: true }))
  await page.route('**/rest/v1/rpc/precios_para_tienda', (ruta) => {
    const conDescuento = descuentoGuardado && (ruta.request().postDataJSON() as { p_tienda_id: string }).p_tienda_id === 'tc'
    return ruta.fulfill({
      json: [
        {
          producto_id: 'pa',
          precio_lista: 7.29,
          tipo: conDescuento ? descuentoGuardado.tipo : null,
          valor: conDescuento ? descuentoGuardado.valor : null,
          precio_final: conDescuento ? descuentoGuardado.final : 7.29,
        },
      ],
    })
  })
  await page.route('**/rest/v1/ventas**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/devoluciones**', (ruta) => ruta.fulfill({ json: [] }))
  for (const [funcion, clave] of [
    ['registrar_venta', 'venta'],
    ['registrar_devolucion', 'devolucion'],
    ['guardar_distribucion', 'distribucion'],
  ] as const) {
    await page.route(`**/rest/v1/rpc/${funcion}`, async (ruta) => {
      llamadas[clave].push(ruta.request().postDataJSON())
      // Respuesta mínima: la prueba revisa lo que se envió, no la pantalla de detalle.
      await ruta.fulfill({ status: 400, json: { code: '23514', message: 'Detenido por la prueba' } })
    })
  }
  return llamadas
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('venta al contado contando lo que queda en la tienda', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()

  await page.goto('/tiendas/tc')
  const mercaderia = page.getByRole('table', { name: 'Mercadería en tienda' })
  await expect(mercaderia).toContainText('Artículo A')
  await page.getByRole('link', { name: 'Vender' }).click()

  await page.getByText('Contar lo que queda').click()
  await page.getByLabel('Queda de Artículo A').fill('7')
  await expect(page.getByText('vendió 3')).toBeVisible()
  await expect(page.getByLabel('Total de la venta')).toHaveText('Bs 21,87')
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()

  // Sin crédito autorizado, solo contado.
  await expect(page.getByRole('radio', { name: 'Crédito' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled()
  await page.getByRole('radio', { name: 'Contado' }).check()
  await page.getByLabel('Medio de pago').selectOption('m1')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Confirmar venta' })).toContainText('al contado')
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()

  await expect.poll(() => llamadas.venta.length).toBe(1)
  expect(llamadas.venta[0]).toMatchObject({
    p_tienda_id: 'tc',
    p_condicion: 'contado',
    p_medio_pago_id: 'm1',
    p_total_esperado: 21.87,
    p_lineas: [{ producto_id: 'pa', cantidad: 3 }],
  })
})

test('no se puede vender más de lo que la tienda tiene', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/ventas/ventas/nueva?tienda=tc')
  await page.getByLabel('Cantidad vendida de Artículo A').fill('11')
  await expect(page.getByText('La tienda solo tiene 10')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente: resumen' })).toBeDisabled()
})

test('una devolución pide el motivo de cada producto', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/ventas/devoluciones/nueva?tienda=tc')
  await page.getByLabel('Cantidad devuelta de Artículo A').fill('2')
  await expect(page.getByRole('button', { name: 'Siguiente: resumen' })).toBeDisabled()
  await page.getByLabel('Motivo de Artículo A').selectOption('mo1')
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()
  await expect.poll(() => llamadas.devolucion.length).toBe(1)
  expect(llamadas.devolucion[0]).toMatchObject({ p_tienda_id: 'tc', p_lineas: [{ producto_id: 'pa', cantidad: 2, motivo_id: 'mo1' }] })
})

test('en una tienda que debe todo, al distribuir se elige contado o crédito', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/ventas/distribuciones/nueva?tienda=tf')
  await expect(page.getByText('debe todo lo que se le deja')).toBeVisible()
  await page.getByRole('button', { name: 'Agregar uno de Artículo A' }).click()
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  await expect(page.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled()
  await page.getByRole('radio', { name: 'Crédito' }).check()
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Confirmar distribución' })).toContainText('como venta al crédito')
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()
  await expect.poll(() => llamadas.distribucion.length).toBe(1)
  expect(llamadas.distribucion[0]).toMatchObject({
    p_tienda_id: 'tf',
    p_confirmar: true,
    p_condicion_pago: 'credito',
    p_medio_pago_id: null,
  })

  // En la lista de ventas, la tienda en firme no se puede elegir para una venta aparte.
  await page.goto('/ventas/ventas/nueva')
  await expect(page.getByRole('button', { name: /Tienda en firme/ })).toBeDisabled()
})

test('el precio especial de la tienda se aplica solo y sin permiso no se puede cambiar', async ({ page }) => {
  const llamadas = await simular(page, { tipo: 'porcentaje', valor: 10, final: 6.56 })
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/ventas/ventas/nueva?tienda=tc')
  await page.getByLabel('Cantidad vendida de Artículo A').fill('3')
  await expect(page.getByLabel('Total de la venta')).toHaveText('Bs 19,68')
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  const detalle = page.getByRole('list', { name: 'Detalle' })
  await expect(detalle).toContainText('descuento 10 % (de la tienda)')
  await expect(page.getByRole('button', { name: /Cambiar precio/ })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Contado' }).check()
  await page.getByLabel('Medio de pago').selectOption('m1')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()
  await expect.poll(() => llamadas.venta.length).toBe(1)
  // Sin descuento escrito: la base de datos aplica el guardado.
  expect(llamadas.venta[0]).toMatchObject({ p_total_esperado: 19.68, p_lineas: [{ producto_id: 'pa', cantidad: 3 }] })
  expect((llamadas.venta[0].p_lineas as Record<string, unknown>[])[0]).not.toHaveProperty('descuento')
})

test('con permiso se cambia el precio de una línea al vender', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/ventas/ventas/nueva?tienda=tc')
  await page.getByLabel('Cantidad vendida de Artículo A').fill('3')
  await page.getByRole('button', { name: 'Siguiente: resumen' }).click()
  await page.getByRole('button', { name: 'Cambiar precio de Artículo A' }).click()
  await page.getByRole('textbox', { name: 'Descuento de Artículo A' }).fill('7,29')
  await expect(page.getByText('El precio quedaría en cero.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Descuento de Artículo A' }).fill('1')
  await expect(page.getByRole('list', { name: 'Detalle' })).toContainText('descuento Bs 1,00 por unidad')
  await expect(page.getByLabel('Total de la venta')).toHaveText('Bs 18,87')
  await page.getByRole('radio', { name: 'Contado' }).check()
  await page.getByLabel('Medio de pago').selectOption('m1')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await page.getByRole('button', { name: 'Sí, confirmar' }).click()
  await expect.poll(() => llamadas.venta.length).toBe(1)
  expect(llamadas.venta[0]).toMatchObject({
    p_total_esperado: 18.87,
    p_lineas: [{ producto_id: 'pa', cantidad: 3, descuento: { tipo: 'monto', valor: 1 } }],
  })
})

test('si el negocio no acepta devoluciones, no se ofrecen', async ({ page }) => {
  await simular(page)
  await page.route('**/rest/v1/rpc/devoluciones_activas', (ruta) => ruta.fulfill({ json: false }))
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/ventas')
  const pestanas = page.getByRole('navigation', { name: 'Tipo de operación' })
  await expect(pestanas.getByRole('button', { name: 'Ventas' })).toBeVisible()
  await expect(pestanas.getByRole('button', { name: 'Devoluciones' })).toHaveCount(0)
  await page.goto('/tiendas/tc')
  await expect(page.getByRole('link', { name: 'Vender' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Devolver' })).toHaveCount(0)
  await page.goto('/ventas/devoluciones/nueva?tienda=tc')
  await expect(page.getByText('Las devoluciones están desactivadas')).toBeVisible()
})

test('las pantallas de ventas caben en el celular', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  for (const ruta of ['/ventas?tipo=ventas', '/ventas?tipo=devoluciones', '/ventas/ventas/nueva?tienda=tc', '/tiendas/tc']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
