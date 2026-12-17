import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { useAuth } from '../auth/contexto'
import { BotonPrincipal, Campo, Mensaje, PantallaAcceso } from '../componentes/formulario'
import { PantallaCarga } from '../componentes/PantallaCarga'
import { supabase } from '../lib/supabase'

const esquema = z
  .object({
    contrasena: z.string().min(8, { error: 'Usa al menos 8 caracteres.' }),
    confirmacion: z.string(),
  })
  .refine((d) => d.contrasena === d.confirmacion, { error: 'Las contraseñas no coinciden.', path: ['confirmacion'] })
type Datos = z.infer<typeof esquema>

export function NuevaContrasena() {
  const { estado, terminarRecuperacion } = useAuth()
  const navegar = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({ resolver: zodResolver(esquema) })

  if (estado === 'cargando') return <PantallaCarga />
  if (estado === 'sin_sesion') {
    return (
      <PantallaAcceso titulo="Enlace no válido">
        <div className="flex flex-col gap-4">
          <Mensaje tipo="aviso">El enlace venció o ya se usó. Pide uno nuevo.</Mensaje>
          <Link to="/recuperar" className="text-center text-sm text-teal-700 underline">
            Pedir otro enlace
          </Link>
        </div>
      </PantallaAcceso>
    )
  }

  const enviar = handleSubmit(async ({ contrasena }) => {
    setError(null)
    if (!supabase) return
    const { error: fallo } = await supabase.auth.updateUser({ password: contrasena })
    if (fallo) {
      setError('No se pudo guardar la contraseña. Inténtalo de nuevo.')
      return
    }
    terminarRecuperacion()
    navegar('/', { replace: true })
  })

  return (
    <PantallaAcceso titulo="Nueva contraseña">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
        {error && <Mensaje tipo="error">{error}</Mensaje>}
        <Campo
          etiqueta="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          error={errors.contrasena?.message}
          {...register('contrasena')}
        />
        <Campo
          etiqueta="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          error={errors.confirmacion?.message}
          {...register('confirmacion')}
        />
        <BotonPrincipal type="submit" disabled={isSubmitting}>
          Guardar contraseña
        </BotonPrincipal>
      </form>
    </PantallaAcceso>
  )
}
