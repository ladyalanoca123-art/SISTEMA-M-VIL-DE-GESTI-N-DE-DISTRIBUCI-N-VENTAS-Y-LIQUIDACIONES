import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useAuth } from '../../auth/contexto'
import { claves } from '../../datos/consultas'
import {
  aplicarDescuento,
  errorDescuento,
  preciosParaTienda,
  puedeDarDescuentos,
  type Descuento,
  type TipoDescuento,
} from '../../datos/descuentos'
import { leerImporte } from '../../lib/formato'

/** Lo que el usuario escribió para cambiar el precio de una línea. */
export interface CambioPrecio {
  tipo: TipoDescuento
  texto: string
}

export interface PrecioLinea {
  lista: number | null
  final: number | null
  descuento: Descuento | null
  /** true si el usuario cambió el precio en esta venta (no es el guardado de la tienda). */
  cambiado: boolean
  error: string | null
}

export const usePuedeDarDescuentos = () => puedeDarDescuentos(useAuth().usuario)

export const usePreciosTienda = (tiendaId: string) =>
  useQuery({ queryKey: claves.preciosTienda(tiendaId), queryFn: () => preciosParaTienda(tiendaId), enabled: tiendaId !== '' })

function leerCambio(c: CambioPrecio): Descuento {
  const t = c.texto.trim()
  return { tipo: c.tipo, valor: t === '' ? 0 : leerImporte(t) }
}

/**
 * Precios de una tienda: precio de lista, descuento guardado para la tienda y cambios hechos en este documento.
 * El precio final lo vuelve a calcular la base de datos; aquí solo se muestra.
 */
export function useDescuentos(tiendaId: string, iniciales: Record<string, CambioPrecio> = {}) {
  const precios = usePreciosTienda(tiendaId)
  const [cambios, setCambios] = useState<Record<string, CambioPrecio>>(iniciales)
  const porProducto = useMemo(() => new Map((precios.data ?? []).map((p) => [p.producto_id, p])), [precios.data])

  const precioDe = useCallback(
    (productoId: string, listaRespaldo: number | null): PrecioLinea => {
      const guardado = porProducto.get(productoId)
      const lista = guardado?.precio_lista ?? listaRespaldo
      const cambio = cambios[productoId]
      const descuento: Descuento | null = cambio
        ? leerCambio(cambio)
        : guardado?.tipo && guardado.valor
          ? { tipo: guardado.tipo, valor: guardado.valor }
          : null
      if (lista === null) return { lista, final: null, descuento, cambiado: Boolean(cambio), error: null }
      const error = cambio && Number.isNaN(leerCambio(cambio).valor) ? 'Descuento no válido' : errorDescuento(lista, descuento)
      return { lista, final: error ? null : aplicarDescuento(lista, descuento), descuento, cambiado: Boolean(cambio), error }
    },
    [porProducto, cambios],
  )

  /** Lo que se envía en la línea: solo si el usuario cambió el precio. */
  const envio = useCallback((productoId: string) => (cambios[productoId] ? leerCambio(cambios[productoId]) : undefined), [cambios])

  const cambiar = useCallback((productoId: string, cambio: CambioPrecio | null) => {
    setCambios((c) => {
      const nuevo = { ...c }
      if (cambio) nuevo[productoId] = cambio
      else delete nuevo[productoId]
      return nuevo
    })
  }, [])

  return { consulta: precios, precioDe, envio, cambiar, cambios, reiniciar: () => setCambios({}) }
}
