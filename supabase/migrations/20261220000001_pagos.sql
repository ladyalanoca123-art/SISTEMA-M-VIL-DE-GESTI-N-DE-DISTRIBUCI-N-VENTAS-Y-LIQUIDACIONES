-- Capa 6. Pagos en cuotas, saldos y deudas.
-- Referencia: Capa 1, apartados 3.2, 3.3 (tablas 14 y 15), 3.6, 3.8, 6.4, 7.1 y RF-24 a RF-27, RF-50 a RF-53.
--
-- Reglas del diseño aplicadas (no se inventa ninguna regla comercial):
--   * Cada pago es un cobro independiente aplicado a UNA venta (D-10 abierta: no se reparte entre ventas).
--   * Se aceptan pagos de distinto importe; un pago mayor al saldo se rechaza (RF-50; D-12 abierta:
--     no hay saldo a favor).
--   * Máximo de pagos por venta configurable por el administrador; empieza en 4, el valor indicado
--     por lady (RF-51, D-26).
--   * Saldo y estado (Pendiente, Pago parcial, Pagado) se calculan, nunca se escriben (3.6).
--   * La venta se bloquea mientras se registra un pago: dos pagos simultáneos no superan el saldo.
--   * Solo el administrador anula un pago, con motivo; el saldo y el estado se recalculan solos.
--   * Deudas y pagos: los ve el administrador y el operador con puede_ver_deudas o puede_registrar_pagos (7.1).
-- Pendiente: D-22 (reparto de cada pago a crédito entre los productos de la venta). Ese reparto solo se
-- usa en la liquidación por lo cobrado (Capa 7) y se calculará cuando se responda.

-- ---------------------------------------------------------------------------
-- Parámetro: máximo de pagos por venta (null = sin límite).
-- ---------------------------------------------------------------------------
insert into public.configuracion (clave, valor) values ('pagos', '{"max_pagos_por_venta": 4}')
on conflict (clave) do nothing;

create function public.max_pagos_por_venta()
returns integer
language sql
stable
set search_path = ''
as $$
  select nullif(valor ->> 'max_pagos_por_venta', '')::integer from public.configuracion where clave = 'pagos'
$$;

create function public.guardar_max_pagos(p_max integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  if p_max is not null and (p_max < 1 or p_max > 99) then
    raise exception 'El máximo de pagos debe estar entre 1 y 99, o vacío para no limitar' using errcode = 'check_violation';
  end if;
  perform set_config('app.accion', 'cambiar parámetro', true);
  insert into public.configuracion (clave, valor) values ('pagos', jsonb_build_object('max_pagos_por_venta', p_max))
  on conflict (clave) do update set valor = excluded.valor;
  perform set_config('app.accion', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos individuales (RF-56).
-- ---------------------------------------------------------------------------
create function public.puede_ver_pagos()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios u
    where u.id = (select auth.uid()) and u.activo
      and (u.rol = 'administrador' or u.puede_ver_deudas or u.puede_registrar_pagos)
  );
$$;

drop policy cobros_leer on public.cobros;
drop policy aplicacion_cobro_leer on public.aplicacion_cobro;
create policy cobros_leer on public.cobros for select to authenticated using ((select public.puede_ver_pagos()));
create policy aplicacion_cobro_leer on public.aplicacion_cobro for select to authenticated using ((select public.puede_ver_pagos()));

-- El estado de pago solo se muestra a quien puede ver deudas y pagos.
create or replace view public.ventas_estado_pago
with (security_invoker = true)
as
select
  v.id as venta_id,
  v.total,
  coalesce(a.pagado, 0) as pagado,
  v.total - coalesce(a.pagado, 0) as saldo,
  case
    when coalesce(a.pagado, 0) = 0 then 'pendiente'
    when v.total - coalesce(a.pagado, 0) > 0 then 'pago_parcial'
    else 'pagado'
  end as estado_pago
from public.ventas v
left join (
  select ac.venta_id, sum(ac.monto_aplicado) as pagado
  from public.aplicacion_cobro ac
  where ac.anulado_en is null
  group by ac.venta_id
) a on a.venta_id = v.id
where (select public.puede_ver_pagos());

-- Pagos de cada venta con su número (1.º, 2.º...), calculado por el orden de los pagos vigentes:
-- anular un pago no deja la numeración desordenada (3.3).
create view public.pagos_venta
with (security_invoker = true)
as
select
  ac.id as aplicacion_id,
  ac.venta_id,
  c.id as cobro_id,
  c.numero as numero_cobro,
  c.fecha,
  ac.monto_aplicado as monto,
  c.medio_pago_id,
  c.referencia,
  c.venta_contado_id is not null as es_contado,
  c.estado,
  c.anulado_en,
  c.motivo_anulacion,
  case when ac.anulado_en is null then
    row_number() over (partition by ac.venta_id, ac.anulado_en is null order by c.fecha, c.numero)
  end as numero_pago
from public.aplicacion_cobro ac
join public.cobros c on c.id = ac.cobro_id;

-- Deuda de cada tienda: suma de saldos de sus ventas confirmadas (3.6, RF-26).
create view public.deudas_tiendas
with (security_invoker = true)
as
select
  v.tienda_id,
  sum(e.saldo) as deuda,
  count(*) filter (where e.saldo > 0) as ventas_pendientes,
  count(*) filter (where e.saldo > 0 and e.pagado > 0) as ventas_pago_parcial,
  min(v.confirmado_en) filter (where e.saldo > 0) as venta_pendiente_mas_antigua
from public.ventas v
join public.ventas_estado_pago e on e.venta_id = v.id
where v.estado = 'confirmada'
group by v.tienda_id;

revoke all on table public.pagos_venta, public.deudas_tiendas from anon, authenticated;
grant select on table public.pagos_venta, public.deudas_tiendas, public.ventas_estado_pago to authenticated;

-- ---------------------------------------------------------------------------
-- Registrar un pago o cuota de una venta (RF-24, RF-50, RF-51, RF-52).
-- Si ya existe un pago con esa clave de operación, devuelve el mismo sin registrar otro.
-- ---------------------------------------------------------------------------
create function public.registrar_pago(
  p_clave uuid,
  p_venta_id uuid,
  p_monto numeric,
  p_medio_pago_id uuid,
  p_referencia text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_venta public.ventas;
  v_cobro_id uuid;
  v_pagado numeric;
  v_saldo numeric;
  v_pagos integer;
  v_max integer := public.max_pagos_por_venta();
  v_ahora timestamptz := now();
begin
  perform public.exigir_usuario_activo();
  if not public.es_administrador()
     and not exists (select 1 from public.usuarios where id = v_usuario and activo and puede_registrar_pagos) then
    raise exception 'No tienes permiso para registrar pagos' using errcode = 'insufficient_privilege';
  end if;
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_cobro_id from public.cobros where clave_operacion = p_clave;
  if found then
    return v_cobro_id;
  end if;

  -- La venta queda bloqueada hasta terminar: dos pagos a la vez no pueden superar el saldo.
  select * into v_venta from public.ventas where id = p_venta_id for update;
  if not found then
    raise exception 'La venta no existe' using errcode = 'no_data_found';
  end if;
  if v_venta.estado <> 'confirmada' then
    raise exception 'Solo se registran pagos de ventas confirmadas' using errcode = 'check_violation';
  end if;

  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor a cero' using errcode = 'check_violation';
  end if;
  if p_monto <> round(p_monto, 2) then
    raise exception 'El monto admite como máximo 2 decimales' using errcode = 'check_violation';
  end if;
  perform 1 from public.medios_pago where id = p_medio_pago_id and activo;
  if not found then
    raise exception 'Elige un medio de pago activo' using errcode = 'check_violation';
  end if;

  select coalesce(sum(monto_aplicado), 0), count(*) into v_pagado, v_pagos
  from public.aplicacion_cobro where venta_id = p_venta_id and anulado_en is null;
  v_saldo := v_venta.total - v_pagado;

  if v_saldo <= 0 then
    raise exception 'Esta venta ya está pagada' using errcode = 'check_violation';
  end if;
  if p_monto > v_saldo then
    raise exception 'El pago (%) supera el saldo pendiente (%)', p_monto, v_saldo using errcode = 'check_violation';
  end if;
  if v_max is not null and v_pagos >= v_max then
    raise exception 'Esta venta ya tiene el máximo de % pagos', v_max using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'registrar pago', true);
  insert into public.cobros (tienda_id, fecha, monto, medio_pago_id, referencia, estado, clave_operacion, creado_por, confirmado_por, confirmado_en)
  values (v_venta.tienda_id, v_ahora, p_monto, p_medio_pago_id, nullif(btrim(p_referencia), ''), 'confirmado', p_clave, v_usuario, v_usuario, v_ahora)
  returning id into v_cobro_id;
  insert into public.aplicacion_cobro (cobro_id, venta_id, monto_aplicado, creado_por, creado_en)
  values (v_cobro_id, p_venta_id, p_monto, v_usuario, v_ahora);
  perform set_config('app.accion', '', true);
  return v_cobro_id;
exception when unique_violation then
  select id into v_cobro_id from public.cobros where clave_operacion = p_clave;
  if v_cobro_id is null then raise; end if;
  return v_cobro_id;
end;
$$;

-- Anular un pago (3.2): solo el administrador y con motivo. El cobro de una venta al contado
-- no se anula por separado. Las aplicaciones se anulan con él; saldo y estado se recalculan.
create function public.anular_pago(p_cobro_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cobro public.cobros;
  v_ahora timestamptz := now();
begin
  perform public.exigir_administrador();
  if length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El motivo de anulación es obligatorio' using errcode = 'check_violation';
  end if;
  select * into v_cobro from public.cobros where id = p_cobro_id;
  if not found then
    raise exception 'El pago no existe' using errcode = 'no_data_found';
  end if;
  if v_cobro.venta_contado_id is not null then
    raise exception 'El cobro de una venta al contado se anula anulando la venta' using errcode = 'check_violation';
  end if;
  -- Mismo orden de bloqueo que registrar_pago: primero las ventas, luego el cobro.
  perform 1 from public.ventas where id in (select venta_id from public.aplicacion_cobro where cobro_id = p_cobro_id) for update;
  select * into v_cobro from public.cobros where id = p_cobro_id for update;
  if v_cobro.estado <> 'confirmado' then
    raise exception 'Solo se puede anular un pago confirmado' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', 'anular', true);
  perform set_config('app.motivo', btrim(p_motivo), true);
  update public.reparto_cobro set anulado_en = v_ahora
  where aplicacion_cobro_id in (select id from public.aplicacion_cobro where cobro_id = p_cobro_id and anulado_en is null);
  update public.aplicacion_cobro set anulado_en = v_ahora, anulado_por = (select auth.uid()), motivo_anulacion = btrim(p_motivo)
  where cobro_id = p_cobro_id and anulado_en is null;
  update public.cobros set estado = 'anulado', anulado_en = v_ahora, anulado_por = (select auth.uid()), motivo_anulacion = btrim(p_motivo)
  where id = p_cobro_id;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

revoke execute on function
  public.max_pagos_por_venta(),
  public.guardar_max_pagos(integer),
  public.puede_ver_pagos(),
  public.registrar_pago(uuid, uuid, numeric, uuid, text),
  public.anular_pago(uuid, text)
from public, anon;
grant execute on function
  public.max_pagos_por_venta(),
  public.guardar_max_pagos(integer),
  public.puede_ver_pagos(),
  public.registrar_pago(uuid, uuid, numeric, uuid, text),
  public.anular_pago(uuid, text)
to authenticated;
