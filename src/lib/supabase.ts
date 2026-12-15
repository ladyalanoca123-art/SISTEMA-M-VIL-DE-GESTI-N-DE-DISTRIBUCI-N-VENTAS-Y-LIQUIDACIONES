import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { configuracion } from './config'

export const supabase: SupabaseClient | null = configuracion
  ? createClient(configuracion.supabaseUrl, configuracion.supabaseClavePublica, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
