import { onlineManager, QueryClient, useQueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { useEffect } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/contexto'
import { crearPersistidor, debeGuardarse, duenoDeLasCopias, MAX_EDAD } from './lib/cacheConsultas'
import { configuracion } from './lib/config'
import { supabase } from './lib/supabase'
import { SinConfiguracion } from './paginas/SinConfiguracion'
import { rutas } from './rutas/rutas'

const queryClient = new QueryClient({
  // gcTime igual a la caducidad: así las copias guardadas siguen disponibles sin conexión.
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, gcTime: MAX_EDAD } },
})
const router = createBrowserRouter(rutas)
// Al abrir la app sin conexión, las consultas esperan y se muestran las copias guardadas.
if (typeof navigator !== 'undefined') onlineManager.setOnline(navigator.onLine)
const persistidor = crearPersistidor()

/** Al salir (cierre de sesión, inactividad, usuario desactivado) se vacía también la memoria (7.5). */
function VaciarAlSalir() {
  const { estado } = useAuth()
  const qc = useQueryClient()
  useEffect(() => {
    if (estado === 'sin_sesion') qc.clear()
  }, [estado, qc])
  return null
}

export default function App() {
  if (!supabase || !configuracion) return <SinConfiguracion />
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: persistidor,
        maxAge: MAX_EDAD,
        buster: duenoDeLasCopias(),
        dehydrateOptions: { shouldDehydrateQuery: (q) => debeGuardarse(q) },
      }}
    >
      <AuthProvider cliente={supabase} minutosInactividad={configuracion.minutosInactividad}>
        <VaciarAlSalir />
        <RouterProvider router={router} />
      </AuthProvider>
    </PersistQueryClientProvider>
  )
}
