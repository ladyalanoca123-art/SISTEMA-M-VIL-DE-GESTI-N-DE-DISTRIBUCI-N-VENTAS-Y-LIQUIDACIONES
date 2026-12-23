import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EstadoConsulta, ListaVacia, Tarjeta, Volver, claseAccionNormal } from '../../componentes/ui'
import {
  claves,
  useCatalogo,
  useDevolucionesActivas,
  useMercaderiaEnPoder,
  useMoneda,
  useProductos,
  useTiendas,
} from '../../datos/consultas'
import type { Tienda } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { devolucionesActivas } from '../../datos/pagos'
import { registrarDevolucion, registrarVenta } from '../../datos/ventas'
import { coincide, formatoCantidad, formatoImporte, subtotal } from '../../lib/formato'
import { BotonQuitar, CondicionPago, ElegirTienda, FiltroProductos } from './comunes'
import { PrecioConDescuento } from './descuentos'
import { useDescuentos, usePuedeDarDescuentos } from './usarDescuentos'
import { cantidadValida, CLASE_BARRA, faltaEnPago, nombrar, PAGO_VACIO, sinCantidad, type ValorPago } from './logica'

type Tipo = 'venta' | 'devolucion'
type Paso = 1 | 2 | 3
/** Cómo se anota lo vendido (D-09 abierta: se permiten las dos formas). */
type ModoVenta = 'vendido' | 'queda'

export const NuevaVenta = () => <Formulario tipo="venta" />
export function NuevaDevolucion() {
  const activas = useDevolucionesActivas()
  const { isLoading } = useQuery({ queryKey: claves.devolucionesActivas, queryFn: devolucionesActivas })
  if (isLoading) return null
  if (!activas)
    return (
      <section className="flex flex-col gap-4">
        <Volver to="/ventas" texto="Ventas" />
        <Mensaje tipo="aviso">
          Las devoluciones están desactivadas. El administrador las activa en Configuración, Parámetros comerciales.
        </Mensaje>
      </section>
    )
  return <Formulario tipo="devolucion" />
}

const TEXTOS = {
  venta: { titulo: 'Registrar venta', volver: 'Ventas', confirmar: 'Confirmar venta', grupo: 'Confirmar venta' },
  devolucion: { titulo: 'Registrar devolución', volver: 'Devoluciones', confirmar: 'Confirmar devolución', grupo: 'Confirmar devolución' },
}

/**
 * Venta o devolución en una tienda que paga solo lo que vende (consignación).
 * Solo se pueden elegir productos que la tienda tiene en su poder, y como máximo esa cantidad.
 */
function Formulario({ tipo }: { tipo: Tipo }) {
  const [parametros] = useSearchParams()
  const navegar = useNavigate()
  const qc = useQueryClient()
  const { enLinea } = useAuth()
  const moneda = useMoneda()
  const tiendas = useTiendas()
  const productos = useProductos()
  const motivos = useCatalogo('motivos_devolucion')

  const [clave] = useState(() => crypto.randomUUID())
  const inicial = parametros.get('tienda') ?? ''
  const [tiendaId, setTiendaId] = useState(inicial)
  const [paso, setPaso] = useState<Paso>(inicial ? 2 : 1)
  const [modo, setModo] = useState<ModoVenta>('vendido')
  const [textos, setTextos] = useState<Record<string, string>>({})
  const [busqueda, setBusqueda] = useState('')
  const [elegidos, setElegidos] = useState<Set<string> | null>(null)
  const [motivosLinea, setMotivosLinea] = useState<Record<string, string>>({})
  const [observacion, setObservacion] = useState('')
  const [pago, setPago] = useState<ValorPago>(PAGO_VACIO)
  const [pidiendoConfirmacion, setPidiendoConfirmacion] = useState(false)

  const tienda = tiendas.data?.find((t) => t.id === tiendaId)
  const enPoder = useMercaderiaEnPoder(tiendaId)
  const precios = useMemo(() => new Map((productos.data ?? []).map((p) => [p.id, p.precio_actual])), [productos.data])
  const disponibles = (enPoder.data ?? []).filter((m) => m.en_poder > 0)
  // Descuentos solo en ventas; las devoluciones se valoran al precio de lista.
  const descuentos = useDescuentos(tipo === 'venta' ? tiendaId : '')
  const puedeDescuento = usePuedeDarDescuentos()

  const guardarVenta = useGuardar(registrarVenta, [claves.ventas, claves.mercaderia], 'Venta registrada exitosamente')
  const guardarDevolucion = useGuardar(registrarDevolucion, [claves.devoluciones, claves.mercaderia], 'Devolución registrada exitosamente')
  const guardar = tipo === 'venta' ? guardarVenta : guardarDevolucion

  const lineas = disponibles
    .filter((m) => (textos[m.producto_id] ?? '').trim() !== '')
    .map((m) => {
      const texto = textos[m.producto_id]
      const leido = sinCantidad(texto) ? 0 : cantidadValida(texto)
      // En modo "lo que queda", lo vendido es lo que tenía menos lo que queda.
      const cantidad = tipo === 'venta' && modo === 'queda' && leido !== null ? Math.round((m.en_poder - leido) * 1000) / 1000 : leido
      const lista = precios.get(m.producto_id) ?? null
      const conDescuento = tipo === 'venta' ? descuentos.precioDe(m.producto_id, lista) : null
      const precio = conDescuento ? conDescuento.final : lista
      const errorCantidad =
        leido === null
          ? 'Cantidad no válida'
          : cantidad === null || cantidad < 0
            ? `No puede quedar más de lo que tiene (${formatoCantidad(m.en_poder)})`
            : cantidad > m.en_poder
              ? `La tienda solo tiene ${formatoCantidad(m.en_poder)}`
              : lista === null && cantidad > 0
                ? 'Sin precio vigente'
                : null
      const error = errorCantidad ?? conDescuento?.error ?? null
      return {
        m,
        cantidad: cantidad ?? 0,
        precio,
        conDescuento,
        errorCantidad,
        error,
        subtotal: error || precio === null ? 0 : subtotal(cantidad ?? 0, precio),
      }
    })
    .filter((l) => l.errorCantidad !== null || l.cantidad > 0)

  const errores = lineas.filter((l) => l.error)
  const erroresCantidad = lineas.filter((l) => l.errorCantidad)
  const visibles = disponibles
    .filter((m) => elegidos === null || (elegidos.has(m.producto_id) && m.producto_id in textos))
    .filter((m) => coincide(busqueda, [m.productos?.codigo, m.productos?.nombre]))
  const limpiarLista = () => {
    setTextos({})
    setBusqueda('')
    setElegidos(null)
  }
  const total = Math.round(lineas.reduce((s, l) => s + l.subtotal * 100, 0)) / 100
  const faltaMotivo = tipo === 'devolucion' && lineas.some((l) => !motivosLinea[l.m.producto_id])
  const faltaPago = tipo === 'venta' ? faltaEnPago(pago) : null
  // Un descuento con error se corrige en el resumen: no impide llegar hasta ahí, solo confirmar.
  const puedeVerResumen =
    tienda &&
    lineas.length > 0 &&
    erroresCantidad.length === 0 &&
    (tipo === 'devolucion' || (!descuentos.consulta.isLoading && !descuentos.consulta.error))
  const listo = puedeVerResumen && errores.length === 0

  const enviar = async () => {
    if (!listo || !tienda) return
    try {
      const id =
        tipo === 'venta'
          ? await guardarVenta.mutateAsync({
              clave,
              tiendaId,
              condicion: pago.condicion!,
              lineas: lineas.map((l) => ({
                producto_id: l.m.producto_id,
                cantidad: l.cantidad,
                descuento: descuentos.envio(l.m.producto_id),
              })),
              totalEsperado: total,
              medioPagoId: pago.medioPagoId || null,
              referencia: pago.referencia,
              observacion,
            })
          : await guardarDevolucion.mutateAsync({
              clave,
              tiendaId,
              lineas: lineas.map((l) => ({ producto_id: l.m.producto_id, cantidad: l.cantidad, motivo_id: motivosLinea[l.m.producto_id] })),
              observacion,
            })
      navegar(`/ventas/${tipo === 'venta' ? 'ventas' : 'devoluciones'}/${id}`, { replace: true })
    } catch {
      setPidiendoConfirmacion(false)
      await qc.invalidateQueries({ queryKey: claves.productos })
      await qc.invalidateQueries({ queryKey: claves.mercaderia })
      await qc.invalidateQueries({ queryKey: claves.descuentos })
    }
  }

  const bloqueo = (t: Tienda) =>
    t.modalidad === 'firme'
      ? tipo === 'venta'
        ? 'Paga cada entrega: su venta se registra al distribuir'
        : 'Paga cada entrega: sus devoluciones están pendientes de definir (D-25)'
      : t.modalidad === null
        ? 'Falta su forma de pago: se completa en Editar tienda'
        : null

  const t = TEXTOS[tipo]
  const motivosActivos = (motivos.data ?? []).filter((m) => m.activo)

  return (
    <section className="flex flex-col gap-4">
      <Volver to={`/ventas?tipo=${tipo === 'venta' ? 'ventas' : 'devoluciones'}`} texto={t.volver} />
      <Encabezado titulo={t.titulo}>Paso {paso} de 3</Encabezado>

      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {descuentos.consulta.error && (
        <Mensaje tipo="error">No se pudieron leer los precios especiales de la tienda. Revisa la conexión y vuelve a intentar.</Mensaje>
      )}

      {paso === 1 && (
        <EstadoConsulta cargando={tiendas.isLoading} error={tiendas.error}>
          <ElegirTienda
            tiendas={(tiendas.data ?? []).filter((x) => x.activo)}
            elegida={tiendaId}
            bloqueo={bloqueo}
            alElegir={(id) => {
              setTiendaId(id)
              limpiarLista()
              descuentos.reiniciar()
              setPaso(2)
            }}
          />
        </EstadoConsulta>
      )}

      {paso === 2 && tienda && (
        <EstadoConsulta cargando={enPoder.isLoading || productos.isLoading} error={enPoder.error ?? productos.error}>
          <p className="flex items-center justify-between gap-2 rounded-lg bg-marino-50 px-3 py-2 text-sm text-marino-900">
            <span>
              Tienda: <strong>{tienda.nombre}</strong>
            </span>
            <button type="button" className={claseAccionNormal} onClick={() => setPaso(1)}>
              Cambiar
            </button>
          </p>
          {bloqueo(tienda) && <Mensaje tipo="aviso">{bloqueo(tienda)}</Mensaje>}
          {tipo === 'venta' && (
            <fieldset className="grid grid-cols-2 gap-2" aria-label="Cómo anotar">
              {(
                [
                  ['vendido', 'Anotar lo vendido'],
                  ['queda', 'Contar lo que queda'],
                ] as const
              ).map(([valor, texto]) => (
                <label
                  key={valor}
                  className={`flex items-center justify-center min-h-14 gap-2 rounded-2xl border-2 px-2 py-2 text-base leading-tight font-semibold ${
                    modo === valor ? 'border-marino-900 bg-marino-50 text-marino-900' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    className="size-5 shrink-0"
                    name="modo"
                    checked={modo === valor}
                    onChange={() => {
                      setModo(valor)
                      limpiarLista()
                    }}
                  />
                  {texto}
                </label>
              ))}
            </fieldset>
          )}
          {tipo === 'devolucion' && motivosActivos.length === 0 && !motivos.isLoading && (
            <Mensaje tipo="aviso">No hay motivos de devolución activos. El administrador los agrega en Configuración.</Mensaje>
          )}
          {disponibles.length === 0 ? (
            <ListaVacia>Esta tienda no tiene mercadería en su poder.</ListaVacia>
          ) : (
            <FiltroProductos
              busqueda={busqueda}
              alBuscar={setBusqueda}
              texto="Buscar producto por código o nombre"
              idsConCantidad={lineas.map((l) => l.m.producto_id)}
              elegidos={elegidos}
              alVerElegidos={setElegidos}
            />
          )}
          {disponibles.length > 0 && visibles.length === 0 && (
            <ListaVacia>
              {elegidos !== null && busqueda.trim() === '' ? 'Todavía no hay productos elegidos.' : 'Ningún producto coincide.'}
            </ListaVacia>
          )}
          {visibles.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Mercadería de la tienda">
              {visibles.map((m) => {
                const linea = lineas.find((l) => l.m.producto_id === m.producto_id)
                const nombre = m.productos?.nombre ?? ''
                return (
                  <li key={m.producto_id} className={`rounded-xl bg-superficie p-3 shadow-sm ${linea ? 'ring-2 ring-marino-600' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-900">{nombre}</span>
                        <span className="block text-sm text-slate-500">
                          Tiene {formatoCantidad(m.en_poder)} {m.productos?.unidad} ·{' '}
                          {formatoImporte(
                            tipo === 'venta'
                              ? descuentos.precioDe(m.producto_id, precios.get(m.producto_id) ?? null).final
                              : precios.get(m.producto_id),
                            moneda,
                          )}
                        </span>
                      </span>
                      {linea && !linea.error && (
                        <span className="shrink-0 text-right">
                          {tipo === 'venta' && modo === 'queda' && (
                            <span className="block text-xs text-slate-500">vendió {formatoCantidad(linea.cantidad)}</span>
                          )}
                          <span className="block font-semibold">{formatoImporte(linea.subtotal, moneda)}</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        inputMode="decimal"
                        enterKeyHint="done"
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        aria-label={`${tipo === 'devolucion' ? 'Cantidad devuelta' : modo === 'queda' ? 'Queda' : 'Cantidad vendida'} de ${nombre}`}
                        aria-invalid={Boolean(linea?.error)}
                        placeholder={modo === 'queda' && tipo === 'venta' ? 'Queda' : '0'}
                        value={textos[m.producto_id] ?? ''}
                        onChange={(e) => setTextos((x) => ({ ...x, [m.producto_id]: e.target.value }))}
                        className={`h-13 w-24 scroll-mt-20 scroll-mb-64 rounded-lg border px-2 text-center text-lg ${linea?.error ? 'border-red-500' : 'border-slate-300'}`}
                      />
                      {tipo === 'devolucion' && linea && (
                        <select
                          aria-label={`Motivo de ${nombre}`}
                          value={motivosLinea[m.producto_id] ?? ''}
                          onChange={(e) => setMotivosLinea((x) => ({ ...x, [m.producto_id]: e.target.value }))}
                          className="h-13 min-w-0 flex-1 rounded-lg border border-slate-300 bg-superficie px-2"
                        >
                          <option value="">Motivo…</option>
                          {motivosActivos.map((mo) => (
                            <option key={mo.id} value={mo.id}>
                              {mo.nombre}
                            </option>
                          ))}
                        </select>
                      )}
                      {linea && (
                        <BotonQuitar nombre={nombre} alQuitar={() => setTextos(({ [m.producto_id]: _quitado, ...resto }) => resto)} />
                      )}
                    </div>
                    {linea?.error && <p className="mt-1 text-sm text-red-700">{linea.error}</p>}
                  </li>
                )
              })}
            </ul>
          )}
        </EstadoConsulta>
      )}

      {paso === 3 && tienda && (
        <>
          <div className="rounded-xl bg-marca p-4 text-white">
            <p className="text-sm opacity-80">{tipo === 'venta' ? 'Venta a' : 'Devolución de'}</p>
            <p className="text-2xl font-bold">{tienda.nombre}</p>
          </div>
          <Tarjeta titulo="Detalle">
            <ul className="divide-y divide-slate-100" aria-label="Detalle">
              {lineas.map((l) => (
                <li key={l.m.producto_id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-slate-900">{l.m.productos?.nombre}</span>
                    <span className="font-semibold">{formatoImporte(l.subtotal, moneda)}</span>
                  </div>
                  <p className="text-sm text-slate-500">
                    {formatoCantidad(l.cantidad)} {l.m.productos?.unidad} × {formatoImporte(l.precio, moneda)} · le quedarán{' '}
                    {formatoCantidad(Math.round((l.m.en_poder - l.cantidad) * 1000) / 1000)}
                    {tipo === 'devolucion' && ` · ${motivosActivos.find((x) => x.id === motivosLinea[l.m.producto_id])?.nombre ?? ''}`}
                  </p>
                  {l.conDescuento && (
                    <PrecioConDescuento
                      nombre={l.m.productos?.nombre ?? ''}
                      precio={l.conDescuento}
                      cambio={descuentos.cambios[l.m.producto_id]}
                      puede={puedeDescuento}
                      moneda={moneda}
                      alCambiar={(c) => descuentos.cambiar(l.m.producto_id, c)}
                    />
                  )}
                </li>
              ))}
            </ul>
          </Tarjeta>
          {tipo === 'venta' && <CondicionPago tienda={tienda} valor={pago} alCambiar={setPago} />}
          <AreaTexto etiqueta="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
        </>
      )}

      {paso !== 1 && (
        <div className={CLASE_BARRA}>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-slate-600">{tipo === 'venta' ? 'Total' : 'Valor devuelto'}</span>
            <span className="text-2xl font-bold text-slate-900" aria-label={tipo === 'venta' ? 'Total de la venta' : 'Valor devuelto'}>
              {formatoImporte(total, moneda)}
            </span>
          </div>
          {paso === 2 && erroresCantidad.length > 0 && (
            <p className="text-sm text-red-700">
              Revisa {nombrar(erroresCantidad.map((l) => l.m.productos?.nombre ?? 'un producto'))}, o toca Quitar.
            </p>
          )}
          {paso === 2 && (
            <Boton disabled={!puedeVerResumen || faltaMotivo} onClick={() => setPaso(3)}>
              Siguiente: resumen
            </Boton>
          )}
          {paso === 2 && faltaMotivo && <p className="text-sm text-slate-600">Elige el motivo de cada producto devuelto.</p>}
          {paso === 3 && !pidiendoConfirmacion && (
            <div className="flex gap-2">
              <Boton variante="secundario" className="flex-1" onClick={() => setPaso(2)}>
                Volver
              </Boton>
              <Boton
                variante="guardar"
                className="flex-1"
                disabled={!listo || faltaMotivo || faltaPago !== null || !guardar.puedeGuardar}
                onClick={() => setPidiendoConfirmacion(true)}
              >
                Confirmar
              </Boton>
            </div>
          )}
          {paso === 3 && faltaPago && !pidiendoConfirmacion && <p className="text-sm text-slate-600">{faltaPago}</p>}
          {paso === 3 && pidiendoConfirmacion && (
            <div className="flex flex-col gap-2" role="group" aria-label={t.grupo}>
              <p className="text-sm text-slate-800">
                {tipo === 'venta' ? (
                  <>
                    ¿Confirmar la venta {pago.condicion === 'credito' ? 'al crédito' : 'al contado'} a <strong>{tienda?.nombre}</strong> por{' '}
                    <strong>{formatoImporte(total, moneda)}</strong>?
                  </>
                ) : (
                  <>
                    ¿Confirmar la devolución de <strong>{tienda?.nombre}</strong>?
                  </>
                )}{' '}
                Después ya no se puede editar, solo anular.
              </p>
              <div className="flex gap-2">
                <Boton variante="secundario" className="flex-1" onClick={() => setPidiendoConfirmacion(false)}>
                  Volver
                </Boton>
                <Boton variante="guardar" className="flex-1" disabled={!guardar.puedeGuardar} onClick={enviar}>
                  {guardar.isPending ? 'Enviando…' : 'Sí, confirmar'}
                </Boton>
              </div>
            </div>
          )}
          {!enLinea && <p className="text-sm text-amber-800">Sin conexión: no se puede confirmar hasta recuperar internet.</p>}
        </div>
      )}
    </section>
  )
}
