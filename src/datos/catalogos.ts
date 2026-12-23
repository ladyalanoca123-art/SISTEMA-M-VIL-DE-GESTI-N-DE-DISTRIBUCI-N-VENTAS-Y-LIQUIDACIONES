import { cliente, CONTAR, exigir, exigirCambio } from './cliente'
import type {
  CuentaPendiente,
  DatosNegocio,
  ElementoCatalogo,
  PrecioVenta,
  Producto,
  ProductoConPrecio,
  Proveedor,
  Tienda,
  UsuarioApp,
} from './tipos'

// ---------- Proveedores ----------

const COLUMNAS_PROVEEDOR = 'id, nombre, identificacion_fiscal, contacto, telefono, activo'

export async function listarProveedores(): Promise<Proveedor[]> {
  return exigir(await cliente().from('proveedores').select(COLUMNAS_PROVEEDOR).order('nombre'))
}

export type DatosProveedor = Omit<Proveedor, 'id'>

export async function guardarProveedor(datos: DatosProveedor, id?: string): Promise<void> {
  if (id) exigirCambio(await cliente().from('proveedores').update(datos, CONTAR).eq('id', id))
  else exigir(await cliente().from('proveedores').insert(datos))
}

// ---------- Productos y precios ----------

const COLUMNAS_PRODUCTO = 'id, proveedor_id, codigo, codigo_barras, nombre, unidad, categoria, activo, version'

interface FilaProducto extends Producto {
  precios_producto: { precio_venta: number; vigente_desde: string; vigente_hasta: string | null }[]
}

/** Precio que rige en una fecha, a partir del historial de precios. */
export function precioEnFecha(
  precios: { precio_venta: number; vigente_desde: string; vigente_hasta: string | null }[],
  fecha: Date = new Date(),
): number | null {
  const t = fecha.getTime()
  const vigente = precios.find(
    (p) => new Date(p.vigente_desde).getTime() <= t && (p.vigente_hasta === null || t < new Date(p.vigente_hasta).getTime()),
  )
  return vigente ? Number(vigente.precio_venta) : null
}

export async function listarProductos(): Promise<ProductoConPrecio[]> {
  const filas = exigir(
    await cliente()
      .from('productos')
      .select(`${COLUMNAS_PRODUCTO}, precios_producto(precio_venta, vigente_desde, vigente_hasta)`)
      .order('nombre'),
  ) as FilaProducto[]
  return filas.map(({ precios_producto, ...producto }) => ({
    ...producto,
    precio_actual: precioEnFecha(precios_producto ?? []),
  }))
}

export async function obtenerProducto(id: string): Promise<Producto> {
  return exigir(await cliente().from('productos').select(COLUMNAS_PRODUCTO).eq('id', id).single())
}

export interface NuevoProducto {
  proveedor_id: string
  codigo: string
  codigo_barras: string | null
  nombre: string
  unidad: string
  categoria: string | null
  precio_venta: number
  costo_empresa: number | null
}

export async function crearProducto(p: NuevoProducto): Promise<string> {
  return exigir(
    await cliente().rpc('crear_producto', {
      p_proveedor_id: p.proveedor_id,
      p_codigo: p.codigo,
      p_nombre: p.nombre,
      p_unidad: p.unidad,
      p_precio_venta: p.precio_venta,
      p_costo_empresa: p.costo_empresa,
      p_codigo_barras: p.codigo_barras,
      p_categoria: p.categoria,
    }),
  )
}

export type DatosProducto = Pick<Producto, 'proveedor_id' | 'codigo' | 'codigo_barras' | 'nombre' | 'unidad' | 'categoria' | 'activo'>

export async function actualizarProducto(id: string, datos: DatosProducto): Promise<void> {
  exigirCambio(await cliente().from('productos').update(datos, CONTAR).eq('id', id))
}

/** Historial de precios. El administrador lo recibe con costo; el operador, sin costo. */
export async function historialPrecios(productoId: string, conCosto: boolean): Promise<PrecioVenta[]> {
  if (conCosto) {
    return exigir(await cliente().rpc('precios_con_costo', { p_producto_id: productoId }))
  }
  return exigir(
    await cliente()
      .from('precios_producto')
      .select('id, precio_venta, vigente_desde, vigente_hasta, motivo')
      .eq('producto_id', productoId)
      .order('vigente_desde', { ascending: false }),
  )
}

export interface CambioPrecio {
  producto_id: string
  precio_venta: number
  costo_empresa: number | null
  vigente_desde: string | null
  motivo: string
}

export async function cambiarPrecio(c: CambioPrecio): Promise<void> {
  exigir(
    await cliente().rpc('cambiar_precio', {
      p_producto_id: c.producto_id,
      p_precio_venta: c.precio_venta,
      p_costo_empresa: c.costo_empresa,
      p_vigente_desde: c.vigente_desde,
      p_motivo: c.motivo,
    }),
  )
}

// ---------- Tiendas ----------

const COLUMNAS_TIENDA =
  'id, nombre, responsable, telefono, direccion, notas, activo, credito_autorizado, credito_autorizado_en, credito_motivo, modalidad'

export async function listarTiendas(): Promise<Tienda[]> {
  return exigir(await cliente().from('tiendas').select(COLUMNAS_TIENDA).order('nombre'))
}

export async function obtenerTienda(id: string): Promise<Tienda> {
  return exigir(await cliente().from('tiendas').select(COLUMNAS_TIENDA).eq('id', id).single())
}

export type DatosTienda = Pick<Tienda, 'nombre' | 'responsable' | 'telefono' | 'direccion' | 'notas' | 'activo' | 'modalidad'>

export async function guardarTienda(datos: DatosTienda, id?: string): Promise<string> {
  if (id) {
    exigirCambio(await cliente().from('tiendas').update(datos, CONTAR).eq('id', id))
    return id
  }
  const fila = exigir(await cliente().from('tiendas').insert(datos).select('id').single()) as { id: string }
  return fila.id
}

export async function cambiarCreditoTienda(tiendaId: string, autorizado: boolean, motivo: string): Promise<void> {
  exigir(await cliente().rpc('cambiar_credito_tienda', { p_tienda_id: tiendaId, p_autorizado: autorizado, p_motivo: motivo }))
}

// ---------- Medios de pago y motivos de devolución ----------

export type TablaCatalogo = 'medios_pago' | 'motivos_devolucion'

export async function listarCatalogo(tabla: TablaCatalogo): Promise<ElementoCatalogo[]> {
  return exigir(await cliente().from(tabla).select('id, nombre, activo').order('nombre'))
}

export async function agregarACatalogo(tabla: TablaCatalogo, nombre: string): Promise<void> {
  exigir(await cliente().from(tabla).insert({ nombre }))
}

export async function cambiarEstadoCatalogo(tabla: TablaCatalogo, id: string, activo: boolean): Promise<void> {
  exigirCambio(await cliente().from(tabla).update({ activo }, CONTAR).eq('id', id))
}

// ---------- Datos del negocio ----------

export const NEGOCIO_VACIO: DatosNegocio = { nombre: '', identificacion_fiscal: '', telefono: '', direccion: '', moneda: '' }

export async function leerDatosNegocio(): Promise<DatosNegocio> {
  const fila = exigir(await cliente().from('configuracion').select('valor').eq('clave', 'negocio').maybeSingle()) as {
    valor: Partial<DatosNegocio>
  } | null
  return { ...NEGOCIO_VACIO, ...(fila?.valor ?? {}) }
}

export async function guardarDatosNegocio(datos: DatosNegocio): Promise<void> {
  exigir(await cliente().from('configuracion').upsert({ clave: 'negocio', valor: datos }, { onConflict: 'clave' }))
}

// ---------- Forma de pago "paga solo lo que vende" (consignación) ----------

/** Opcional y apagada al inicio: normalmente cada entrega se cobra al contado o al crédito. */
export async function consignacionActiva(): Promise<boolean> {
  const fila = exigir(await cliente().from('configuracion').select('valor').eq('clave', 'consignacion').maybeSingle()) as {
    valor: { activa?: boolean }
  } | null
  return fila?.valor?.activa === true
}

export async function activarConsignacion(activa: boolean): Promise<void> {
  exigir(await cliente().from('configuracion').upsert({ clave: 'consignacion', valor: { activa } }, { onConflict: 'clave' }))
}

// ---------- Usuarios ----------

export async function listarUsuarios(): Promise<UsuarioApp[]> {
  const [usuarios, correos] = await Promise.all([
    cliente()
      .from('usuarios')
      .select(
        'id, nombre, rol, activo, puede_vender_credito, puede_registrar_pagos, puede_ver_deudas, puede_dar_descuentos, desactivado_en',
      )
      .order('nombre'),
    cliente().rpc('correos_usuarios'),
  ])
  const lista = exigir(usuarios) as UsuarioApp[]
  const mapa = new Map((exigir(correos) as { id: string; correo: string }[]).map((c) => [c.id, c.correo]))
  return lista.map((u) => ({ ...u, correo: mapa.get(u.id) }))
}

export async function listarCuentasPendientes(): Promise<CuentaPendiente[]> {
  return exigir(await cliente().rpc('cuentas_sin_perfil'))
}

export async function registrarUsuario(id: string, nombre: string, rol: UsuarioApp['rol']): Promise<void> {
  exigir(await cliente().rpc('registrar_usuario', { p_id: id, p_nombre: nombre, p_rol: rol }))
}

export interface CambioUsuario {
  id: string
  nombre: string
  rol: UsuarioApp['rol']
  activo: boolean
  puede_vender_credito: boolean
  puede_registrar_pagos: boolean
  puede_ver_deudas: boolean
  puede_dar_descuentos: boolean
  motivo: string
}

export async function actualizarUsuario(c: CambioUsuario): Promise<void> {
  exigir(
    await cliente().rpc('actualizar_usuario', {
      p_id: c.id,
      p_nombre: c.nombre,
      p_rol: c.rol,
      p_activo: c.activo,
      p_puede_vender_credito: c.puede_vender_credito,
      p_puede_registrar_pagos: c.puede_registrar_pagos,
      p_puede_ver_deudas: c.puede_ver_deudas,
      p_puede_dar_descuentos: c.puede_dar_descuentos,
      p_motivo: c.motivo,
    }),
  )
}
