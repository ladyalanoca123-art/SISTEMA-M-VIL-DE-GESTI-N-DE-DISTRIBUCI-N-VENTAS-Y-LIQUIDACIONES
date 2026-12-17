import { describe, expect, it } from 'vitest'
import type { DistribucionConLineas } from '../datos/distribuciones'
import { crearComprobanteEntrega } from './pdfDistribucion'

const base: DistribucionConLineas = {
  id: 'd1',
  numero: 42,
  tienda_id: 't1',
  total: 30.2,
  observacion: 'Entregado en la mañana',
  estado: 'confirmada',
  clave_operacion: 'c1',
  creado_por: 'u1',
  creado_en: '2026-12-17T10:00:00Z',
  confirmado_en: '2026-12-17T10:05:00Z',
  anulado_en: null,
  motivo_anulacion: null,
  version: 2,
  tiendas: { nombre: 'Doña Rosa' },
  detalle_distribucion: [
    {
      id: 'l1',
      producto_id: 'pa',
      cantidad: 3,
      precio_unitario: 7.29,
      subtotal: 21.87,
      productos: { codigo: 'A-1', nombre: 'Artículo A', unidad: 'UNIDAD' },
    },
    {
      id: 'l2',
      producto_id: 'pb',
      cantidad: 2.5,
      precio_unitario: 3.33,
      subtotal: 8.33,
      productos: { codigo: 'B-2', nombre: 'Artículo B', unidad: 'KG' },
    },
  ],
}
const negocio = { nombre: 'Mi negocio', identificacion_fiscal: '', telefono: '', direccion: '', moneda: 'Bs' }

describe('comprobante de entrega', () => {
  it('genera un PDF con el número del documento', async () => {
    const archivo = await crearComprobanteEntrega(base, negocio)
    expect(archivo.name).toBe('DIS-000042.pdf')
    expect(archivo.type).toBe('application/pdf')
    const texto = new TextDecoder('latin1').decode(await archivo.arrayBuffer())
    expect(texto.startsWith('%PDF')).toBe(true)
  })

  it('un borrador no genera comprobante', async () => {
    await expect(crearComprobanteEntrega({ ...base, estado: 'borrador' }, negocio)).rejects.toThrow(/confirmada/)
  })
})
