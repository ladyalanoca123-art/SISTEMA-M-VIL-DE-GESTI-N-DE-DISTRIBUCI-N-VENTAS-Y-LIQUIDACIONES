import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { Encabezado, Tarjeta } from '../componentes/Encabezado'
import {
  IconoBandeja,
  IconoCaja,
  IconoCalendario,
  IconoCamion,
  IconoCandado,
  IconoConfiguracion,
  IconoFlechaDerecha,
  IconoSalir,
  IconoTiendas,
  IconoUsuario,
} from '../componentes/iconos'
import { cambiarApariencia, useApariencia, type Apariencia } from '../lib/tema'
import { SECCIONES_CONFIGURACION } from '../rutas/secciones'

const ICONOS: Record<string, typeof IconoCaja> = {
  productos: IconoCaja,
  proveedores: IconoCamion,
  usuarios: IconoUsuario,
  negocio: IconoTiendas,
  parametros: IconoConfiguracion,
  historial: IconoCalendario,
  respaldo: IconoBandeja,
}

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
          {secciones.map((s) => {
            const Icono = ICONOS[s.ruta] ?? IconoConfiguracion
            return (
              <li key={s.ruta}>
                <Link
                  to={`/configuracion/${s.ruta}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 text-[17px] font-semibold text-marino-900 transition-colors duration-200 hover:bg-slate-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-marino-100 text-marino-800">
                      <Icono className="size-7" />
                    </span>
                    {s.titulo}
                    {s.soloAdministrador && <IconoCandado className="size-4 shrink-0 text-slate-400" />}
                  </span>
                  <IconoFlechaDerecha className="size-6 shrink-0 text-slate-400" />
                </Link>
              </li>
            )
          })}
        </ul>
      </Tarjeta>

      <PanelApariencia />

      <Tarjeta className="p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-marino-900">Mi cuenta</h2>
        <div className="mb-5 flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-marca text-lg font-semibold text-dorado-300"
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
          className="flex w-full items-center justify-center gap-2 min-h-14 rounded-2xl border-2 border-red-200 bg-superficie px-5 py-3 text-[17px] font-semibold text-red-700 transition-colors duration-200 hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <IconoSalir className="size-6" />
          Cerrar sesión
        </button>
        <p className="mt-3 text-center text-xs text-slate-500">Al cerrar sesión se borran del celular los datos guardados por la app.</p>
      </Tarjeta>
    </section>
  )
}

const APARIENCIAS: { valor: Apariencia; texto: string }[] = [
  { valor: 'claro', texto: 'Claro' },
  { valor: 'oscuro', texto: 'Oscuro' },
  { valor: 'celular', texto: 'Como el celular' },
]

/** Modo claro u oscuro. Se guarda en este celular, para cualquier usuario que lo use. */
function PanelApariencia() {
  const actual = useApariencia()
  return (
    <Tarjeta className="p-5 sm:p-6">
      <h2 id="titulo-apariencia" className="mb-3 text-lg font-semibold text-marino-900">
        Apariencia
      </h2>
      <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="titulo-apariencia">
        {APARIENCIAS.map(({ valor, texto }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={actual === valor}
            onClick={() => cambiarApariencia(valor)}
            className={`min-h-14 rounded-2xl border-2 px-2 py-2 text-base leading-tight font-semibold transition-colors duration-200 ${
              actual === valor ? 'border-marino-900 bg-marino-50 text-marino-900' : 'border-slate-300 bg-superficie text-slate-700'
            }`}
          >
            {texto}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-500">El modo oscuro cansa menos la vista de noche. Se guarda solo en este celular.</p>
    </Tarjeta>
  )
}
