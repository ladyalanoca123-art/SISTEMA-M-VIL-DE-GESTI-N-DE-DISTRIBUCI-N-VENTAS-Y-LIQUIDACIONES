import { useState } from 'react'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { IconoCalendario } from '../componentes/iconos'
import { formatoFechaLarga } from '../lib/formato'
import { PanelInicio } from './inicio/PanelInicio'

export function Inicio() {
  const { usuario } = useAuth()
  const [hoy] = useState(() => new Date())

  return (
    <section className="flex flex-col gap-6">
      <header>
        <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-dorado-600">
          <IconoCalendario className="size-4" />
          {formatoFechaLarga(hoy)}
        </p>
        <h1 className="text-[26px] font-semibold tracking-tight text-marino-900 sm:text-3xl">Hola, {usuario?.nombre ?? ''}</h1>
        <p className="mt-1 text-[15px] text-slate-500">{esAdministrador(usuario) ? 'Administrador' : 'Operador'}</p>
      </header>
      <PanelInicio />
    </section>
  )
}
