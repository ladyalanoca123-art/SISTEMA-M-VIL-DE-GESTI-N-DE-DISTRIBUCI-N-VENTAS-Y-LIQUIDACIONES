import { useState } from 'react'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Entrada, ListaVacia, Selector, Tarjeta, claseAccionPeligro } from '../../componentes/ui'
import { claves, useMoneda, useProductos } from '../../datos/consultas'
import { aplicarDescuento, errorDescuento, guardarDescuentoTienda, textoDescuento, type TipoDescuento } from '../../datos/descuentos'
import { useGuardar } from '../../datos/useGuardar'
import { formatoImporte, leerImporte } from '../../lib/formato'
import { usePreciosTienda, usePuedeDarDescuentos } from '../ventas/usarDescuentos'

/**
 * Precio especial de la tienda: un descuento guardado por producto que se aplica solo al vender o distribuir.
 * Lo ven todos; lo cambia quien tiene permiso para dar descuentos.
 */
export function PreciosEspeciales({ tiendaId }: { tiendaId: string }) {
  const moneda = useMoneda()
  const puede = usePuedeDarDescuentos()
  const productos = useProductos()
  const precios = usePreciosTienda(tiendaId)
  const [abierto, setAbierto] = useState(false)
  const [productoId, setProductoId] = useState('')
  const [tipo, setTipo] = useState<TipoDescuento>('monto')
  const [texto, setTexto] = useState('')
  const [motivo, setMotivo] = useState('')
  const guardar = useGuardar(guardarDescuentoTienda, [claves.descuentos], (v) =>
    v.descuento ? 'Precio especial guardado exitosamente' : 'Precio especial quitado',
  )

  const nombres = new Map((productos.data ?? []).map((p) => [p.id, `${p.nombre} (${p.codigo})`]))
  const especiales = (precios.data ?? []).filter((p) => p.tipo && p.valor)
  const lista = (precios.data ?? []).find((p) => p.producto_id === productoId)?.precio_lista ?? null
  const valor = texto.trim() === '' ? Number.NaN : leerImporte(texto)
  const error = lista !== null && Number.isFinite(valor) ? errorDescuento(lista, { tipo, valor }) : null

  if (!puede && especiales.length === 0) return null

  return (
    <Tarjeta titulo="Precios especiales">
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {especiales.length === 0 ? (
        <ListaVacia>Esta tienda paga el precio de lista en todos los productos.</ListaVacia>
      ) : (
        <ul className="divide-y divide-slate-100" aria-label="Precios especiales">
          {especiales.map((p) => (
            <li key={p.producto_id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="block font-medium text-marino-900">{nombres.get(p.producto_id) ?? 'Producto'}</span>
                <span className="block text-sm text-slate-500">
                  Lista {formatoImporte(p.precio_lista, moneda)} · descuento {textoDescuento({ tipo: p.tipo!, valor: p.valor! }, moneda)} ·{' '}
                  <strong className="text-marino-900">{formatoImporte(p.precio_final, moneda)}</strong>
                </span>
              </span>
              {puede && (
                <button
                  type="button"
                  className={`${claseAccionPeligro} shrink-0`}
                  disabled={!guardar.puedeGuardar}
                  aria-label={`Quitar precio especial de ${nombres.get(p.producto_id) ?? 'producto'}`}
                  onClick={() => guardar.mutate({ tiendaId, productoId: p.producto_id, descuento: null, motivo: 'Quitar precio especial' })}
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Se aplica solo al vender o distribuir a esta tienda. Al registrar se puede cambiar.</p>
      {puede && !abierto && (
        <Boton variante="secundario" className="mt-3 w-full" onClick={() => setAbierto(true)}>
          Agregar precio especial
        </Boton>
      )}
      {puede && abierto && (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            guardar.mutateAsync({ tiendaId, productoId, descuento: { tipo, valor }, motivo: motivo.trim() }).then(
              () => {
                setAbierto(false)
                setProductoId('')
                setTexto('')
                setMotivo('')
              },
              () => {},
            )
          }}
        >
          <Selector etiqueta="Producto" value={productoId} onChange={(e) => setProductoId(e.target.value)}>
            <option value="">Elegir…</option>
            {(precios.data ?? []).map((p) => (
              <option key={p.producto_id} value={p.producto_id}>
                {nombres.get(p.producto_id) ?? p.producto_id} · {formatoImporte(p.precio_lista, moneda)}
              </option>
            ))}
          </Selector>
          <Selector etiqueta="Tipo de descuento" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDescuento)}>
            <option value="monto">{moneda || 'Monto'} menos por unidad</option>
            <option value="porcentaje">% menos</option>
          </Selector>
          <Entrada
            etiqueta="Descuento"
            inputMode="decimal"
            value={texto}
            error={error ?? undefined}
            ayuda={
              lista !== null && Number.isFinite(valor) && !error
                ? `Precio final: ${formatoImporte(aplicarDescuento(lista, { tipo, valor }), moneda)}`
                : 'No puede quedar por debajo del costo de la empresa.'
            }
            onChange={(e) => setTexto(e.target.value)}
          />
          <Entrada etiqueta="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="guardar"
              className="flex-1"
              disabled={!guardar.puedeGuardar || !productoId || !Number.isFinite(valor) || valor <= 0 || error !== null}
            >
              Guardar
            </Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  )
}
