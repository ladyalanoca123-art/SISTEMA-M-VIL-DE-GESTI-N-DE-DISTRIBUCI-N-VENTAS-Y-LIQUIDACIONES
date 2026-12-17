import { z } from 'zod'
import { leerImporte } from '../../lib/formato'

export const textoOpcional = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))

/** Importe escrito por el usuario ("7,29" o "7.29"), con hasta 2 decimales. */
export const importe = (obligatorio: boolean) =>
  z.string().transform((texto, ctx) => {
    if (texto.trim() === '') {
      if (obligatorio) ctx.addIssue({ code: 'custom', message: 'Escribe un importe.' })
      return null
    }
    const valor = leerImporte(texto)
    if (Number.isNaN(valor) || valor < 0) {
      ctx.addIssue({ code: 'custom', message: 'Escribe un número válido, por ejemplo 7,29.' })
      return null
    }
    if (Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-6) {
      ctx.addIssue({ code: 'custom', message: 'Usa como máximo 2 decimales.' })
      return null
    }
    if (obligatorio && valor === 0) {
      ctx.addIssue({ code: 'custom', message: 'El precio debe ser mayor a cero.' })
      return null
    }
    return valor
  })
