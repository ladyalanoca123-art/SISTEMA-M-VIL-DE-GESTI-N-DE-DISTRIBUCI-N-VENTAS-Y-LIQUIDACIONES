import { useState } from 'react'
import { CirculoTienda } from '../../componentes/CirculoTienda'
import { Buscador, Entrada, Insignia, ListaVacia, Selector } from '../../componentes/ui'
import { useCatalogo } from '../../datos/consultas'
import type { Tienda } from '../../datos/tipos'
import type { EstadoPago } from '../../datos/ventas'
import { usePuedeVenderCredito, type ValorPago } from './logica'
import { coincide } from '../../lib/formato'
import type { EstadoDocumento } from '../../datos/distribuciones'

export function InsigniaEstado({ estado }: { estado: EstadoDocumento }) {
  if (estado === 'confirmada') return <Insignia tono="verde">Confirmada</Insignia>
  if (estado === 'borrador') return <Insignia tono="ambar">Borrador</Insignia>
  return <Insignia tono="gris">Anulada</Insignia>
}

export function ElegirTienda({
  tiendas,
  elegida,
  alElegir,
  bloqueo,
}: {
  tiendas: Tienda[]
  elegida: string
  alElegir: (id: string) => void
  /** Si devuelve un texto, la tienda se muestra pero no se puede elegir. */
  bloqueo?: (t: Tienda) => string | null
}) {
  const [busqueda, setBusqueda] = useState('')
  const lista = tiendas.filter((t) => coincide(busqueda, [t.nombre, t.responsable, t.direccion]))
  return (
    <div className="flex flex-col gap-3">
      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar tienda por nombre o apodo" />
      {lista.length === 0 ? (
        <ListaVacia>{tiendas.length === 0 ? 'Primero registra una tienda en la pestaña Tiendas.' : 'Ninguna tienda coincide.'}</ListaVacia>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Elegir tienda">
          {lista.map((t) => {
            const motivo = bloqueo?.(t) ?? null
            return (
              <li key={t.id}>
                <button
                  type="button"
                  disabled={motivo !== null}
                  onClick={() => alElegir(t.id)}
                  className={`flex w-full items-center gap-3 px-4 py-4 text-left text-[17px] hover:bg-slate-50 disabled:opacity-60 ${t.id === elegida ? 'bg-marino-50' : ''}`}
                >
                  <CirculoTienda id={t.id} nombre={t.nombre} />
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-900">{t.nombre}</span>
                    <span className="block text-sm text-slate-500">{motivo ?? [t.responsable, t.direccion].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * Buscador y vista "Todos / Elegidos" para listas largas de productos.
 * `elegidos` es null cuando se ven todos; si no, los productos que estaban elegidos al abrir la vista,
 * para que una fila no desaparezca mientras se borra la cantidad para escribir otra.
 */
export function FiltroProductos({
  busqueda,
  alBuscar,
  texto,
  idsConCantidad,
  elegidos,
  alVerElegidos,
}: {
  busqueda: string
  alBuscar: (v: string) => void
  texto: string
  idsConCantidad: string[]
  elegidos: Set<string> | null
  alVerElegidos: (v: Set<string> | null) => void
}) {
  const clase = (activo: boolean) =>
    `min-h-13 rounded-2xl border-2 px-3 py-2 text-base font-semibold ${activo ? 'border-marino-900 bg-marino-50 text-marino-900' : 'border-slate-300 bg-superficie text-slate-700'}`
  return (
    <>
      <Buscador valor={busqueda} alCambiar={alBuscar} texto={texto} />
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Productos que se muestran">
        <button type="button" aria-pressed={elegidos === null} className={clase(elegidos === null)} onClick={() => alVerElegidos(null)}>
          Todos
        </button>
        <button
          type="button"
          aria-pressed={elegidos !== null}
          className={clase(elegidos !== null)}
          onClick={() => {
            alBuscar('')
            alVerElegidos(new Set(idsConCantidad))
          }}
        >
          Elegidos ({idsConCantidad.length})
        </button>
      </div>
    </>
  )
}

export function BotonQuitar({ nombre, alQuitar }: { nombre: string; alQuitar: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Quitar ${nombre}`}
      onClick={alQuitar}
      className="ml-auto h-13 rounded-xl px-2 text-base font-semibold text-red-700 hover:bg-red-50"
    >
      Quitar
    </button>
  )
}

export function InsigniaPago({ estado }: { estado: EstadoPago | undefined }) {
  if (estado === 'pagado') return <Insignia tono="verde">Pagado</Insignia>
  if (estado === 'pago_parcial') return <Insignia tono="ambar">Pago parcial</Insignia>
  if (estado === 'pendiente') return <Insignia tono="ambar">Pendiente</Insignia>
  return null
}

/** Condición de pago (6.3): contado con medio de pago, o crédito solo si la tienda está autorizada y el usuario tiene permiso. */
export function CondicionPago({ tienda, valor, alCambiar }: { tienda: Tienda; valor: ValorPago; alCambiar: (v: ValorPago) => void }) {
  const puedeCredito = usePuedeVenderCredito()
  const medios = useCatalogo('medios_pago')
  const activos = (medios.data ?? []).filter((m) => m.activo)
  const avisoCredito = !tienda.credito_autorizado
    ? 'Esta tienda no tiene crédito autorizado: solo al contado.'
    : !puedeCredito
      ? 'No tienes permiso para vender al crédito: lo registra el administrador.'
      : null
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl bg-superficie p-4 shadow-sm">
      <legend className="sr-only">Condición de pago</legend>
      <p className="text-lg font-semibold text-slate-900">Condición de pago</p>
      <div className="grid grid-cols-2 gap-2">
        {(['contado', 'credito'] as const).map((c) => {
          const bloqueado = c === 'credito' && avisoCredito !== null
          return (
            <label
              key={c}
              className={`flex items-center justify-center min-h-14 gap-2.5 rounded-2xl border-2 px-3 py-3 text-lg font-semibold ${
                valor.condicion === c ? 'border-marino-900 bg-marino-50 text-marino-900' : 'border-slate-300 text-slate-700'
              } ${bloqueado ? 'opacity-50' : ''}`}
            >
              <input
                type="radio"
                className="size-5"
                name="condicion"
                value={c}
                disabled={bloqueado}
                checked={valor.condicion === c}
                onChange={() => alCambiar({ ...valor, condicion: c })}
              />
              {c === 'contado' ? 'Contado' : 'Crédito'}
            </label>
          )
        })}
      </div>
      {avisoCredito && <p className="text-sm text-slate-500">{avisoCredito}</p>}
      {valor.condicion === 'credito' && (
        <p className="text-sm text-slate-600">La venta queda con saldo igual al total y estado Pendiente. Sin intereses ni vencimientos.</p>
      )}
      {valor.condicion === 'contado' && (
        <>
          {activos.length === 0 && !medios.isLoading ? (
            <p className="text-sm text-red-700">No hay medios de pago activos. El administrador los agrega en Configuración.</p>
          ) : (
            <Selector
              etiqueta="Medio de pago"
              value={valor.medioPagoId}
              onChange={(e) => alCambiar({ ...valor, medioPagoId: e.target.value })}
            >
              <option value="">Elegir…</option>
              {activos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </Selector>
          )}
          <Entrada
            etiqueta="Referencia (opcional)"
            ayuda="Por ejemplo, el número de la transferencia."
            value={valor.referencia}
            onChange={(e) => alCambiar({ ...valor, referencia: e.target.value })}
          />
        </>
      )}
    </fieldset>
  )
}
