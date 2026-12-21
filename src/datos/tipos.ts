export interface Proveedor {
  id: string
  nombre: string
  identificacion_fiscal: string | null
  contacto: string | null
  telefono: string | null
  activo: boolean
}

export interface Producto {
  id: string
  proveedor_id: string
  codigo: string
  codigo_barras: string | null
  nombre: string
  unidad: string
  categoria: string | null
  activo: boolean
  version: number
}

export interface PrecioVenta {
  id: string
  precio_venta: number
  vigente_desde: string
  vigente_hasta: string | null
  motivo: string | null
  /** Solo lo ve el administrador. */
  costo_empresa?: number | null
}

export interface ProductoConPrecio extends Producto {
  precio_actual: number | null
}

export interface Tienda {
  id: string
  nombre: string
  responsable: string | null
  telefono: string | null
  direccion: string | null
  zona: string | null
  notas: string | null
  activo: boolean
  credito_autorizado: boolean
  credito_autorizado_en: string | null
  credito_motivo: string | null
  /** consignacion: paga solo lo vendido. firme: debe todo lo entregado. null: sin definir (D-01). */
  modalidad: 'consignacion' | 'firme' | null
}

export interface ElementoCatalogo {
  id: string
  nombre: string
  activo: boolean
}

export interface UsuarioApp {
  id: string
  nombre: string
  rol: 'administrador' | 'operador'
  activo: boolean
  puede_vender_credito: boolean
  puede_registrar_pagos: boolean
  puede_ver_deudas: boolean
  puede_dar_descuentos: boolean
  desactivado_en: string | null
  correo?: string
}

export interface CuentaPendiente {
  id: string
  correo: string
  creado_en: string
}

export interface DatosNegocio {
  nombre: string
  identificacion_fiscal: string
  telefono: string
  direccion: string
  moneda: string
}
