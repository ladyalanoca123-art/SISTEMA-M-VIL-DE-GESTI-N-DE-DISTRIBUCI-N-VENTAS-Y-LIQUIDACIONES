import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { Encabezado, Tarjeta } from '../componentes/Encabezado'
import { IconoCandado, IconoFlechaDerecha, IconoSalir } from '../componentes/iconos'
import { SECCIONES_CONFIGURACION } from '../rutas/secciones'

export function Configuracion() {
  const { usuario, cerrarSesion } = useAuth()
  const [cerrando, setCerrando] = useState(false)
  const admin = esAdministrador(usuario)
  const secciones = SECCIONES_CONFIGURACION.filter((s) => admin || !s.soloAdministrador)

  return (
    <section className="flex flex-col gap-6">
      <Encabezado titulo="Configuración" />

      <Tarjeta className="overflow-hidden">
        <ul className="divide-y divide-slate-100" aria-label="Secciones de configuración">
          {secciones.map((s) => (
            <li key={s.ruta}>
              <Link
                to={`/configuracion/${s.ruta}`}
                className="flex items-center justify-between gap-3 px-5 py-4 text-[15px] font-medium text-marino-900 transition-colors duration-200 hover:bg-slate-50"
              >
                <span className="flex items-center gap-2">
                  {s.titulo}
                  {s.soloAdministrador && <IconoCandado className="size-4 text-slate-400" />}
                </span>
                <IconoFlechaDerecha className="size-5 shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta className="p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-marino-900">Mi cuenta</h2>
        <div className="mb-5 flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-marino-900 text-lg font-semibold text-dorado-300"
          >
            {usuario?.nombre?.trim().charAt(0).toUpperCase()}
          </span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
            <dt className="text-slate-500">Nombre</dt>
            <dd className="font-medium text-marino-900">{usuario?.nombre}</dd>
            <dt className="text-slate-500">Rol</dt>
            <dd className="font-medium text-marino-900">{admin ? 'Administrador' : 'Operador'}</dd>
          </dl>
        </div>
        <button
          type="button"
          disabled={cerrando}
          onClick={async () => {
            setCerrando(true)
            await cerrarSesion()
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 font-semibold text-red-700 transition-colors duration-200 hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <IconoSalir className="size-5" />
          Cerrar sesión
        </button>
        <p className="mt-3 text-center text-xs text-slate-500">Al cerrar sesión se borran del celular los datos guardados por la app.</p>
      </Tarjeta>
    </section>
  )
}
