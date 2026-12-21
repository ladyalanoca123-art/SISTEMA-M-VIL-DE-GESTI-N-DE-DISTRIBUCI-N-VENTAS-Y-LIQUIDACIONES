/** Tipos de operación del filtro del historial y las tablas que abarca cada uno. */
export const TIPOS_OPERACION: { clave: string; nombre: string; tablas: string[] }[] = [
  { clave: 'ventas', nombre: 'Ventas', tablas: ['ventas', 'detalle_venta'] },
  { clave: 'distribuciones', nombre: 'Distribuciones', tablas: ['distribuciones', 'detalle_distribucion'] },
  { clave: 'devoluciones', nombre: 'Devoluciones', tablas: ['devoluciones', 'detalle_devolucion'] },
  { clave: 'pagos', nombre: 'Pagos y cobros', tablas: ['cobros', 'aplicacion_cobro', 'reparto_cobro'] },
  {
    clave: 'liquidaciones',
    nombre: 'Liquidaciones y pagos a la empresa',
    tablas: ['liquidaciones', 'detalle_liquidacion', 'pagos_empresa'],
  },
  { clave: 'precios', nombre: 'Productos y precios', tablas: ['productos', 'precios_producto'] },
  { clave: 'descuentos', nombre: 'Precios especiales', tablas: ['descuentos_tienda'] },
  { clave: 'tiendas', nombre: 'Tiendas y crédito', tablas: ['tiendas'] },
  { clave: 'usuarios', nombre: 'Usuarios y permisos', tablas: ['usuarios'] },
  { clave: 'accesos', nombre: 'Inicios de sesión', tablas: ['accesos'] },
  { clave: 'configuracion', nombre: 'Configuración', tablas: ['configuracion', 'medios_pago', 'motivos_devolucion', 'proveedores'] },
  { clave: 'respaldo', nombre: 'Respaldo y exportación', tablas: ['respaldo', 'registro_respaldos'] },
]

const NOMBRE_TABLA: Record<string, string> = {
  ventas: 'Venta',
  detalle_venta: 'Línea de venta',
  distribuciones: 'Distribución',
  detalle_distribucion: 'Línea de distribución',
  devoluciones: 'Devolución',
  detalle_devolucion: 'Línea de devolución',
  cobros: 'Pago',
  aplicacion_cobro: 'Pago aplicado a venta',
  reparto_cobro: 'Reparto de pago',
  liquidaciones: 'Liquidación',
  detalle_liquidacion: 'Línea de liquidación',
  pagos_empresa: 'Pago a la empresa',
  productos: 'Producto',
  precios_producto: 'Precio',
  descuentos_tienda: 'Precio especial',
  tiendas: 'Tienda',
  usuarios: 'Usuario',
  accesos: 'Acceso',
  configuracion: 'Configuración',
  medios_pago: 'Medio de pago',
  motivos_devolucion: 'Motivo de devolución',
  proveedores: 'Proveedor',
  respaldo: 'Respaldo',
  registro_respaldos: 'Respaldo nocturno',
}
export const nombreTabla = (t: string) => NOMBRE_TABLA[t] ?? t

/** Campos técnicos que no aportan al leer un cambio. */
const OCULTOS = new Set(['actualizado_en', 'version', 'clave_operacion'])

export interface Cambio {
  campo: string
  antes: string
  despues: string
}

const texto = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** Campos que cambiaron entre antes y después (en una creación, todos los que tienen valor). */
export function cambios(antes: Record<string, unknown> | null, despues: Record<string, unknown> | null): Cambio[] {
  const campos = new Set([...Object.keys(antes ?? {}), ...Object.keys(despues ?? {})])
  const lista: Cambio[] = []
  for (const campo of campos) {
    if (OCULTOS.has(campo)) continue
    const a = antes?.[campo]
    const d = despues?.[campo]
    if (JSON.stringify(a) === JSON.stringify(d)) continue
    if (!antes && (d === null || d === undefined)) continue
    lista.push({ campo, antes: antes ? texto(a) : '', despues: despues ? texto(d) : '' })
  }
  return lista
}

/** Nombre corto del registro afectado, si se puede saber (nombre, número de documento). */
export function etiquetaRegistro(r: {
  datos_antes: Record<string, unknown> | null
  datos_despues: Record<string, unknown> | null
}): string | null {
  const d = r.datos_despues ?? r.datos_antes ?? {}
  if (typeof d.nombre === 'string') return d.nombre
  if (d.numero !== undefined && d.numero !== null) return `N.º ${String(d.numero)}`
  if (typeof d.codigo === 'string') return d.codigo
  return null
}
