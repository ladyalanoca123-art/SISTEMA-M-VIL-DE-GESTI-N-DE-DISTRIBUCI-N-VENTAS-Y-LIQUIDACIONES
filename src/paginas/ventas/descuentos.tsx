import { claseAccionNormal } from '../../componentes/ui'
import { useState } from 'react'
import { textoDescuento, type TipoDescuento } from '../../datos/descuentos'
import { formatoImporte } from '../../lib/formato'
import type { CambioPrecio, PrecioLinea } from './usarDescuentos'

/** Precio de una línea con su descuento y, si el usuario tiene permiso, el editor para cambiarlo. */
export function PrecioConDescuento({
  nombre,
  precio,
  cambio,
  puede,
  moneda,
  alCambiar,
}: {
  nombre: string
  precio: PrecioLinea
  cambio: CambioPrecio | undefined
  puede: boolean
  moneda: string
  alCambiar: (c: CambioPrecio | null) => void
}) {
  const [abierto, setAbierto] = useState(Boolean(cambio))
  const conDescuento = precio.descuento !== null && precio.descuento.valor > 0 && precio.final !== null && precio.final !== precio.lista
  return (
    <div className="mt-1 text-sm">
      {conDescuento ? (
        <p className="text-slate-600">
          Lista <span className="line-through">{formatoImporte(precio.lista, moneda)}</span> · descuento{' '}
          {textoDescuento(precio.descuento!, moneda)}
          {!precio.cambiado && ' (de la tienda)'} · <strong className="text-marino-900">{formatoImporte(precio.final, moneda)}</strong>
        </p>
      ) : null}
      {puede && !abierto && (
        <button type="button" className={`${claseAccionNormal} mt-2`} onClick={() => setAbierto(true)}>
          Cambiar precio de {nombre}
        </button>
      )}
      {puede && abierto && (
        <fieldset className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2" aria-label={`Descuento de ${nombre}`}>
          <select
            aria-label={`Tipo de descuento de ${nombre}`}
            value={cambio?.tipo ?? precio.descuento?.tipo ?? 'monto'}
            onChange={(e) => alCambiar({ tipo: e.target.value as TipoDescuento, texto: cambio?.texto ?? '' })}
            className="h-12 rounded-lg border border-slate-300 bg-superficie px-2"
          >
            <option value="monto">{moneda || 'Monto'} menos por unidad</option>
            <option value="porcentaje">% menos</option>
          </select>
          <input
            inputMode="decimal"
            aria-label={`Descuento de ${nombre}`}
            placeholder="0"
            value={cambio?.texto ?? ''}
            onChange={(e) => alCambiar({ tipo: cambio?.tipo ?? precio.descuento?.tipo ?? 'monto', texto: e.target.value })}
            className={`h-12 w-24 rounded-lg border px-2 text-center ${precio.error ? 'border-red-500' : 'border-slate-300'}`}
          />
          <button
            type="button"
            className={claseAccionNormal}
            onClick={() => {
              alCambiar(null)
              setAbierto(false)
            }}
          >
            Quitar cambio
          </button>
          <p className="w-full text-xs text-slate-500">
            Vacío o 0 = precio de lista. No puede quedar por debajo del costo de la empresa (lo revisa el sistema al confirmar).
          </p>
        </fieldset>
      )}
      {precio.error && <p className="mt-1 text-red-700">{precio.error}</p>}
    </div>
  )
}

/** En el detalle de un documento ya guardado: precio de lista y descuento, si hubo. */
export function NotaDescuento({
  lista,
  unitario,
  cantidad,
  moneda,
}: {
  lista: number | null | undefined
  unitario: number
  cantidad: number
  moneda: string
}) {
  if (!lista || lista === unitario) return null
  const total = Math.round((lista - unitario) * cantidad * 100) / 100
  return (
    <p className="text-sm text-slate-500">
      Precio de lista {formatoImporte(lista, moneda)} · descuento {formatoImporte(total, moneda)}
    </p>
  )
}
