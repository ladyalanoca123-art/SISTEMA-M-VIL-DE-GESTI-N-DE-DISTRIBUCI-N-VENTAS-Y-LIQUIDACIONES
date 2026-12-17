import { useState } from 'react'
import { useParams } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, EnlaceBoton, EstadoConsulta, Insignia, Tarjeta, Volver } from '../../componentes/ui'
import { cambiarCreditoTienda } from '../../datos/catalogos'
import { claves, useTienda } from '../../datos/consultas'
import type { Tienda } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { formatoFecha } from '../../lib/formato'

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

            <Tarjeta titulo="Mercadería, ventas y pagos">
              <p className="text-sm text-slate-500">
                Lo entregado, vendido, cobrado y la deuda de esta tienda aparecerán aquí desde las Capas 4 a 6.
              </p>
            </Tarjeta>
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
