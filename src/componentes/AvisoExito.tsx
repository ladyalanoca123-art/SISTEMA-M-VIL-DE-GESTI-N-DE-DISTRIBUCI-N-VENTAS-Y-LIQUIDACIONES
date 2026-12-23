import { useEffect, useState } from 'react'
import { escucharExitos, MS_AVISO } from './avisoExito'
import { IconoVisto } from './iconos'

/** Aviso verde con ✓ arriba de la pantalla. Se va solo o al tocarlo. */
export function AvisoExito() {
  const [aviso, setAviso] = useState<{ texto: string; n: number } | null>(null)

  useEffect(() => escucharExitos((texto) => setAviso((a) => ({ texto, n: (a?.n ?? 0) + 1 }))), [])
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), MS_AVISO)
    return () => clearTimeout(t)
  }, [aviso])

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-30 flex justify-center px-4 lg:top-6 lg:left-64"
    >
      {aviso && (
        <button
          key={aviso.n}
          type="button"
          title="Cerrar aviso"
          onClick={() => setAviso(null)}
          className="aviso-exito pointer-events-auto flex min-h-16 w-full max-w-md items-center gap-3 rounded-2xl bg-emerald-700 px-4 py-3 text-left text-[17px] leading-tight font-semibold text-white shadow-lg"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700">
            <IconoVisto className="size-7" strokeWidth={3} />
          </span>
          {aviso.texto}
        </button>
      )}
    </div>
  )
}
