import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { AvisoConexion } from './AvisoConexion'
import { AvisoExito } from './AvisoExito'
import { IconoContraer, IconoExpandir } from './iconos'
import { Logotipo } from './Logotipo'
import { PESTANAS } from './pestanas'

const claseLateral = (activo: boolean, contraido: boolean) =>
  [
    'group relative flex items-center gap-3 rounded-xl py-3.5 text-[17px] font-medium transition-colors duration-200',
    contraido ? 'justify-center px-0' : 'px-3',
    activo ? 'bg-white/10 text-white' : 'text-marino-200 hover:bg-white/5 hover:text-white',
  ].join(' ')

const claseInferior = (activo: boolean) =>
  [
    'relative flex flex-auto flex-col items-center justify-center gap-0.5 px-0.5 pt-2 pb-2.5 text-xs font-semibold tracking-tight min-[360px]:text-[13px] transition-colors duration-200',
    activo ? 'text-marino-900' : 'text-slate-600 hover:text-marino-800',
  ].join(' ')

export function Layout() {
  const { usuario } = useAuth()
  const [contraido, setContraido] = useState(false)
  const rol = esAdministrador(usuario) ? 'Administrador' : 'Operador'
  const inicial = usuario?.nombre?.trim().charAt(0).toUpperCase() ?? ''

  return (
    <div className="min-h-dvh bg-slate-100 lg:flex">
      {/* Menú lateral en tablet y computadora (Capa 1, 5.2) */}
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-marino-900 transition-[width] duration-300 lg:flex ${contraido ? 'w-20' : 'w-64'}`}
      >
        <div className={`flex h-20 items-center ${contraido ? 'justify-center' : 'px-5'}`}>
          <Logotipo sobreOscuro soloSimbolo={contraido} />
        </div>

        <nav aria-label="Menú principal" className="flex flex-1 flex-col gap-1 px-3 pt-2">
          {PESTANAS.map(({ ruta, texto, Icono }) => (
            <NavLink
              key={ruta}
              to={ruta}
              end={ruta === '/'}
              title={contraido ? texto : undefined}
              className={({ isActive }) => claseLateral(isActive, contraido)}
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={`absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-dorado-400 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <Icono className={`size-7 shrink-0 ${isActive ? 'text-dorado-300' : ''}`} />
                  <span className={contraido ? 'sr-only' : ''}>{texto}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className={`flex items-center gap-3 rounded-xl py-2 ${contraido ? 'justify-center' : 'px-2'}`}>
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-dorado-400 text-sm font-semibold text-marino-900"
            >
              {inicial}
            </span>
            {!contraido && (
              <p className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-medium text-white">{usuario?.nombre}</span>
                <span className="block text-xs text-marino-300">{rol}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setContraido((c) => !c)}
            aria-expanded={!contraido}
            aria-label={contraido ? 'Expandir menú' : 'Contraer menú'}
            title={contraido ? 'Expandir menú' : 'Contraer menú'}
            className={`mt-1 flex w-full items-center gap-3 rounded-xl py-3 text-[15px] text-marino-300 transition-colors hover:bg-white/5 hover:text-white ${contraido ? 'justify-center' : 'px-3'}`}
          >
            {contraido ? <IconoExpandir className="size-5" /> : <IconoContraer className="size-5" />}
            {!contraido && <span>Contraer menú</span>}
          </button>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {/* Encabezado con el logotipo en el celular */}
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <Logotipo />
          <span
            aria-hidden="true"
            title={usuario?.nombre}
            className="flex size-8 items-center justify-center rounded-full bg-marino-900 text-sm font-semibold text-dorado-300"
          >
            {inicial}
          </span>
        </header>
        <AvisoConexion />
        <AvisoExito />
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
          <Outlet />
        </main>
      </div>

      {/* Barra inferior fija en el celular */}
      <nav
        aria-label="Barra inferior"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgb(16_28_51/0.06)] backdrop-blur lg:hidden"
      >
        {PESTANAS.map(({ ruta, texto, Icono }) => (
          <NavLink key={ruta} to={ruta} end={ruta === '/'} className={({ isActive }) => claseInferior(isActive)}>
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-[3px] w-10 rounded-b-full bg-dorado-400 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`}
                />
                <span
                  className={`flex h-10 w-12 items-center min-[360px]:w-14 justify-center rounded-full transition-colors duration-200 ${isActive ? 'bg-marino-50' : ''}`}
                >
                  <Icono className="size-7" />
                </span>
                <span>{texto}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
