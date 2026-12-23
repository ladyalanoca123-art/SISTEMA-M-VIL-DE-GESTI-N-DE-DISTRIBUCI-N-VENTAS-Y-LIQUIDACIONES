import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { CirculoTienda } from '../../componentes/CirculoTienda'
import { Encabezado } from '../../componentes/Encabezado'
import { Buscador, EnlaceBoton, EstadoConsulta, Insignia, ListaVacia } from '../../componentes/ui'
import { useDeudas, useMoneda, useTiendas } from '../../datos/consultas'
import { puedeVerPagos } from '../../datos/pagos'
import { coincide, formatoImporte } from '../../lib/formato'
import { colorMonto } from '../../lib/montos'
import { EtiquetaDeuda } from './EtiquetaDeuda'

export function Tiendas() {
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const { data, isLoading, error } = useTiendas()
  const moneda = useMoneda()
  const verDeudas = puedeVerPagos(usuario)
  const deudas = useDeudas(verDeudas)
  const deudaDe = useMemo(() => new Map((deudas.data ?? []).map((d) => [d.tienda_id, d.deuda])), [deudas.data])
  const deudaTotal = (deudas.data ?? []).reduce((s, d) => s + d.deuda, 0)
  const [busqueda, setBusqueda] = useState('')
  const [verInactivas, setVerInactivas] = useState(false)

  const lista = useMemo(
    () =>
      (data ?? []).filter(
        (t) => (verInactivas || t.activo) && coincide(busqueda, [t.nombre, t.responsable, t.direccion, t.telefono, t.notas]),
      ),
    [data, busqueda, verInactivas],
  )

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Encabezado titulo="Tiendas" />
        {admin && <EnlaceBoton to="/tiendas/nueva">+ Nueva</EnlaceBoton>}
      </div>
      <Buscador valor={busqueda} alCambiar={setBusqueda} texto="Buscar por nombre, apodo, responsable o dirección" />
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" className="my-2 size-6 shrink-0" checked={verInactivas} onChange={(e) => setVerInactivas(e.target.checked)} />
        <span className="text-base text-slate-700">Mostrar también las inactivas</span>
      </label>
      {verDeudas && deudas.data && (
        <p className="rounded-xl bg-superficie px-4 py-3 text-sm text-slate-600">
          Deuda total de las tiendas: <strong className={`text-base ${colorMonto('pendiente', deudaTotal) || 'text-slate-900'}`}>{formatoImporte(deudaTotal, moneda)}</strong>
        </p>
      )}
      <EstadoConsulta cargando={isLoading} error={error}>
        {lista.length === 0 ? (
          <ListaVacia>{busqueda ? 'Ninguna tienda coincide con la búsqueda.' : 'Todavía no hay tiendas registradas.'}</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de tiendas">
            {lista.map((t) => (
              <li key={t.id}>
                <Link to={`/tiendas/${t.id}`} className="flex items-center gap-3 px-4 py-4 text-[17px] hover:bg-slate-50">
                  <CirculoTienda id={t.id} nombre={t.nombre} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium wrap-break-word text-slate-900">{t.nombre}</span>
                    <span className="block text-sm text-slate-500">{[t.responsable, t.direccion].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="flex max-w-[45%] shrink-0 flex-col items-end gap-1">
                    {verDeudas && deudas.data && <EtiquetaDeuda deuda={deudaDe.get(t.id) ?? 0} activa={t.activo} moneda={moneda} />}
                    {t.credito_autorizado && <Insignia tono="azul">Crédito</Insignia>}
                    {!t.activo && <Insignia tono="gris">Inactiva</Insignia>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </section>
  )
}
