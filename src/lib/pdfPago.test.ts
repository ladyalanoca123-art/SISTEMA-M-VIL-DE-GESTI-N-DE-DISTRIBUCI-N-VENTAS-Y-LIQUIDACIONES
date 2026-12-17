import { describe, expect, it } from 'vitest'
import { crearComprobantePago } from './pdfPago'

const negocio = { nombre: 'Mi negocio', identificacion_fiscal: '', telefono: '', direccion: '', moneda: 'Bs' }

describe('comprobante de pago', () => {
  it('genera un PDF con el número del cobro', async () => {
    const archivo = await crearComprobantePago(
      {
        cobroId: 'c1',
        numeroCobro: 7,
        numeroPago: 2,
        fecha: '2026-12-17T10:00:00Z',
        tienda: 'Doña Rosa',
        numeroVenta: 3,
        medio: 'Efectivo',
        referencia: null,
        importeOriginal: 1000,
        pagadoAntes: 200,
        pagoActual: 300,
        totalPagado: 500,
        saldo: 500,
        estado: 'Pago parcial',
      },
      negocio,
    )
    expect(archivo.name).toBe('COB-000007.pdf')
    expect(archivo.type).toBe('application/pdf')
    const texto = new TextDecoder('latin1').decode(await archivo.arrayBuffer())
    expect(texto.startsWith('%PDF')).toBe(true)
  })
})
