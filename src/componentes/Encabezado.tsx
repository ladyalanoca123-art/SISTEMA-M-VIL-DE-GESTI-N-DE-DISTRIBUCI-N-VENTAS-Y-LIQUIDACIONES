import type { ReactNode } from 'react'

export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-semibold text-slate-900">{titulo}</h1>
      {children && <p className="mt-1 text-sm text-slate-500">{children}</p>}
    </header>
  )
}
