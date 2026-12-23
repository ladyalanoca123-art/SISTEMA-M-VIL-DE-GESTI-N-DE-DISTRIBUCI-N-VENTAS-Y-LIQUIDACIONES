import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { CirculoTienda } from '../../componentes/CirculoTienda'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EnlaceBoton, EstadoConsulta, Insignia, Tarjeta, Volver, claseAccionNormal } from '../../componentes/ui'
import { cambiarCreditoTienda } from '../../datos/catalogos'
import { claves, useConsignacionActiva, useDevolucionesActivas, useDistribuciones, useMercaderiaEnPoder, useMoneda, useTienda } from '../../datos/consultas'
import type { Tienda } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado } from '../ventas/comunes'
import { usePuedeVenderCredito } from '../ventas/logica'
import { DeudaDeTienda } from '../ventas/Pagos'
import { PreciosEspeciales } from './PreciosEspeciales'

const TEXTO_MODALIDAD = {
  consignacion: 'Paga solo lo que vende',
  firme: 'Contado o crédito, se elige en cada entrega',
  sin: 'Sin definir',
} as const

export function FichaTienda() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const puedeCredito = usePuedeVenderCredito()
  const consignacionActiva = useConsignacionActiva()
  const { data: tienda, isLoading, error } = useTienda(id)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/tiendas" texto="Tiendas" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {tienda && (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-3">
                <CirculoTienda id={tienda.id} nombre={tienda.nombre} grande />
                <Encabezado titulo={tienda.nombre}>{tienda.responsable}</Encabezado>
              </div>
              {admin && <EnlaceBoton to={`/tiendas/${id}/editar`}>Editar</EnlaceBoton>}
            </div>
            {!tienda.activo && <Mensaje tipo="aviso">Esta tienda está inactiva.</Mensaje>}
            {tienda.modalidad === null && (
              <Mensaje tipo="aviso">
                Falta la forma de pago de esta tienda.{' '}
                {admin ? 'Antes de distribuir, toca Editar y luego Guardar.' : 'El administrador debe completarla antes de distribuir.'}
              </Mensaje>
            )}
            {admin && tienda.activo && tienda.modalidad === 'consignacion' && !consignacionActiva && (
              <Mensaje tipo="aviso">
                Esta tienda paga solo lo que vende. Para que pague cada entrega, al contado o al crédito, toca Editar y cambia cómo paga.
              </Mensaje>
            )}

            <Tarjeta titulo="Datos">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <Dato nombre="Forma de pago" valor={TEXTO_MODALIDAD[tienda.modalidad ?? 'sin']} />
                <Dato nombre="Responsable" valor={tienda.responsable} />
                <Dato nombre="Celular" valor={tienda.telefono} />
                <Dato nombre="Dirección" valor={tienda.direccion} />
                <Dato nombre="Notas" valor={tienda.notas} />
              </dl>
              {tienda.telefono && (
                <a href={`tel:${tienda.telefono}`} className={`${claseAccionNormal} mt-3`}>
                  Llamar
                </a>
              )}
            </Tarjeta>

            <PanelCredito tienda={tienda} puedeCambiar={puedeCredito} />
            <DeudaDeTienda tiendaId={tienda.id} />
            <PreciosEspeciales tiendaId={tienda.id} />

            <MercaderiaEnTienda tienda={tienda} />
            <UltimasDistribuciones tiendaId={tienda.id} />
          </>
        )}
      </EstadoConsulta>
    </section>
  )
}

function Dato({ nombre, valor }: { nombre: string; valor: string | null }) {
  return (
    <>
      <dt className="text-slate-500">{nombre}</dt>
      <dd className="text-slate-900">{valor || '—'}</dd>
    </>
  )
}

/** Autorizar o retirar crédito (RF-46): el administrador o quien puede vender al crédito, siempre con motivo. */
function PanelCredito({ tienda, puedeCambiar }: { tienda: Tienda; puedeCambiar: boolean }) {
  const [motivo, setMotivo] = useState('')
  const [abierto, setAbierto] = useState(false)
  const guardar = useGuardar(
    (v: { autorizado: boolean; motivo: string }) => cambiarCreditoTienda(tienda.id, v.autorizado, v.motivo),
    [claves.tiendas],
    (v) => (v.autorizado ? 'Crédito autorizado exitosamente' : 'Crédito retirado'),
  )
  const nuevoEstado = !tienda.credito_autorizado

  return (
    <Tarjeta
      titulo="Crédito"
      acciones={tienda.credito_autorizado ? <Insignia tono="azul">Autorizado</Insignia> : <Insignia tono="gris">Sin crédito</Insignia>}
    >
      <p className="text-sm text-slate-600">
        {tienda.credito_autorizado
          ? `Autorizado el ${formatoFecha(tienda.credito_autorizado_en)}.`
          : tienda.credito_autorizado_en
            ? `Crédito retirado el ${formatoFecha(tienda.credito_autorizado_en)}.`
            : 'Esta tienda solo puede comprar al contado.'}
        {tienda.credito_motivo && ` Motivo: ${tienda.credito_motivo}`}
      </p>
      {puedeCambiar && !abierto && (
        <Boton variante={nuevoEstado ? 'secundario' : 'peligro'} className="mt-3 w-full" onClick={() => setAbierto(true)}>
          {nuevoEstado ? 'Autorizar crédito' : 'Retirar crédito'}
        </Boton>
      )}
      {puedeCambiar && abierto && (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            await guardar.mutateAsync({ autorizado: nuevoEstado, motivo: motivo.trim() }).then(
              () => {
                setAbierto(false)
                setMotivo('')
              },
              () => {},
            )
          }}
        >
          {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
          <AreaTexto etiqueta="Motivo (obligatorio)" value={motivo} onChange={(e) => setMotivo(e.target.value)} name="motivo-credito" />
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante={nuevoEstado ? 'guardar' : 'peligro'}
              className="flex-1"
              disabled={!guardar.puedeGuardar || motivo.trim() === ''}
            >
              {nuevoEstado ? 'Autorizar' : 'Retirar'}
            </Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  )
}

/** Entregado, vendido, devuelto y en poder de la tienda, por producto, desde el kardex (Capa 1, 3.6). */
function MercaderiaEnTienda({ tienda }: { tienda: Tienda }) {
  const conDevoluciones = useDevolucionesActivas()
  const { data, isLoading, error } = useMercaderiaEnPoder(tienda.id)
  const puedeOperar = tienda.activo && tienda.modalidad !== null
  const consignacion = tienda.modalidad === 'consignacion'
  const conPoder = (data ?? []).some((m) => m.en_poder > 0)
  return (
    <Tarjeta titulo="Mercadería">
      {puedeOperar && (
        <div className="mb-3 flex flex-wrap gap-2 *:flex-1">
          <EnlaceBoton to={`/ventas/distribuciones/nueva?tienda=${tienda.id}`}>Distribuir</EnlaceBoton>
          {consignacion && conPoder && <EnlaceBoton to={`/ventas/ventas/nueva?tienda=${tienda.id}`}>Vender</EnlaceBoton>}
          {consignacion && conPoder && conDevoluciones && (
            <EnlaceBoton to={`/ventas/devoluciones/nueva?tienda=${tienda.id}`}>Devolver</EnlaceBoton>
          )}
        </div>
      )}
      <EstadoConsulta cargando={isLoading} error={error}>
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Esta tienda no tiene mercadería entregada.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full text-sm" aria-label="Mercadería en tienda">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 font-medium">Producto</th>
                  <th className="py-1 text-right font-medium">Entregado</th>
                  <th className="py-1 text-right font-medium">Vendido</th>
                  <th className="py-1 text-right font-medium">Devuelto</th>
                  <th className="py-1 text-right font-medium">En poder</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data ?? []).map((m) => (
                  <tr key={m.producto_id}>
                    <td className="py-2 pr-2">
                      <span className="block font-medium text-slate-900">{m.productos?.nombre}</span>
                      <span className="block text-xs text-slate-500">
                        {m.productos?.codigo} · {m.productos?.unidad}
                      </span>
                    </td>
                    <td className="py-2 text-right">{formatoCantidad(m.entregado)}</td>
                    <td className="py-2 text-right">{formatoCantidad(m.vendido)}</td>
                    <td className="py-2 text-right">{formatoCantidad(m.devuelto)}</td>
                    <td className="py-2 text-right font-semibold">{formatoCantidad(m.en_poder)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EstadoConsulta>
    </Tarjeta>
  )
}

function UltimasDistribuciones({ tiendaId }: { tiendaId: string }) {
  const moneda = useMoneda()
  const { data, isLoading, error } = useDistribuciones(tiendaId)
  return (
    <Tarjeta titulo="Distribuciones">
      <EstadoConsulta cargando={isLoading} error={error}>
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay distribuciones a esta tienda.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" aria-label="Distribuciones de la tienda">
            {(data ?? []).slice(0, 10).map((d) => (
              <li key={d.id}>
                <Link to={`/ventas/distribuciones/${d.id}`} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    <span className="block font-medium text-slate-900">{numeroDocumento('DIS', d.numero)}</span>
                    <span className="block text-slate-500">{formatoFecha(d.confirmado_en ?? d.creado_en)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold">{formatoImporte(d.total, moneda)}</span>
                    <InsigniaEstado estado={d.estado} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </Tarjeta>
  )
}
