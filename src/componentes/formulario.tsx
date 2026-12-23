import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Logotipo } from './Logotipo'

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string
  error?: string
}

export function Campo({ etiqueta, error, id, ...props }: CampoProps) {
  const idCampo = id ?? props.name
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-sm font-medium text-slate-700">
        {etiqueta}
      </label>
      <input
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
        className={`min-h-13 rounded-xl border bg-white px-3.5 py-3 text-base text-slate-900 shadow-sm transition-colors duration-200 placeholder:text-slate-400 focus:outline-none focus:ring-4 ${
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15'
            : 'border-slate-300 hover:border-slate-400 focus:border-marino-600 focus:ring-marino-600/15'
        }`}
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

export function BotonPrincipal({ children, verde = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { verde?: boolean }) {
  return (
    <button
      className={`min-h-14 w-full rounded-2xl px-5 py-3 text-[17px] font-semibold text-white shadow-sm transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
        verde ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-marino-900 hover:bg-marino-800 active:bg-marino-950'
      }`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Mensaje({ tipo, children }: { tipo: 'error' | 'aviso' | 'exito'; children: ReactNode }) {
  const estilos = {
    error: 'bg-red-50 text-red-800 border-red-200',
    aviso: 'bg-dorado-50 text-dorado-700 border-dorado-200',
    exito: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  }[tipo]
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-3.5 py-2.5 text-sm ${estilos}`}>
      {children}
    </p>
  )
}

/** Enlace de texto secundario (por ejemplo, "¿Olvidaste tu contraseña?"). */
export const claseEnlace =
  'flex min-h-11 items-center justify-center text-center text-base font-medium text-marino-700 underline-offset-4 hover:text-marino-900 hover:underline'

export function PantallaAcceso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logotipo />
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-suave sm:p-8">
          <h1 className="mb-6 text-2xl font-semibold tracking-tight text-marino-900">{titulo}</h1>
          {children}
        </div>
      </div>
    </main>
  )
}
