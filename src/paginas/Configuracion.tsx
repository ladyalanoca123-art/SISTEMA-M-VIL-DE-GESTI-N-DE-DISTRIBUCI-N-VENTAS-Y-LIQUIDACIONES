import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { Encabezado } from '../componentes/Encabezado'
import { SECCIONES_CONFIGURACION } from '../rutas/secciones'

export function Configuracion() {
  const { usuario, cerrarSesion } = useAuth()
  const [cerrando, setCerrando] = useState(false)
  const admin = esAdministrador(usuario)
  const secciones = SECCIONES_CONFIGURACION.filter((s) => admin || !s.soloAdministrador)

  return (
    <section className="flex flex-col gap-6">
      <Encabezado titulo="Configuración" />

      <ul className="divide-y divide-slate-200 rounded-xl bg-white" aria-label="Secciones de configuración">
        {secciones.map((s) => (
          <li key={s.ruta}>
            <Link to={`/configuracion/${s.ruta}`} className="block px-4 py-3 text-slate-800 hover:bg-slate-50">
              {s.titulo}
            </Link>
          </li>
        ))}
      </ul>

      <div className="rounded-xl bg-white p-4">
        <h2 className="mb-2 text-lg font-semibold text-slate-900">Mi cuenta</h2>
        <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-500">Nombre</dt>
          <dd>{usuario?.nombre}</dd>
          <dt className="text-slate-500">Rol</dt>
          <dd>{admin ? 'Administrador' : 'Operador'}</dd>
        </dl>
        <button
          type="button"
          disabled={cerrando}
          onClick={async () => {
            setCerrando(true)
            await cerrarSesion()
          }}
          className="w-full rounded-lg border border-red-300 px-4 py-3 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          Cerrar sesión
        </button>
        <p className="mt-2 text-xs text-slate-500">Al cerrar sesión se borran del celular los datos guardados por la app.</p>
      </div>
    </section>
  )
}
