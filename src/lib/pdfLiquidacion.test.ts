import { describe, expect, it } from 'vitest'
import type { LiquidacionCompleta } from '../datos/liquidaciones'
import { crearPdfLiquidacion, resumenPorProducto } from './pdfLiquidacion'

const linea = (id: string, producto: string, cantidad: number, base: number, empresa: number) => ({
  id,
  origen_tipo: 'detalle_venta',
  documento_numero: 1,
  fecha: '2026-12-10T10:00:00Z',
  producto_id: producto,
  cantidad,
  monto_base: base,
  costo_unitario: null,
  importe_empresa: empresa,
  ganancia: Math.round((base - empresa) * 100) / 100,
  productos: { codigo: producto, nombre: `Producto ${producto}`, unidad: 'UNIDAD' },
})

const base: LiquidacionCompleta = {
  id: 'l1',
  numero: 7,
  proveedor_id: 'v1',
  desde: '2026-12-01T04:00:00Z',
  hasta: '2026-12-16T04:00:00Z',
  base_calculo: 'vendido',
  tipo_ganancia: 'comision',
  porcentaje_comision: 12.5,
  observacion: null,
  estado: 'cerrada',
  creado_en: '2026-12-16T10:00:00Z',
  cerrado_en: '2026-12-16T11:00:00Z',
  anulado_en: null,
  motivo_anulacion: null,
  proveedores: { nombre: 'Empresa' },
  totales: { total_base: 60.1, total_empresa: 52.59, total_ganancia: 7.51, lineas: 3, pagado: 0, saldo: 52.59, estado_pago: 'sin_pagos' },
  detalle_liquidacion: [linea('a', 'B-2', 1, 10.1, 8.84), linea('b', 'A-1', 2, 20, 17.5), linea('c', 'A-1', 3, 30, 26.25)],
  pagos_empresa: [],
}

describe('liquidación', () => {
  it('agrupa las líneas por producto sin errores de redondeo', () => {
    const r = resumenPorProducto(base)
    expect(r.map((x) => x.codigo)).toEqual(['A-1', 'B-2'])
    expect(r[0]).toMatchObject({ cantidad: 5, base: 50, empresa: 43.75, ganancia: 6.25 })
    expect(r[1]).toMatchObject({ cantidad: 1, base: 10.1, empresa: 8.84, ganancia: 1.26 })
  })

  it('genera el PDF con el número de la liquidación', async () => {
    const archivo = await crearPdfLiquidacion(base, {
      nombre: 'Mi negocio',
      identificacion_fiscal: '',
      telefono: '',
      direccion: '',
      moneda: 'Bs',
    })
    expect(archivo.name).toBe('LIQ-000007.pdf')
    const texto = new TextDecoder('latin1').decode(await archivo.arrayBuffer())
    expect(texto.startsWith('%PDF')).toBe(true)
  })

  it('una liquidación anulada no genera PDF', async () => {
    await expect(
      crearPdfLiquidacion(
        { ...base, estado: 'anulada' },
        { nombre: '', identificacion_fiscal: '', telefono: '', direccion: '', moneda: '' },
      ),
    ).rejects.toThrow(/anulada/)
  })
})
