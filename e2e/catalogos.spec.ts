import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos de prueba genéricos: no representan a ningún negocio real.
interface FilaTienda {
  id: string
  nombre: string
  responsable: string | null
  telefono: string | null
  direccion: string | null
  notas: string | null
  activo: boolean
  credito_autorizado: boolean
  credito_autorizado_en: string | null
  credito_motivo: string | null
  modalidad: 'consignacion' | 'firme' | null
}

function tienda(id: string, nombre: string, extra: Partial<FilaTienda> = {}): FilaTienda {
  return {
    id,
    nombre,
    responsable: null,
    telefono: null,
    direccion: null,
    notas: null,
    activo: true,
    credito_autorizado: false,
    credito_autorizado_en: null,
    credito_motivo: null,
    modalidad: 'consignacion',
    ...extra,
  }
}

const AYER = new Date(Date.now() - 86_400_000).toISOString()
const PRODUCTOS = [
  {
    id: 'p1',
    proveedor_id: 'v1',
    codigo: 'A-100',
    codigo_barras: '7770000000017',
    nombre: 'Artículo de prueba uno',
    unidad: 'PZA',
    categoria: null,
    activo: true,
    version: 1,
    precios_producto: [{ precio_venta: 12.5, vigente_desde: AYER, vigente_hasta: null }],
  },
  {
    id: 'p2',
    proveedor_id: 'v1',
    codigo: 'B-200',
    codigo_barras: null,
    nombre: 'Artículo de prueba dos',
    unidad: 'CAJA',
    categoria: null,
    activo: true,
    version: 1,
    precios_producto: [{ precio_venta: 30, vigente_desde: AYER, vigente_hasta: null }],
  },
]

const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')

/** Simula las tablas de catálogos en memoria. */
async function simularCatalogos(page: Page) {
  const tiendas: FilaTienda[] = [
    tienda('t1', 'Doña Rosa (la de la esquina)', { responsable: 'Rosa', direccion: 'Calle Norte' }),
    tienda('t2', 'El Mirador', { direccion: 'Calle Sur', credito_autorizado: true }),
    tienda('t3', 'Tienda cerrada', { activo: false }),
  ]
  const insertadas: unknown[] = []

  await page.route('**/rest/v1/tiendas**', async (ruta) => {
    const req = ruta.request()
    if (req.method() === 'POST') {
      const datos = req.postDataJSON() as Partial<FilaTienda>
      const nueva = tienda(`t${tiendas.length + 1}`, String(datos.nombre), datos)
      tiendas.push(nueva)
      insertadas.push(datos)
      await ruta.fulfill({ status: 201, json: esObjeto(ruta) ? { id: nueva.id } : [{ id: nueva.id }] })
      return
    }
    const id = new URL(req.url()).searchParams.get('id')?.replace('eq.', '')
    if (id) {
      const fila = tiendas.find((t) => t.id === id)
      await ruta.fulfill(fila ? { json: esObjeto(ruta) ? fila : [fila] } : { status: 406, json: { code: 'PGRST116', message: 'no rows' } })
      return
    }
    await ruta.fulfill({ json: [...tiendas].sort((a, b) => a.nombre.localeCompare(b.nombre)) })
  })
  await page.route('**/rest/v1/productos**', (ruta) => ruta.fulfill({ json: PRODUCTOS }))
  await page.route('**/rest/v1/configuracion**', (ruta) =>
    ruta.fulfill({
      json: esObjeto(ruta) ? { valor: { nombre: 'Mi negocio', moneda: 'Bs' } } : [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }],
    }),
  )
  return { tiendas, insertadas }
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('el operador busca una tienda por su apodo, sin importar tildes ni mayúsculas', async ({ page }) => {
  await simularCatalogos(page)
  await ingresar(page, OPERADOR)
  await page.getByRole('navigation', { name: 'Barra inferior' }).getByRole('link', { name: 'Tiendas' }).click()

  const lista = page.getByRole('list', { name: 'Lista de tiendas' })
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await expect(lista).not.toContainText('Tienda cerrada')
  await expect(page.getByRole('link', { name: '+ Nueva' })).toHaveCount(0)

  await page.getByRole('searchbox').fill('dona rosa esquina')
  await expect(lista.getByRole('listitem')).toHaveCount(1)
  await lista.getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Doña Rosa (la de la esquina)' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0)
})

test('el administrador registra una tienda con solo su nombre o apodo', async ({ page }) => {
  const { insertadas } = await simularCatalogos(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/tiendas')
  await page.getByRole('link', { name: '+ Nueva' }).click()

  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText(/nombre/i).first()).toBeVisible()
  expect(insertadas).toHaveLength(0)

  await expect(page.getByLabel('¿Cómo paga esta tienda?')).toHaveCount(0)
  await page.getByLabel('Nombre o apodo').fill('La señora del mercado')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('heading', { name: 'La señora del mercado' })).toBeVisible()
  expect(insertadas).toHaveLength(1)
  expect(insertadas[0]).toMatchObject({ nombre: 'La señora del mercado', modalidad: 'firme' })
  await expect(page.getByText('Contado o crédito, se elige en cada entrega')).toBeVisible()
})

test('la opción "paga solo lo que vende" se activa en Configuración y entonces se puede elegir al crear una tienda', async ({ page }) => {
  const { insertadas } = await simularCatalogos(page)
  let activa = false
  const guardados: unknown[] = []
  await page.route('**/rest/v1/configuracion**', async (ruta) => {
    if (ruta.request().method() === 'POST') {
      const datos = ruta.request().postDataJSON() as { valor: { activa: boolean } }
      guardados.push(datos)
      activa = datos.valor.activa
      return ruta.fulfill({ status: 201, body: '' })
    }
    if (!ruta.request().url().includes('eq.consignacion')) return ruta.fallback()
    return ruta.fulfill({ json: activa ? [{ valor: { activa } }] : [] })
  })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/configuracion/parametros')
  const casilla = page.getByRole('checkbox', { name: /Algunas tiendas pagan solo lo que venden/ })
  await expect(casilla).not.toBeChecked()
  await casilla.click()
  await expect(casilla).toBeChecked()
  expect(guardados).toEqual([{ clave: 'consignacion', valor: { activa: true } }])

  await page.goto('/tiendas/nueva')
  await page.getByLabel('Nombre o apodo').fill('Quiosco')
  await page.getByLabel('¿Cómo paga esta tienda?').selectOption('consignacion')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('heading', { name: 'Quiosco' })).toBeVisible()
  expect(insertadas[0]).toMatchObject({ nombre: 'Quiosco', modalidad: 'consignacion' })
})

test('una tienda que ya paga solo lo que vende no cambia sola, y el administrador puede cambiarla', async ({ page }) => {
  await simularCatalogos(page)
  const cambios: unknown[] = []
  await page.route('**/rest/v1/tiendas**', async (ruta) => {
    if (ruta.request().method() !== 'PATCH') return ruta.fallback()
    cambios.push(ruta.request().postDataJSON())
    return ruta.fulfill({ status: 204, body: '' })
  })
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) =>
    ruta.fulfill({ json: [{ producto_id: 'p1', entregado: 5, vendido: 0, devuelto: 0, en_poder: 5, ultimo_movimiento: AYER }] }),
  )
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/tiendas/t1')
  await expect(page.getByRole('link', { name: 'Vender' })).toBeVisible()
  await page.getByRole('link', { name: 'Editar' }).click()
  await expect(page.getByLabel(/Zona/)).toHaveCount(0)
  await page.getByLabel('Celular (opcional)').fill('70000000')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => cambios.length).toBe(1)
  expect(cambios[0]).toMatchObject({ telefono: '70000000', modalidad: 'consignacion' })
  // La zona ya no se usa: no se envía, para no borrar la que una tienda tenga guardada.
  expect(cambios[0]).not.toHaveProperty('zona')

  await page.goto('/tiendas/t1/editar')
  await page.getByLabel('¿Cómo paga esta tienda?').selectOption('firme')
  await expect(page.getByText('todavía tiene mercadería sin vender')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => cambios.length).toBe(2)
  expect(cambios[1]).toMatchObject({ modalidad: 'firme' })
})

test('si todas las tiendas pagan cada entrega, Inicio y Ventas llevan a distribuir', async ({ page }) => {
  const { tiendas } = await simularCatalogos(page)
  for (const t of tiendas) t.modalidad = 'firme'
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('link', { name: /Entregar un pedido/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Registrar una venta/ })).toHaveCount(0)
  await page.goto('/ventas?tipo=ventas')
  await expect(page.getByRole('link', { name: '+ Nueva' })).toHaveAttribute('href', '/ventas/distribuciones/nueva')
})

test('los productos muestran su precio vigente con la moneda configurada y se buscan por código', async ({ page }) => {
  await simularCatalogos(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/configuracion/productos')

  const lista = page.getByRole('list', { name: 'Lista de productos' })
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await expect(lista).toContainText('Bs')
  await expect(lista).toContainText('12,50')
  await expect(page.getByRole('link', { name: '+ Nuevo' })).toHaveCount(0)

  await page.getByRole('searchbox').fill('b-200')
  await expect(lista.getByRole('listitem')).toHaveCount(1)
  await expect(lista).toContainText('Artículo de prueba dos')

  await page.getByRole('searchbox').fill('7770000000017')
  await expect(lista).toContainText('Artículo de prueba uno')
})

test('las pantallas de catálogos caben en el ancho de la pantalla', async ({ page }) => {
  await simularCatalogos(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  for (const ruta of ['/tiendas', '/tiendas/t1', '/tiendas/nueva', '/configuracion/productos']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
