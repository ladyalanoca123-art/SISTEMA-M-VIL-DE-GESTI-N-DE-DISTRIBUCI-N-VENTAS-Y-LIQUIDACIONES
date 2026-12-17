import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EnlaceBoton, EstadoConsulta, Insignia, Tarjeta, Volver } from '../../componentes/ui'
import { cambiarCreditoTienda } from '../../datos/catalogos'
import { claves, useDistribuciones, useMercaderiaEnPoder, useMoneda, useTienda } from '../../datos/consultas'
import type { Tienda } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { formatoCantidad, formatoFecha, formatoImporte, numeroDocumento } from '../../lib/formato'
import { InsigniaEstado } from '../ventas/comunes'

export function FichaTienda() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const { data: tienda, isLoading, error } = useTienda(id)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/tiendas" texto="Tiendas" />
      <EstadoConsulta cargando={isLoading} error={error}>
        {tienda && (
          <>
            <div className="flex items-start justify-between gap-2">
              <Encabezado titulo={tienda.nombre}>{[tienda.responsable, tienda.zona].filter(Boolean).join(' · ')}</Encabezado>
              {admin && <EnlaceBoton to={`/tiendas/${id}/editar`}>Editar</EnlaceBoton>}
            </div>
            {!tienda.activo && <Mensaje tipo="aviso">Esta tienda está inactiva.</Mensaje>}

            <Tarjeta titulo="Datos">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <Dato nombre="Responsable" valor={tienda.responsable} />
                <Dato nombre="Teléfono" valor={tienda.telefono} />
                <Dato nombre="Dirección" valor={tienda.direccion} />
                <Dato nombre="Zona" valor={tienda.zona} />
                <Dato nombre="Notas" valor={tienda.notas} />
              </dl>
              {tienda.telefono && (
                <a href={`tel:${tienda.telefono}`} className="mt-3 inline-block text-teal-700 underline">
                  Llamar
                </a>
              )}
            </Tarjeta>

            <PanelCredito tienda={tienda} admin={admin} />

            <MercaderiaEnTienda tiendaId={tienda.id} activa={tienda.activo} />
            <UltimasDistribuciones tiendaId={tienda.id} />
            <p className="text-sm text-slate-500">
              Ventas, devoluciones, pagos y deuda de esta tienda aparecerán aquí desde las Capas 5 y 6.
            </p>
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

/** Autorizar o retirar crédito (RF-46): solo el administrador y siempre con motivo. */
function PanelCredito({ tienda, admin }: { tienda: Tienda; admin: boolean }) {
  const [motivo, setMotivo] = useState('')
  const [abierto, setAbierto] = useState(false)
  const guardar = useGuardar(
    (v: { autorizado: boolean; motivo: string }) => cambiarCreditoTienda(tienda.id, v.autorizado, v.motivo),
    [claves.tiendas],
  )
  const nuevoEstado = !tienda.credito_autorizado

  return (
    <Tarjeta
      titulo="Crédito"
      acciones={tienda.credito_autorizado ? <Insignia tono="verde">Autorizado</Insignia> : <Insignia tono="gris">Sin crédito</Insignia>}
    >
      <p className="text-sm text-slate-600">
        {tienda.credito_autorizado
          ? `Autorizado el ${formatoFecha(tienda.credito_autorizado_en)}.`
          : tienda.credito_autorizado_en
            ? `Crédito retirado el ${formatoFecha(tienda.credito_autorizado_en)}.`
            : 'Esta tienda solo puede comprar al contado.'}
        {tienda.credito_motivo && ` Motivo: ${tienda.credito_motivo}`}
      </p>
      {admin && !abierto && (
        <Boton variante={nuevoEstado ? 'secundario' : 'peligro'} className="mt-3 w-full" onClick={() => setAbierto(true)}>
          {nuevoEstado ? 'Autorizar crédito' : 'Retirar crédito'}
        </Boton>
      )}
      {admin && abierto && (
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
            <Boton type="submit" className="flex-1" disabled={!guardar.puedeGuardar || motivo.trim() === ''}>
              {nuevoEstado ? 'Autorizar' : 'Retirar'}
            </Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  )
}

/** Mercadería en poder de la tienda, por producto, calculada desde el kardex (Capa 1, 3.6). */
function MercaderiaEnTienda({ tiendaId, activa }: { tiendaId: string; activa: boolean }) {
  const { data, isLoading, error } = useMercaderiaEnPoder(tiendaId)
  return (
    <Tarjeta
      titulo="Mercadería en tienda"
      acciones={activa && <EnlaceBoton to={`/ventas/distribuciones/nueva?tienda=${tiendaId}`}>Distribuir</EnlaceBoton>}
    >
      <EstadoConsulta cargando={isLoading} error={error}>
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Esta tienda no tiene mercadería entregada.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" aria-label="Mercadería en tienda">
            {(data ?? []).map((m) => (
              <li key={m.producto_id} className="flex justify-between gap-2 py-2">
                <span>
                  <span className="block font-medium text-slate-900">{m.productos?.nombre}</span>
                  <span className="block text-slate-500">{m.productos?.codigo}</span>
                </span>
                <span className="font-semibold whitespace-nowrap">
                  {formatoCantidad(m.en_poder)} {m.productos?.unidad}
                </span>
              </li>
            ))}
          </ul>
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
