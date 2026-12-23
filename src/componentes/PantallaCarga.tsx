import { Simbolo } from './Logotipo'

export function PantallaCarga() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-slate-100" role="status" aria-live="polite">
      <Simbolo className="size-14 animate-pulse" />
      <p className="text-sm text-slate-500">Cargando…</p>
    </div>
  )
}
