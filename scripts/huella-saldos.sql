-- Huella de los saldos: si dos bases dan la misma huella, tienen los mismos saldos.
-- Se usa para comprobar una restauración (Capa 9: "un respaldo restaurado reproduce los saldos exactos").
-- Las vistas respetan los permisos de quien consulta: se calcula como un administrador activo.
\o /dev/null
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.usuarios where rol = 'administrador' and activo order by creado_en limit 1))::text, false);
set role authenticated;
\o
select md5(string_agg(linea, E'\n' order by linea)) from (
  select 'deuda ' || to_jsonb(d)::text as linea from public.deudas_tiendas d
  union all select 'poder ' || to_jsonb(m)::text from public.mercaderia_en_poder m
  union all select 'venta ' || to_jsonb(v)::text from public.ventas_estado_pago v
  union all select 'liquidacion ' || to_jsonb(l)::text from public.liquidaciones_estado l
  union all select 'empresa ' || to_jsonb(p)::text from public.por_pagar_empresa p
  union all select 'filas ' || (select count(*) from public.historial_movimientos) || ' ' || (select count(*) from public.cobros)
    || ' ' || (select count(*) from public.movimientos_inventario)
) t;
reset role;
