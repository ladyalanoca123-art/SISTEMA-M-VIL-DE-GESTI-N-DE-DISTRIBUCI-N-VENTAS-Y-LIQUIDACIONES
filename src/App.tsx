import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { configuracion } from './lib/config'
import { supabase } from './lib/supabase'
import { SinConfiguracion } from './paginas/SinConfiguracion'
import { rutas } from './rutas/rutas'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
})
const router = createBrowserRouter(rutas)

export default function App() {
  if (!supabase || !configuracion) return <SinConfiguracion />
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider cliente={supabase} minutosInactividad={configuracion.minutosInactividad}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}
