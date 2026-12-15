export interface ConfiguracionApp {
  supabaseUrl: string
  supabaseClavePublica: string
  minutosInactividad: number
}

const MINUTOS_INACTIVIDAD_POR_DEFECTO = 30

export function leerConfiguracion(env: Record<string, string | undefined> = import.meta.env): ConfiguracionApp | null {
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim()
  const supabaseClavePublica = (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_ANON_KEY)?.trim()
  if (!supabaseUrl || !supabaseClavePublica) return null

  const minutos = Number(env.VITE_MINUTOS_INACTIVIDAD)
  return {
    supabaseUrl,
    supabaseClavePublica,
    minutosInactividad: Number.isFinite(minutos) && minutos > 0 ? minutos : MINUTOS_INACTIVIDAD_POR_DEFECTO,
  }
}

export const configuracion = leerConfiguracion()
