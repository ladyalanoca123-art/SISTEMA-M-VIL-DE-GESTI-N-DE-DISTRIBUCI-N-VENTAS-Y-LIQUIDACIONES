import type { InputHTMLAttributes, ReactNode } from 'react'

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string
  error?: string
}

export function Campo({ etiqueta, error, id, ...props }: CampoProps) {
  const idCampo = id ?? props.name
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={idCampo} className="text-sm font-medium text-slate-700">
        {etiqueta}
      </label>
      <input
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className="rounded-lg border border-slate-300 px-3 py-3 text-base focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        {...props}
      />
      {error && (
        <p id={`${idCampo}-error`} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

export function BotonPrincipal({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="w-full rounded-lg bg-teal-700 px-4 py-3 text-base font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
      {...props}
    >
      {children}
    </button>
  )
}

export function Mensaje({ tipo, children }: { tipo: 'error' | 'aviso' | 'exito'; children: ReactNode }) {
  const estilos = {
    error: 'bg-red-50 text-red-800 border-red-200',
    aviso: 'bg-amber-50 text-amber-900 border-amber-200',
    exito: 'bg-teal-50 text-teal-900 border-teal-200',
  }[tipo]
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${estilos}`}>
      {children}
    </p>
  )
}

export function PantallaAcceso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <p className="mb-1 text-sm font-medium text-teal-700">Distribución y ventas</p>
        <h1 className="mb-6 text-2xl font-semibold text-slate-900">{titulo}</h1>
        {children}
      </div>
    </main>
  )
}
