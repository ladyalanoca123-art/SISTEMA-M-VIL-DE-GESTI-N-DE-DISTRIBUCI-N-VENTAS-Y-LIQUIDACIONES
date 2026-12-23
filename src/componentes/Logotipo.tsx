/**
 * Logotipo de "Distribución y Ventas": una caja (mercancía) vista en
 * perspectiva, con una flecha en su cara dorada (movimiento y distribución).
 * El mismo dibujo se usa en el menú y en el ícono de la app (public/).
 */
export const NOMBRE_APP = 'Distribución y Ventas'

export function Simbolo({ className = 'size-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="11" fill="#101c33" />
      <g stroke="#101c33" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M24 7.5 38.5 15.8 24 24.1 9.5 15.8Z" fill="#ffffff" />
        <path d="M9.5 15.8 24 24.1V40.5L9.5 32.2Z" fill="#b6c5dd" />
        <path d="M24 24.1 38.5 15.8V32.2L24 40.5Z" fill="#e2ac35" />
      </g>
      <path
        d="M27.5 31.7 34.7 27.6M31.6 26 34.7 27.6 31.6 32.4"
        fill="none"
        stroke="#101c33"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Símbolo con el nombre. `sobreOscuro` para usarlo sobre el menú azul marino. */
export function Logotipo({ sobreOscuro = false, soloSimbolo = false }: { sobreOscuro?: boolean; soloSimbolo?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Simbolo className={`size-10 shrink-0 rounded-[11px] ${sobreOscuro ? 'ring-1 ring-white/15' : ''}`} />
      {soloSimbolo ? (
        <span className="sr-only">{NOMBRE_APP}</span>
      ) : (
        <p className="leading-tight">
          <span className={`block text-[15px] font-semibold tracking-tight ${sobreOscuro ? 'text-white' : 'text-marino-900'}`}>
            Distribución
          </span>
          <span className={`block text-[13px] font-medium ${sobreOscuro ? 'text-dorado-300' : 'text-dorado-600'}`}>y Ventas</span>
        </p>
      )}
    </div>
  )
}
