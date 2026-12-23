import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import {
  consignacionActiva,
  historialPrecios,
  leerDatosNegocio,
  listarCatalogo,
  listarCuentasPendientes,
  listarProductos,
  listarProveedores,
  listarTiendas,
  listarUsuarios,
  obtenerTienda,
  type TablaCatalogo,
} from './catalogos'
import { listarDistribuciones, mercaderiaEnPoder, obtenerDistribucion } from './distribuciones'
import { configuracionesLiquidacion, listarLiquidaciones, obtenerLiquidacion, porPagarEmpresa } from './liquidaciones'
import { devolucionesActivas, deudasTiendas, listarCobros, maxPagosPorVenta, pagosDeVenta } from './pagos'
import { listarDevoluciones, listarVentas, obtenerDevolucion, obtenerVenta, ventaDeDistribucion } from './ventas'

export const claves = {
  proveedores: ['proveedores'] as const,
  productos: ['productos'] as const,
  precios: (id: string, conCosto: boolean) => ['precios', id, conCosto] as const,
  tiendas: ['tiendas'] as const,
  tienda: (id: string) => ['tiendas', id] as const,
  catalogo: (t: TablaCatalogo) => ['catalogo', t] as const,
  negocio: ['negocio'] as const,
  usuarios: ['usuarios'] as const,
  pendientes: ['usuarios', 'pendientes'] as const,
  distribuciones: ['distribuciones'] as const,
  distribucionesDe: (tiendaId?: string) => ['distribuciones', 'lista', tiendaId ?? 'todas'] as const,
  distribucion: (id: string) => ['distribuciones', id] as const,
  mercaderia: ['mercaderia'] as const,
  mercaderiaDe: (tiendaId: string) => ['mercaderia', tiendaId] as const,
  ventas: ['ventas'] as const,
  ventasDe: (tiendaId?: string) => ['ventas', 'lista', tiendaId ?? 'todas'] as const,
  venta: (id: string) => ['ventas', id] as const,
  ventaDeDistribucion: (id: string) => ['ventas', 'distribucion', id] as const,
  devoluciones: ['devoluciones'] as const,
  devolucionesDe: (tiendaId?: string) => ['devoluciones', 'lista', tiendaId ?? 'todas'] as const,
  devolucion: (id: string) => ['devoluciones', id] as const,
  pagos: ['pagos'] as const,
  pagosDe: (ventaId: string) => ['pagos', 'venta', ventaId] as const,
  cobrosDe: (tiendaId?: string) => ['pagos', 'cobros', tiendaId ?? 'todas'] as const,
  deudas: ['pagos', 'deudas'] as const,
  maxPagos: ['parametros', 'max_pagos'] as const,
  devolucionesActivas: ['parametros', 'devoluciones'] as const,
  consignacionActiva: ['parametros', 'consignacion'] as const,
  liquidaciones: ['liquidaciones'] as const,
  liquidacion: (id: string) => ['liquidaciones', id] as const,
  porPagarEmpresa: ['liquidaciones', 'por_pagar'] as const,
  configLiquidacion: ['proveedores', 'liquidacion'] as const,
  descuentos: ['descuentos'] as const,
  preciosTienda: (tiendaId: string) => ['descuentos', 'precios', tiendaId] as const,
  descuentosTienda: (tiendaId: string) => ['descuentos', 'tienda', tiendaId] as const,
}

export const useProveedores = () => useQuery({ queryKey: claves.proveedores, queryFn: listarProveedores })
export const useProductos = () => useQuery({ queryKey: claves.productos, queryFn: listarProductos })
export const useTiendas = () => useQuery({ queryKey: claves.tiendas, queryFn: listarTiendas })
export const useTienda = (id: string) => useQuery({ queryKey: claves.tienda(id), queryFn: () => obtenerTienda(id) })
export const useCatalogo = (t: TablaCatalogo) => useQuery({ queryKey: claves.catalogo(t), queryFn: () => listarCatalogo(t) })
export const useDatosNegocio = () => useQuery({ queryKey: claves.negocio, queryFn: leerDatosNegocio })
export const useUsuarios = () => useQuery({ queryKey: claves.usuarios, queryFn: listarUsuarios })
export const useCuentasPendientes = () => useQuery({ queryKey: claves.pendientes, queryFn: listarCuentasPendientes })

export const useDistribuciones = (tiendaId?: string) =>
  useQuery({ queryKey: claves.distribucionesDe(tiendaId), queryFn: () => listarDistribuciones(tiendaId) })
export const useDistribucion = (id: string) => useQuery({ queryKey: claves.distribucion(id), queryFn: () => obtenerDistribucion(id) })
export const useMercaderiaEnPoder = (tiendaId: string) =>
  useQuery({ queryKey: claves.mercaderiaDe(tiendaId), queryFn: () => mercaderiaEnPoder(tiendaId) })

export const useVentas = (tiendaId?: string) => useQuery({ queryKey: claves.ventasDe(tiendaId), queryFn: () => listarVentas(tiendaId) })
export const useVenta = (id: string) => useQuery({ queryKey: claves.venta(id), queryFn: () => obtenerVenta(id) })
export const useVentaDeDistribucion = (id: string) =>
  useQuery({ queryKey: claves.ventaDeDistribucion(id), queryFn: () => ventaDeDistribucion(id) })
export const useDevoluciones = (tiendaId?: string) =>
  useQuery({ queryKey: claves.devolucionesDe(tiendaId), queryFn: () => listarDevoluciones(tiendaId) })
export const useDevolucion = (id: string) => useQuery({ queryKey: claves.devolucion(id), queryFn: () => obtenerDevolucion(id) })

export const usePagosDeVenta = (ventaId: string, habilitado = true) =>
  useQuery({ queryKey: claves.pagosDe(ventaId), queryFn: () => pagosDeVenta(ventaId), enabled: habilitado })
export const useCobros = (tiendaId?: string, habilitado = true) =>
  useQuery({ queryKey: claves.cobrosDe(tiendaId), queryFn: () => listarCobros(tiendaId), enabled: habilitado })
export const useDeudas = (habilitado = true) => useQuery({ queryKey: claves.deudas, queryFn: deudasTiendas, enabled: habilitado })
export const useLiquidaciones = () => useQuery({ queryKey: claves.liquidaciones, queryFn: listarLiquidaciones })
export const useLiquidacion = (id: string) => useQuery({ queryKey: claves.liquidacion(id), queryFn: () => obtenerLiquidacion(id) })
export const usePorPagarEmpresa = () => useQuery({ queryKey: claves.porPagarEmpresa, queryFn: porPagarEmpresa })
export const useConfigLiquidacion = () => useQuery({ queryKey: claves.configLiquidacion, queryFn: configuracionesLiquidacion })
export const useMaxPagos = () => useQuery({ queryKey: claves.maxPagos, queryFn: maxPagosPorVenta })
/** true solo si el negocio usa devoluciones; ante un error se ocultan. */
export const useDevolucionesActivas = () => useQuery({ queryKey: claves.devolucionesActivas, queryFn: devolucionesActivas }).data === true

/** true solo si el administrador activó la forma de pago "paga solo lo que vende" para elegirla en las tiendas. */
export const useConsignacionActiva = () => useQuery({ queryKey: claves.consignacionActiva, queryFn: consignacionActiva }).data === true
/** true si está activada o si alguna tienda activa todavía trabaja así: solo entonces hay ventas aparte de las entregas. */
export function useVentasAparte(): boolean {
  const activa = useConsignacionActiva()
  const tiendas = useTiendas().data ?? []
  return activa || tiendas.some((t) => t.activo && t.modalidad === 'consignacion')
}

export function usePrecios(productoId: string) {
  const { usuario } = useAuth()
  const conCosto = esAdministrador(usuario)
  return useQuery({ queryKey: claves.precios(productoId, conCosto), queryFn: () => historialPrecios(productoId, conCosto) })
}

/** Símbolo de moneda definido en los datos del negocio (vacío si no se definió). */
export function useMoneda(): string {
  return useDatosNegocio().data?.moneda ?? ''
}
