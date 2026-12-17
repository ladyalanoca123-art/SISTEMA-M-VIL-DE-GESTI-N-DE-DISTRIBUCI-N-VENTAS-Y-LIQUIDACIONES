import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { useAuth } from '../auth/contexto'
import { BotonPrincipal, Campo, Mensaje, PantallaAcceso } from '../componentes/formulario'

const esquema = z.object({
  correo: z.email({ error: 'Escribe un correo válido.' }),
  contrasena: z.string().min(1, { error: 'Escribe tu contraseña.' }),
})
type Datos = z.infer<typeof esquema>

export function Ingresar() {
  const { iniciarSesion, aviso } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({ resolver: zodResolver(esquema) })

  const enviar = handleSubmit(async ({ correo, contrasena }) => {
    setError(null)
    const mensaje = await iniciarSesion(correo.trim(), contrasena)
    if (mensaje) setError(mensaje)
  })

  return (
    <PantallaAcceso titulo="Ingresar">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
        {aviso && <Mensaje tipo="aviso">{aviso}</Mensaje>}
        {error && <Mensaje tipo="error">{error}</Mensaje>}
        <Campo
          etiqueta="Correo"
          type="email"
          autoComplete="username"
          inputMode="email"
          error={errors.correo?.message}
          {...register('correo')}
        />
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="current-password"
          error={errors.contrasena?.message}
          {...register('contrasena')}
        />
        <BotonPrincipal type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Ingresando…' : 'Ingresar'}
        </BotonPrincipal>
        <Link to="/recuperar" className="text-center text-sm text-teal-700 underline">
          ¿Olvidaste tu contraseña?
        </Link>
      </form>
    </PantallaAcceso>
  )
}
