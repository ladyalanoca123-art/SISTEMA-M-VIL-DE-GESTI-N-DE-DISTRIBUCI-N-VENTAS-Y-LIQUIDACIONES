import { useSyncExternalStore } from 'react'

/** Modo claro u oscuro, elegido en Configuración. Sin elegir nada, la app empieza en claro. */
export type Apariencia = 'claro' | 'oscuro' | 'celular'

/**
 * Sin el prefijo "sdv.": es una preferencia de este celular, no un dato del negocio,
 * así que se conserva al cerrar sesión.
 */
export const CLAVE_APARIENCIA = 'apariencia'

const oyentes = new Set<() => void>()
const consultaOscuro = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null)

export function leerApariencia(): Apariencia {
  try {
    const v = localStorage.getItem(CLAVE_APARIENCIA)
    return v === 'oscuro' || v === 'celular' ? v : 'claro'
  } catch {
    return 'claro'
  }
}

/** La misma regla está en public/tema.js, que se ejecuta antes de dibujar. */
export function aplicarTema(): void {
  const a = leerApariencia()
  const oscuro = a === 'oscuro' || (a === 'celular' && consultaOscuro()?.matches === true)
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
}

export function cambiarApariencia(a: Apariencia): void {
  localStorage.setItem(CLAVE_APARIENCIA, a)
  aplicarTema()
  oyentes.forEach((f) => f())
}

/** Si se eligió "Como el celular", la app cambia junto con él. */
export function seguirAlCelular(): void {
  aplicarTema()
  consultaOscuro()?.addEventListener('change', aplicarTema)
}

export function useApariencia(): Apariencia {
  return useSyncExternalStore((f) => {
    oyentes.add(f)
    return () => oyentes.delete(f)
  }, leerApariencia)
}
