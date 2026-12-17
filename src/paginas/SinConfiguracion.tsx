import { PantallaAcceso } from '../componentes/formulario'

export function SinConfiguracion() {
  return (
    <PantallaAcceso titulo="Falta la configuración">
      <p className="text-[15px] leading-relaxed text-slate-600">
        La app no tiene los datos de conexión con Supabase. Revisa las variables VITE_SUPABASE_URL y
        VITE_SUPABASE_PUBLISHABLE_KEY (ver README).
      </p>
    </PantallaAcceso>
  )
}
