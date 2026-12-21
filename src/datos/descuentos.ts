import type { Perfil } from '../auth/tipos'
import { cliente, exigir } from './cliente'

export type TipoDescuento = 'monto' | 'porcentaje'
export interface Descuento {
  tipo: TipoDescuento
  valor: number
}

export function puedeDarDescuentos(u: Perfil | null): boolean {
  return Boolean(u?.activo && (u.rol === 'administrador' || u.puede_dar_descuentos))
}

/** Igual que aplicar_descuento en la base de datos: redondeo a 2 decimales. */
export function aplicarDescuento(lista: number, d: Descuento | null | undefined): number {
  if (!d || !d.valor) return lista
  const bruto = d.tipo === 'monto' ? lista - d.valor : lista * (1 - d.valor / 100)
  return Math.round(bruto * 100 + Math.sign(bruto) * 1e-7) / 100
}

/** Problema de un descuento antes de enviarlo (el costo lo comprueba la base de datos). */
export function errorDescuento(lista: number, d: Descuento | null | undefined): string | null {
  if (!d || !d.valor) return null
  if (!Number.isFinite(d.valor) || d.valor < 0) return 'Escribe un descuento positivo.'
  if (Math.abs(d.valor * 100 - Math.round(d.valor * 100)) > 1e-6) return 'Máximo 2 decimales.'
  if (d.tipo === 'porcentaje' && d.valor >= 100) return 'El porcentaje debe ser menor a 100.'
  if (aplicarDescuento(lista, d) <= 0) return 'El precio quedaría en cero.'
  return null
}

export function textoDescuento(d: Descuento, moneda: string): string {
  return d.tipo === 'porcentaje'
    ? `${String(d.valor).replace('.', ',')} %`
    : `${moneda ? `${moneda} ` : ''}${d.valor.toFixed(2).replace('.', ',')} por unidad`
}

export interface PrecioTienda {
  producto_id: string
  precio_lista: number
  tipo: TipoDescuento | null
  valor: number | null
  precio_final: number
}

export async function preciosParaTienda(tiendaId: string): Promise<PrecioTienda[]> {
  const filas = exigir(await cliente().rpc('precios_para_tienda', { p_tienda_id: tiendaId })) as PrecioTienda[]
  return filas.map((f) => ({
    ...f,
    precio_lista: Number(f.precio_lista),
    valor: f.valor === null ? null : Number(f.valor),
    precio_final: Number(f.precio_final),
  }))
}

export interface DescuentoGuardado {
  id: string
  producto_id: string
  tipo: TipoDescuento
  valor: number
  motivo: string | null
  creado_en: string
}

export async function descuentosDeTienda(tiendaId: string): Promise<DescuentoGuardado[]> {
  const filas = exigir(
    await cliente()
      .from('descuentos_tienda')
      .select('id, producto_id, tipo, valor, motivo, creado_en')
      .eq('tienda_id', tiendaId)
      .eq('activo', true),
  ) as DescuentoGuardado[]
  return filas.map((f) => ({ ...f, valor: Number(f.valor) }))
}

export async function guardarDescuentoTienda(e: { tiendaId: string; productoId: string; descuento: Descuento | null; motivo: string }) {
  exigir(
    await cliente().rpc('guardar_descuento_tienda', {
      p_tienda_id: e.tiendaId,
      p_producto_id: e.productoId,
      p_tipo: e.descuento?.tipo ?? null,
      p_valor: e.descuento?.valor ?? null,
      p_motivo: e.motivo,
    }),
  )
}
