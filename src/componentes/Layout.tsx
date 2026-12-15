import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/contexto'
import { AvisoConexion } from './AvisoConexion'
import { PESTANAS } from './pestanas'


const claseEnlace = (activo: boolean, lateral: boolean) =>
  [
    'flex items-center gap-1 rounded-lg text-xs font-medium transition-colors',
    lateral ? 'flex-row gap-3 px-3 py-2 text-sm' : 'flex-1 flex-col justify-center py-2',
    activo ? 'text-teal-700 lg:bg-teal-50' : 'text-slate-500 hover:text-slate-800',
  ].join(' ')

export function Layout() {
  const { usuario } = useAuth()

  return (
    <div className="min-h-dvh bg-slate-50 lg:flex">
      {/* Menú lateral en tablet y computadora (Capa 1, 5.2) */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="px-4 py-5">
          <p className="text-lg font-semibold text-teal-800">Distribución y ventas</p>
          <p className="text-sm text-slate-500">{usuario?.nombre}</p>
        </div>
        <nav aria-label="Menú principal" className="flex flex-col gap-1 px-2">
          {PESTANAS.map(({ ruta, texto, Icono }) => (
            <NavLink key={ruta} to={ruta} end={ruta === '/'} className={({ isActive }) => claseEnlace(isActive, true)}>
              <Icono />
              {texto}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-dvh flex-1 flex-col">
        <AvisoConexion />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-24 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Barra inferior fija en el celular */}
      <nav
        aria-label="Barra inferior"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {PESTANAS.map(({ ruta, texto, Icono }) => (
          <NavLink key={ruta} to={ruta} end={ruta === '/'} className={({ isActive }) => claseEnlace(isActive, false)}>
            <Icono />
            <span>{texto}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
