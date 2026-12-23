import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { forwardRef } from 'react'
import { Link } from 'react-router'
import { Mensaje } from './formulario'
import { IconoFlechaIzquierda } from './iconos'

export function Tarjeta({ titulo, children, acciones }: { titulo?: string; children: ReactNode; acciones?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-4 shadow-suave sm:p-5">
      {(titulo || acciones) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h2 className="text-lg font-semibold text-marino-900">{titulo}</h2>}
          {acciones}
        </div>
      )}
      {children}
    </section>
  )
}

type Variante = 'principal' | 'guardar' | 'secundario' | 'peligro'
const estilosBoton: Record<Variante, string> = {
  principal: 'bg-marca text-white hover:bg-marca-viva',
  /** Verde: guarda, registra o confirma algo. */
  guardar: 'bg-exito text-white hover:bg-exito-viva',
  secundario: 'border-2 border-slate-300 bg-superficie text-slate-800 hover:bg-slate-50',
  peligro: 'border-2 border-red-300 bg-superficie text-red-700 hover:bg-red-50',
}

export function Boton({
  variante = 'principal',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      type="button"
      className={`min-h-14 rounded-2xl px-5 py-3 text-[17px] leading-tight font-semibold shadow-sm transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${estilosBoton[variante]} ${className}`}
      {...props}
    />
  )
}

export function EnlaceBoton({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-13 shrink-0 items-center justify-center rounded-2xl bg-marca px-5 py-2.5 text-[17px] leading-tight font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-marca-viva"
    >
      {children}
    </Link>
  )
}

/** Acciones pequeñas dentro de una tarjeta ("Quitar", "Cambiar"): con borde, para que se note que se tocan. */
const claseAccion =
  'inline-flex min-h-11 items-center justify-center rounded-xl border bg-superficie px-4 py-2 text-[15px] leading-tight font-semibold transition-colors duration-200 disabled:opacity-50'
export const claseAccionNormal = `${claseAccion} border-marino-200 text-marino-800 hover:bg-marino-50`
export const claseAccionPeligro = `${claseAccion} border-red-200 text-red-700 hover:bg-red-50`

export function Volver({ to, texto }: { to: string; texto: string }) {
  return (
    <Link to={to} className={`${claseAccionNormal} gap-1.5 self-start pl-3`}>
      <IconoFlechaIzquierda className="size-5" />
      {texto}
    </Link>
  )
}

interface CampoBase {
  etiqueta: string
  error?: string
  ayuda?: string
}

function Envoltura({ id, etiqueta, error, ayuda, children }: CampoBase & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="text-xs text-slate-500">{ayuda}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

const claseEntrada =
  'min-h-13 rounded-xl border border-slate-300 bg-superficie px-3.5 py-3 text-base shadow-sm transition-colors duration-200 hover:border-slate-400 focus:border-marino-600 focus:outline-none focus:ring-4 focus:ring-marino-600/15'

export const Entrada = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & CampoBase>(function Entrada(
  { etiqueta, error, ayuda, id, ...props },
  ref,
) {
  const idCampo = id ?? props.name ?? etiqueta
  return (
    <Envoltura id={idCampo} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <input ref={ref} id={idCampo} aria-invalid={error ? true : undefined} className={claseEntrada} {...props} />
    </Envoltura>
  )
})

export const AreaTexto = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & CampoBase>(function AreaTexto(
  { etiqueta, error, ayuda, id, ...props },
  ref,
) {
  const idCampo = id ?? props.name ?? etiqueta
  return (
    <Envoltura id={idCampo} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <textarea ref={ref} id={idCampo} rows={3} aria-invalid={error ? true : undefined} className={claseEntrada} {...props} />
    </Envoltura>
  )
})

export const Selector = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & CampoBase>(function Selector(
  { etiqueta, error, ayuda, id, children, ...props },
  ref,
) {
  const idCampo = id ?? props.name ?? etiqueta
  return (
    <Envoltura id={idCampo} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <select ref={ref} id={idCampo} className={claseEntrada} {...props}>
        {children}
      </select>
    </Envoltura>
  )
})

export const Casilla = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string }>(
  function Casilla({ etiqueta, ayuda, id, ...props }, ref) {
    const idCampo = id ?? props.name ?? etiqueta
    return (
      <div className="flex items-start gap-3 py-1">
        <input ref={ref} id={idCampo} type="checkbox" className="mt-0.5 size-6 shrink-0 accent-marino-900" {...props} />
        <label htmlFor={idCampo} className="text-base text-slate-800">
          {etiqueta}
          {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
        </label>
      </div>
    )
  },
)

export function Buscador({ valor, alCambiar, texto }: { valor: string; alCambiar: (v: string) => void; texto: string }) {
  return (
    <input
      type="search"
      value={valor}
      onChange={(e) => alCambiar(e.target.value)}
      placeholder={texto}
      aria-label={texto}
      className={`${claseEntrada} w-full`}
    />
  )
}

export function Insignia({ tono, children }: { tono: 'verde' | 'gris' | 'ambar' | 'dorado' | 'azul'; children: ReactNode }) {
  const estilos = {
    verde: 'bg-emerald-100 text-emerald-800',
    gris: 'bg-slate-200 text-slate-700',
    ambar: 'bg-amber-100 text-amber-900',
    dorado: 'bg-dorado-100 text-dorado-700',
    azul: 'bg-marino-100 text-marino-800',
  }[tono]
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${estilos}`}>{children}</span>
}

/** Muestra carga o error de una consulta; si hay datos, muestra el contenido. */
export function EstadoConsulta({ cargando, error, children }: { cargando: boolean; error: unknown; children: ReactNode }) {
  if (cargando)
    return (
      <p className="py-6 text-center text-slate-500" role="status">
        Cargando…
      </p>
    )
  if (error) return <Mensaje tipo="error">{error instanceof Error ? error.message : 'No se pudieron cargar los datos.'}</Mensaje>
  return <>{children}</>
}

export function ListaVacia({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 bg-superficie p-6 text-center text-slate-500">{children}</p>
}
