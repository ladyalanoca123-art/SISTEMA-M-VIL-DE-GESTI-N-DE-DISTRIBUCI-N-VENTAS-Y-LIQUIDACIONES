import type { Page } from '@playwright/test'

export interface UsuarioPrueba {
  id: string
  correo: string
  contrasena: string
  nombre: string
  rol: 'administrador' | 'operador'
  activo?: boolean
}

export const ADMIN: UsuarioPrueba = {
  id: '00000000-0000-0000-0000-00000000000a',
  correo: 'admin@prueba.test',
  contrasena: 'clave-admin-1',
  nombre: 'Ana',
  rol: 'administrador',
}
export const OPERADOR: UsuarioPrueba = {
  id: '00000000-0000-0000-0000-00000000000b',
  correo: 'operador@prueba.test',
  contrasena: 'clave-operador-1',
  nombre: 'Omar',
  rol: 'operador',
}

const base64url = (texto: string) => Buffer.from(texto).toString('base64url')
function tokenFalso(usuario: UsuarioPrueba) {
  const ahora = Math.floor(Date.now() / 1000)
  const cuerpo = { sub: usuario.id, email: usuario.correo, role: 'authenticated', aud: 'authenticated', iat: ahora, exp: ahora + 3600 }
  return `${base64url('{"alg":"HS256","typ":"JWT"}')}.${base64url(JSON.stringify(cuerpo))}.firma`
}

/** Simula las respuestas de Supabase Auth y de la tabla usuarios. */
export async function simularSupabase(page: Page, usuarios: UsuarioPrueba[] = [ADMIN, OPERADOR]) {
  await page.route('**/auth/v1/token**', async (ruta) => {
    const cuerpo = ruta.request().postDataJSON() as { email?: string; password?: string }
    const usuario = usuarios.find((u) => u.correo === cuerpo.email && u.contrasena === cuerpo.password)
    if (!usuario) {
      await ruta.fulfill({ status: 400, json: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } })
      return
    }
    const ahora = Math.floor(Date.now() / 1000)
    await ruta.fulfill({
      json: {
        access_token: tokenFalso(usuario),
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: ahora + 3600,
        refresh_token: `renovacion-${usuario.id}`,
        user: {
          id: usuario.id,
          aud: 'authenticated',
          role: 'authenticated',
          email: usuario.correo,
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      },
    })
  })
  await page.route('**/auth/v1/logout**', (ruta) => ruta.fulfill({ status: 204, body: '' }))
  await page.route('**/rest/v1/usuarios**', async (ruta) => {
    const url = new URL(ruta.request().url())
    const id = url.searchParams.get('id')?.replace('eq.', '')
    const u = usuarios.find((x) => x.id === id)
    const fila = u && {
      id: u.id,
      nombre: u.nombre,
      rol: u.rol,
      activo: u.activo ?? true,
      puede_vender_credito: false,
      puede_registrar_pagos: false,
      puede_ver_deudas: false,
      puede_dar_descuentos: false,
    }
    const pideObjeto = (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
    await ruta.fulfill({ json: pideObjeto ? (fila ?? null) : fila ? [fila] : [] })
  })
}

export async function ingresar(page: Page, usuario: UsuarioPrueba) {
  await page.goto('/ingresar')
  await page.getByLabel('Correo').fill(usuario.correo)
  await page.getByLabel('Contraseña').fill(usuario.contrasena)
  await page.getByRole('button', { name: 'Ingresar' }).click()
}
