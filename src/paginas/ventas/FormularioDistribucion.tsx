import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EstadoConsulta, ListaVacia, Tarjeta, Volver } from '../../componentes/ui'
import { claves, useDistribucion, useMercaderiaEnPoder, useMoneda, useProductos, useTiendas } from '../../datos/consultas'
import { guardarDistribucion, type DistribucionConLineas } from '../../datos/distribuciones'
import type { ProductoConPrecio } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { coincide, formatoCantidad, formatoImporte, numeroDocumento, subtotal } from '../../lib/formato'
import { BotonQuitar, CondicionPago, ElegirTienda, FiltroProductos } from './comunes'
import { PrecioConDescuento } from './descuentos'
import { useDescuentos, usePreciosTienda, usePuedeDarDescuentos, type CambioPrecio, type PrecioLinea } from './usarDescuentos'
import { cantidadValida, CLASE_BARRA, faltaEnPago, nombrar, PAGO_VACIO, sinCantidad, type ValorPago } from './logica'

/** Nueva distribución. Acepta ?tienda=<id> para llegar con la tienda elegida desde su ficha. */
export function NuevaDistribucion() {
  const [parametros] = useSearchParams()
  return <Formulario tiendaInicial={parametros.get('tienda') ?? ''} />
}

/** Continuar un borrador guardado. */
export function EditarDistribucion() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useDistribucion(id)
  const precios = usePreciosTienda(data?.tienda_id ?? '')
  if (data && data.estado !== 'borrador') return <Navigate to={`/ventas/distribuciones/${id}`} replace />
  return (
    <EstadoConsulta cargando={isLoading || (Boolean(data) && precios.isLoading)} error={error ?? precios.error}>
      {data && precios.data && (
        <Formulario borrador={data} tiendaInicial={data.tienda_id} cambiosIniciales={cambiosDelBorrador(data, precios.data)} />
      )}
    </EstadoConsulta>
  )
}

type Paso = 1 | 2 | 3

/** Un borrador guarda el precio final de cada línea: si no coincide con el de la tienda, fue un cambio a mano. */
function cambiosDelBorrador(
  b: DistribucionConLineas,
  precios: { producto_id: string; precio_final: number }[],
): Record<string, CambioPrecio> {
  const finales = new Map(precios.map((p) => [p.producto_id, p.precio_final]))
  const cambios: Record<string, CambioPrecio> = {}
  for (const l of b.detalle_distribucion) {
    if (!l.precio_lista || finales.get(l.producto_id) === l.precio_unitario) continue
    const monto = Math.round((l.precio_lista - l.precio_unitario) * 100) / 100
    cambios[l.producto_id] = { tipo: 'monto', texto: monto === 0 ? '' : monto.toFixed(2).replace('.', ',') }
  }
  return cambios
}

function Formulario({
  borrador,
  tiendaInicial,
  cambiosIniciales,
}: {
  borrador?: DistribucionConLineas
  tiendaInicial: string
  cambiosIniciales?: Record<string, CambioPrecio>
}) {
  const navegar = useNavigate()
  const qc = useQueryClient()
  const { enLinea } = useAuth()
  const moneda = useMoneda()
  const tiendas = useTiendas()
  const productos = useProductos()

  // Clave de operación: se crea al abrir el formulario y se conserva en el borrador (Capa 1, 7.5).
  const [clave] = useState(() => borrador?.clave_operacion ?? crypto.randomUUID())
  const [paso, setPaso] = useState<Paso>(tiendaInicial ? 2 : 1)
  const [tiendaId, setTiendaId] = useState(tiendaInicial)
  const [cantidades, setCantidades] = useState<Record<string, string>>(() =>
    Object.fromEntries((borrador?.detalle_distribucion ?? []).map((l) => [l.producto_id, formatoCantidad(l.cantidad)])),
  )
  const [observacion, setObservacion] = useState(borrador?.observacion ?? '')
  const [pidiendoConfirmacion, setPidiendoConfirmacion] = useState(false)
  const [pago, setPago] = useState<ValorPago>(PAGO_VACIO)

  const guardar = useGuardar(guardarDistribucion, [claves.distribuciones, claves.mercaderia], (v) =>
    v.confirmar ? 'Entrega registrada exitosamente' : 'Borrador guardado',
  )

  const tienda = tiendas.data?.find((t) => t.id === tiendaId)
  const porId = useMemo(() => new Map((productos.data ?? []).map((p) => [p.id, p])), [productos.data])
  const descuentos = useDescuentos(tiendaId, cambiosIniciales)
  const puedeDescuento = usePuedeDarDescuentos()
  const { precioDe } = descuentos

  const lineas = useMemo(
    () =>
      Object.entries(cantidades)
        .filter(([, texto]) => !sinCantidad(texto))
        .map(([id, texto]) => {
          const producto = porId.get(id)
          const cantidad = cantidadValida(texto)
          const conDescuento = precioDe(id, producto?.precio_actual ?? null)
          const precio = conDescuento.final
          return {
            producto,
            id,
            texto,
            cantidad,
            precio,
            conDescuento,
            subtotal: cantidad !== null && precio !== null ? subtotal(cantidad, precio) : null,
          }
        }),
    [cantidades, porId, precioDe],
  )
  const errores = lineas.filter((l) => l.cantidad === null || l.precio === null || !l.producto?.activo)
  const erroresPrecio = lineas.filter((l) => l.conDescuento.error)
  const erroresCantidad = lineas.filter((l) => l.cantidad === null)
  const noEntregables = lineas.filter((l) => !l.producto?.activo || l.conDescuento.lista === null)
  const nombresDe = (ls: typeof lineas) => nombrar(ls.map((l) => l.producto?.nombre ?? 'un producto'))
  const total = Math.round(lineas.reduce((s, l) => s + (l.subtotal ?? 0) * 100, 0)) / 100
  const sinModalidad = tienda !== undefined && tienda.modalidad === null
  const firme = tienda?.modalidad === 'firme'
  // Un descuento con error se corrige en el resumen: no impide llegar hasta ahí, solo guardar.
  const puedeVerResumen =
    tienda &&
    !sinModalidad &&
    lineas.length > 0 &&
    erroresCantidad.length === 0 &&
    noEntregables.length === 0 &&
    !descuentos.consulta.isLoading &&
    !descuentos.consulta.error
  const listo = puedeVerResumen && errores.length === 0
  const faltaPago = firme ? faltaEnPago(pago) : null

  const enviar = async (confirmar: boolean) => {
    if (!listo) return
    try {
      const id = await guardar.mutateAsync({
        clave,
        tiendaId,
        lineas: lineas.map((l) => ({ producto_id: l.id, cantidad: l.cantidad!, descuento: descuentos.envio(l.id) })),
        observacion,
        confirmar,
        totalEsperado: total,
        condicion: firme ? pago.condicion : null,
        medioPagoId: pago.medioPagoId || null,
        referencia: pago.referencia,
        id: borrador?.id,
        version: borrador?.version,
      })
      await qc.invalidateQueries({ queryKey: claves.distribucion(id) })
      if (confirmar && firme) await qc.invalidateQueries({ queryKey: claves.ventas })
      navegar(`/ventas/distribuciones/${id}`, { replace: true })
    } catch {
      setPidiendoConfirmacion(false)
      // Si cambió un precio, se vuelven a leer los productos para mostrar el total nuevo.
      await qc.invalidateQueries({ queryKey: claves.productos })
      await qc.invalidateQueries({ queryKey: claves.descuentos })
    }
  }

  const titulo = borrador ? `Borrador ${numeroDocumento('DIS', borrador.numero)}` : 'Nueva distribución'

  return (
    <section className="flex flex-col gap-4">
      <Volver to={borrador ? `/ventas/distribuciones/${borrador.id}` : '/ventas'} texto={borrador ? 'Detalle' : 'Ventas'} />
      <Encabezado titulo={titulo}>Paso {paso} de 3</Encabezado>
      <ol className="-mt-3 flex gap-2 text-sm font-semibold" aria-label="Pasos">
        {(['Tienda', 'Productos', 'Resumen'] as const).map((nombre, i) => (
          <li key={nombre} className="flex-1">
            <button
              type="button"
              disabled={i + 1 > paso && !(i === 1 && tienda) && !(i === 2 && puedeVerResumen)}
              onClick={() => setPaso((i + 1) as Paso)}
              aria-current={paso === i + 1 ? 'step' : undefined}
              className={`min-h-11 w-full rounded-full px-1 py-1 ${paso === i + 1 ? 'bg-marino-900 text-white' : 'bg-slate-200 text-slate-600'} disabled:opacity-50`}
            >
              {i + 1}. {nombre}
            </button>
          </li>
        ))}
      </ol>

      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {descuentos.consulta.error && (
        <Mensaje tipo="error">No se pudieron leer los precios especiales de la tienda. Revisa la conexión y vuelve a intentar.</Mensaje>
      )}

      {paso === 1 && (
        <EstadoConsulta cargando={tiendas.isLoading} error={tiendas.error}>
          <ElegirTienda
            tiendas={(tiendas.data ?? []).filter((t) => t.activo)}
            bloqueo={(t) => (t.modalidad === null ? 'Falta definir cómo paga esta tienda' : null)}
            elegida={tiendaId}
            alElegir={(id) => {
              if (id !== tiendaId) descuentos.reiniciar()
              setTiendaId(id)
              setPaso(2)
            }}
          />
        </EstadoConsulta>
      )}

      {paso === 2 && (
        <EstadoConsulta cargando={productos.isLoading} error={productos.error}>
          {tienda && (
            <p className="rounded-lg bg-marino-50 px-3 py-2 text-sm text-marino-900">
              Tienda: <strong>{tienda.nombre}</strong>
              {firme && ' · debe todo lo que se le deja'}
            </p>
          )}
          {sinModalidad && (
            <Mensaje tipo="aviso">
              Falta definir si esta tienda paga solo lo que vende o debe todo lo que se le deja. El administrador lo define en la ficha de
              la tienda.
            </Mensaje>
          )}
          <ElegirProductos
            productos={productos.data ?? []}
            cantidades={cantidades}
            precioDe={precioDe}
            moneda={moneda}
            alCambiar={(id, texto) => setCantidades((c) => ({ ...c, [id]: texto }))}
            alQuitar={(id) => setCantidades(({ [id]: _quitada, ...resto }) => resto)}
          />
        </EstadoConsulta>
      )}

      {paso === 3 && tienda && (
        <Resumen
          tiendaId={tienda.id}
          tiendaNombre={tienda.nombre}
          lineas={lineas}
          total={total}
          moneda={moneda}
          puedeDescuento={puedeDescuento}
          cambios={descuentos.cambios}
          alCambiarPrecio={descuentos.cambiar}
          observacion={observacion}
          alCambiarObservacion={setObservacion}
        />
      )}
      {paso === 3 && tienda && firme && (
        <>
          <Mensaje tipo="aviso">Esta tienda debe todo lo que se le deja: al confirmar se registra también la venta.</Mensaje>
          <CondicionPago tienda={tienda} valor={pago} alCambiar={setPago} />
        </>
      )}

      {/* Barra inferior del formulario: total siempre visible y botón principal al alcance del pulgar. */}
      {paso !== 1 && (
        <div className={CLASE_BARRA}>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-slate-600">
              Total{lineas.length > 0 && ` · ${lineas.length} producto${lineas.length === 1 ? '' : 's'}`}
            </span>
            <span className="text-2xl font-bold text-slate-900" aria-label="Total de la distribución">
              {formatoImporte(total, moneda)}
            </span>
          </div>
          {erroresPrecio.length > 0 && <p className="text-sm text-red-700">Revisa los descuentos marcados en el resumen.</p>}
          {erroresCantidad.length > 0 && (
            <p className="text-sm text-red-700">
              Revisa las cantidades de {nombresDe(erroresCantidad)}: solo números, con 3 decimales como máximo. Si no lo lleva, toca Quitar.
            </p>
          )}
          {noEntregables.length > 0 && (
            <p className="text-sm text-red-700">Quita {nombresDe(noEntregables)}: está inactivo o no tiene precio vigente.</p>
          )}
          {paso === 2 && lineas.length === 0 && (
            <p className="text-sm text-slate-600">Pon cantidad solo a los productos que lleva. Los demás déjalos vacíos.</p>
          )}
          {paso === 2 && (
            <Boton disabled={!puedeVerResumen} onClick={() => setPaso(3)}>
              Siguiente: resumen
            </Boton>
          )}
          {paso === 3 && !pidiendoConfirmacion && (
            <div className="flex gap-2">
              <Boton variante="secundario" className="flex-1" disabled={!listo || !guardar.puedeGuardar} onClick={() => enviar(false)}>
                Guardar borrador
              </Boton>
              <Boton
                variante="guardar"
                className="flex-1"
                disabled={!listo || faltaPago !== null || !guardar.puedeGuardar}
                onClick={() => setPidiendoConfirmacion(true)}
              >
                Confirmar
              </Boton>
            </div>
          )}
          {paso === 3 && pidiendoConfirmacion && (
            <div className="flex flex-col gap-2" role="group" aria-label="Confirmar distribución">
              <p className="text-sm text-slate-800">
                ¿Confirmar la entrega a <strong>{tienda?.nombre}</strong> por <strong>{formatoImporte(total, moneda)}</strong>
                {firme && <> como venta {pago.condicion === 'credito' ? 'al crédito' : 'al contado'}</>}? Después ya no se puede editar,
                solo anular.
              </p>
              <div className="flex gap-2">
                <Boton variante="secundario" className="flex-1" onClick={() => setPidiendoConfirmacion(false)}>
                  Volver
                </Boton>
                <Boton variante="guardar" className="flex-1" disabled={!guardar.puedeGuardar} onClick={() => enviar(true)}>
                  {guardar.isPending ? 'Enviando…' : 'Sí, confirmar'}
                </Boton>
              </div>
            </div>
          )}
          {paso === 3 && faltaPago && !pidiendoConfirmacion && <p className="text-sm text-slate-600">{faltaPago}</p>}
          {paso === 3 && !enLinea && (
            <p className="text-sm text-amber-800">Sin conexión: no se puede guardar ni confirmar hasta recuperar internet.</p>
          )}
        </div>
      )}
    </section>
  )
}

function ElegirProductos({
  productos,
  cantidades,
  precioDe,
  moneda,
  alCambiar,
  alQuitar,
}: {
  productos: ProductoConPrecio[]
  cantidades: Record<string, string>
  precioDe: (id: string, lista: number | null) => PrecioLinea
  moneda: string
  alCambiar: (id: string, texto: string) => void
  alQuitar: (id: string) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [elegidos, setElegidos] = useState<Set<string> | null>(null)
  const conCantidad = (id: string) => !sinCantidad(cantidades[id] ?? '')
  const activos = productos.filter((p) => p.activo || conCantidad(p.id))
  // El orden no cambia al anotar: si un producto saltara de lugar, el siguiente toque caería en otro.
  const lista = activos
    .filter((p) => elegidos === null || (elegidos.has(p.id) && p.id in cantidades))
    .filter((p) => coincide(busqueda, [p.codigo, p.codigo_barras, p.nombre, p.categoria]))

  const sumar = (id: string, delta: number) => {
    const actual = cantidadValida(cantidades[id] ?? '') ?? 0
    const nueva = Math.max(0, Math.round((actual + delta) * 1000) / 1000)
    if (nueva === 0) alQuitar(id)
    else alCambiar(id, formatoCantidad(nueva))
  }

  return (
    <div className="flex flex-col gap-3">
      <FiltroProductos
        busqueda={busqueda}
        alBuscar={setBusqueda}
        texto="Buscar producto por código, código de barras o nombre"
        idsConCantidad={activos.filter((p) => conCantidad(p.id)).map((p) => p.id)}
        elegidos={elegidos}
        alVerElegidos={setElegidos}
      />
      {lista.length === 0 ? (
        <ListaVacia>
          {activos.length === 0
            ? 'Primero registra productos en Configuración.'
            : elegidos !== null && busqueda.trim() === ''
              ? 'Todavía no hay productos elegidos.'
              : 'Ningún producto coincide.'}
        </ListaVacia>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Productos">
          {lista.map((p) => {
            const texto = cantidades[p.id] ?? ''
            const cantidad = cantidadValida(texto)
            const elegido = conCantidad(p.id)
            const invalida = elegido && cantidad === null
            const sinPrecio = p.precio_actual === null
            const final = precioDe(p.id, p.precio_actual).final
            return (
              <li key={p.id} className={`rounded-xl bg-white p-3 shadow-sm ${elegido ? 'ring-2 ring-marino-600' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-900">{p.nombre}</span>
                    <span className="block text-sm text-slate-500">
                      {p.codigo} · {p.unidad} · {sinPrecio ? 'sin precio vigente' : formatoImporte(final ?? p.precio_actual, moneda)}
                    </span>
                  </span>
                  {cantidad !== null && final !== null && (
                    <span className="shrink-0 text-right font-semibold text-slate-900">
                      {formatoImporte(subtotal(cantidad, final), moneda)}
                    </span>
                  )}
                </div>
                {sinPrecio && elegido && (
                  <div className="mt-2 flex">
                    <BotonQuitar nombre={p.nombre} alQuitar={() => alQuitar(p.id)} />
                  </div>
                )}
                {!sinPrecio && (
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Quitar uno de ${p.nombre}`}
                      onClick={() => sumar(p.id, -1)}
                      className="size-13 shrink-0 rounded-xl border-2 border-marino-200 bg-marino-50 text-3xl leading-none font-semibold text-marino-900 active:bg-marino-100"
                    >
                      −
                    </button>
                    <input
                      inputMode="decimal"
                      enterKeyHint="done"
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      aria-label={`Cantidad de ${p.nombre}`}
                      aria-invalid={invalida}
                      value={texto}
                      placeholder="0"
                      onChange={(e) => alCambiar(p.id, e.target.value)}
                      className={`h-13 w-24 min-w-14 shrink scroll-mt-20 scroll-mb-64 rounded-lg border px-2 text-center text-xl font-semibold ${invalida ? 'border-red-500' : 'border-slate-300'}`}
                    />
                    <button
                      type="button"
                      aria-label={`Agregar uno de ${p.nombre}`}
                      onClick={() => sumar(p.id, 1)}
                      className="size-13 shrink-0 rounded-xl border-2 border-marino-200 bg-marino-50 text-3xl leading-none font-semibold text-marino-900 active:bg-marino-100"
                    >
                      +
                    </button>
                    {elegido && <BotonQuitar nombre={p.nombre} alQuitar={() => alQuitar(p.id)} />}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

interface LineaResumen {
  id: string
  producto: ProductoConPrecio | undefined
  cantidad: number | null
  precio: number | null
  conDescuento: PrecioLinea
  subtotal: number | null
}

function Resumen({
  tiendaId,
  tiendaNombre,
  lineas,
  total,
  moneda,
  puedeDescuento,
  cambios,
  alCambiarPrecio,
  observacion,
  alCambiarObservacion,
}: {
  tiendaId: string
  tiendaNombre: string
  lineas: LineaResumen[]
  total: number
  moneda: string
  puedeDescuento: boolean
  cambios: Record<string, CambioPrecio>
  alCambiarPrecio: (id: string, c: CambioPrecio | null) => void
  observacion: string
  alCambiarObservacion: (v: string) => void
}) {
  const enPoder = useMercaderiaEnPoder(tiendaId)
  const tiene = new Map((enPoder.data ?? []).map((m) => [m.producto_id, m.en_poder]))
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-marino-900 p-4 text-white">
        <p className="text-sm opacity-80">Entregar a</p>
        <p className="text-2xl font-bold">{tiendaNombre}</p>
      </div>
      <Tarjeta titulo="Detalle">
        <ul className="divide-y divide-slate-100" aria-label="Detalle de la distribución">
          {lineas.map((l) => (
            <li key={l.id} className="py-2">
              <div className="flex justify-between gap-2">
                <span className="font-medium text-slate-900">{l.producto?.nombre}</span>
                <span className="font-semibold">{formatoImporte(l.subtotal, moneda)}</span>
              </div>
              <p className="text-sm text-slate-500">
                {formatoCantidad(l.cantidad)} {l.producto?.unidad} × {formatoImporte(l.precio, moneda)}
                {l.cantidad !== null && <> · la tienda quedará con {formatoCantidad((tiene.get(l.id) ?? 0) + l.cantidad)}</>}
              </p>
              <PrecioConDescuento
                nombre={l.producto?.nombre ?? ''}
                precio={l.conDescuento}
                cambio={cambios[l.id]}
                puede={puedeDescuento}
                moneda={moneda}
                alCambiar={(c) => alCambiarPrecio(l.id, c)}
              />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
          <span className="font-semibold">Total</span>
          <span className="text-xl font-bold">{formatoImporte(total, moneda)}</span>
        </div>
      </Tarjeta>
      <AreaTexto etiqueta="Observación (opcional)" value={observacion} onChange={(e) => alCambiarObservacion(e.target.value)} />
    </div>
  )
}
