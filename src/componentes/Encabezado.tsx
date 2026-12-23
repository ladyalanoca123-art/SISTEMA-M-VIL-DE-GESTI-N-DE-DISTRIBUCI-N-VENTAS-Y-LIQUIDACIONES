import type { ReactNode } from 'react'

export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-marino-900 sm:text-[28px]">{titulo}</h1>
      {children && <p className="mt-1 text-[15px] text-slate-500">{children}</p>}
    </header>
  )
}

/** Tarjeta blanca con borde suave y sombra discreta, usada en todas las secciones. */
export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200/80 bg-superficie shadow-suave ${className}`}>{children}</div>
}

/** Mensaje sencillo para cuando todavía no hay nada que mostrar. */
export function EstadoVacio({ icono, titulo, children }: { icono: ReactNode; titulo: string; children?: ReactNode }) {
  return (
    <Tarjeta className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-marino-50 text-marino-600">{icono}</span>
      <p className="text-base font-semibold text-marino-900">{titulo}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
    </Tarjeta>
  )
}
