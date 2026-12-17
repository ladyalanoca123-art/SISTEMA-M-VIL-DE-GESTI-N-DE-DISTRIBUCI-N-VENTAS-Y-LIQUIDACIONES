import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { BotonPrincipal, Campo, Mensaje, PantallaAcceso } from '../componentes/formulario'
import { supabase } from '../lib/supabase'

const esquema = z.object({ correo: z.email({ error: 'Escribe un correo válido.' }) })
type Datos = z.infer<typeof esquema>

export function RecuperarContrasena() {
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({ resolver: zodResolver(esquema) })

  const enviar = handleSubmit(async ({ correo }) => {
    setError(null)
    if (!supabase) return
    const { error: fallo } = await supabase.auth.resetPasswordForEmail(correo.trim(), {
      redirectTo: `${window.location.origin}/nueva-contrasena`,
    })
    // El mensaje es el mismo exista o no el correo, para no revelar qué cuentas existen.
    if (fallo && !navigator.onLine) setError('Sin conexión. Inténtalo cuando tengas internet.')
    else setEnviado(true)
  })

  return (
    <PantallaAcceso titulo="Recuperar contraseña">
      {enviado ? (
        <div className="flex flex-col gap-4">
          <Mensaje tipo="exito">Si el correo está registrado, te llegará un enlace para crear una contraseña nueva.</Mensaje>
          <Link to="/ingresar" className="text-center text-sm text-teal-700 underline">
            Volver a ingresar
          </Link>
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          {error && <Mensaje tipo="error">{error}</Mensaje>}
          <Campo
            etiqueta="Correo"
            type="email"
            autoComplete="username"
            inputMode="email"
            error={errors.correo?.message}
            {...register('correo')}
          />
          <BotonPrincipal type="submit" disabled={isSubmitting}>
            Enviar enlace
          </BotonPrincipal>
          <Link to="/ingresar" className="text-center text-sm text-teal-700 underline">
            Volver a ingresar
          </Link>
        </form>
      )}
    </PantallaAcceso>
  )
}
