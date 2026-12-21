-- Descuentos por cliente (precio negociado). Paréntesis aprobado por lady antes de la Capa 9.
-- Referencia: Capa 1, D-02 (precios especiales por tienda y descuentos) y 3.3.
--
-- Cómo funciona:
--   * Cada producto conserva su precio de lista (precios_producto).
--   * Al vender o distribuir, quien tiene permiso puede aplicar un descuento a una línea:
--     un monto por unidad o un porcentaje. La base de datos calcula el precio final.
--   * Opcional: un descuento guardado para una tienda y un producto, que se aplica solo
--     en las ventas y distribuciones siguientes de esa tienda.
--   * Cada línea guarda el precio de lista y el precio final: el descuento es la diferencia.
--   * Control: solo el administrador y los usuarios con el permiso "dar descuentos", y el
--     precio final nunca queda por debajo del costo de la empresa (cuando el costo está registrado).
--   * No hay descuentos predeterminados ni porcentajes fijos: los escribe quien tiene permiso.

-- ---------------------------------------------------------------------------
-- Permiso individual.
-- ---------------------------------------------------------------------------
alter table public.usuarios add column puede_dar_descuentos boolean not null default false;

-- ---------------------------------------------------------------------------
-- Precio de lista congelado en cada línea (las anteriores quedan vacías: sin descuento).
-- ---------------------------------------------------------------------------
alter table public.detalle_venta add column precio_lista numeric(12, 2) check (precio_lista > 0);
alter table public.detalle_distribucion add column precio_lista numeric(12, 2) check (precio_lista > 0);
grant select (precio_lista) on table public.detalle_venta, public.detalle_distribucion to authenticated;

-- ---------------------------------------------------------------------------
-- Descuentos guardados por tienda y producto.
-- ---------------------------------------------------------------------------
create table public.descuentos_tienda (
  id uuid primary key default gen_random_uuid(),
  tienda_id uuid not null references public.tiendas (id),
  producto_id uuid not null references public.productos (id),
  tipo text not null check (tipo in ('monto', 'porcentaje')),
  valor numeric(12, 2) not null check (valor > 0),
  motivo text,
  activo boolean not null default true,
  creado_por uuid references public.usuarios (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  desactivado_por uuid references public.usuarios (id),
  desactivado_en timestamptz,
  check (tipo <> 'porcentaje' or valor < 100)
);
create unique index descuentos_tienda_unico on public.descuentos_tienda (tienda_id, producto_id) where activo;
create trigger descuentos_tienda_auditar after insert or update or delete on public.descuentos_tienda
for each row execute function public.auditar_cambio();
alter table public.descuentos_tienda enable row level security;
revoke all on table public.descuentos_tienda from anon, authenticated;
grant select on table public.descuentos_tienda to authenticated;
create policy descuentos_tienda_leer on public.descuentos_tienda for select to authenticated using ((select public.usuario_activo()));

create function public.puede_dar_descuentos()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios u
    where u.id = (select auth.uid()) and u.activo and (u.rol = 'administrador' or u.puede_dar_descuentos)
  );
$$;

-- Precio final de un precio de lista con un descuento. Redondeo a 2 decimales (D-13).
create function public.aplicar_descuento(p_lista numeric, p_tipo text, p_valor numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_tipo is null or p_valor is null or p_valor = 0 then p_lista
    when p_tipo = 'monto' then round(p_lista - p_valor, 2)
    else round(p_lista * (1 - p_valor / 100), 2)
  end
$$;

-- Comprueba un descuento contra el precio de lista y el costo. Devuelve el precio final.
create function public.validar_descuento(p_codigo text, p_lista numeric, p_costo numeric, p_tipo text, p_valor numeric)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_final numeric;
begin
  if p_tipo is null or p_valor is null or p_valor = 0 then
    return p_lista;
  end if;
  if p_tipo not in ('monto', 'porcentaje') then
    raise exception 'Tipo de descuento no válido' using errcode = 'check_violation';
  end if;
  if p_valor < 0 or p_valor <> round(p_valor, 2) then
    raise exception 'El descuento debe ser positivo, con 2 decimales como máximo' using errcode = 'check_violation';
  end if;
  if p_tipo = 'porcentaje' and p_valor >= 100 then
    raise exception 'El porcentaje de descuento debe ser menor a 100' using errcode = 'check_violation';
  end if;
  v_final := public.aplicar_descuento(p_lista, p_tipo, p_valor);
  if v_final <= 0 then
    raise exception 'Con ese descuento, % quedaría sin precio', p_codigo using errcode = 'check_violation';
  end if;
  if p_costo is not null and v_final < p_costo then
    raise exception 'Con ese descuento, % quedaría por debajo del costo de la empresa', p_codigo using errcode = 'check_violation';
  end if;
  return v_final;
end;
$$;

-- Guardar o quitar el descuento de una tienda para un producto (p_valor nulo o 0 = quitar).
create function public.guardar_descuento_tienda(p_tienda_id uuid, p_producto_id uuid, p_tipo text, p_valor numeric, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producto public.productos;
  v_precio public.precios_producto;
begin
  perform public.exigir_usuario_activo();
  if not public.puede_dar_descuentos() then
    raise exception 'No tienes permiso para dar descuentos' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.tiendas where id = p_tienda_id for update;
  if not found then
    raise exception 'La tienda no existe' using errcode = 'no_data_found';
  end if;
  select * into v_producto from public.productos where id = p_producto_id;
  if not found then
    raise exception 'El producto no existe' using errcode = 'no_data_found';
  end if;
  perform set_config('app.accion', 'descuento de tienda', true);
  perform set_config('app.motivo', coalesce(btrim(p_motivo), ''), true);
  update public.descuentos_tienda set activo = false, desactivado_por = (select auth.uid()), desactivado_en = now()
  where tienda_id = p_tienda_id and producto_id = p_producto_id and activo;
  if coalesce(p_valor, 0) <> 0 then
    select * into v_precio from public.precios_producto pp
    where pp.producto_id = p_producto_id and pp.vigente_desde <= now() and (pp.vigente_hasta is null or now() < pp.vigente_hasta);
    if not found then
      raise exception 'El producto % no tiene precio vigente', v_producto.codigo using errcode = 'check_violation';
    end if;
    perform public.validar_descuento(v_producto.codigo, v_precio.precio_venta, v_precio.costo_empresa, p_tipo, p_valor);
    insert into public.descuentos_tienda (tienda_id, producto_id, tipo, valor, motivo)
    values (p_tienda_id, p_producto_id, p_tipo, p_valor, nullif(btrim(p_motivo), ''));
  end if;
  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Precio de cada línea con descuento. Entrada por línea: producto_id, cantidad y, si el usuario
-- lo cambió, "descuento": {"tipo": "monto"|"porcentaje", "valor": n} (valor 0 = sin descuento).
-- Sin "descuento", se usa el guardado para la tienda, si existe.
-- Un descuento escrito en la línea exige permiso; el guardado de la tienda, no.
-- ---------------------------------------------------------------------------
create function public.lineas_con_precio(p_lineas jsonb, p_tienda_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_base jsonb := public.lineas_con_precio(p_lineas);
  v_linea jsonb;
  v_entrada jsonb;
  v_codigo text;
  v_tipo text;
  v_valor numeric;
  v_final numeric;
  v_salida jsonb := '[]';
  v_permiso boolean := public.puede_dar_descuentos();
begin
  for v_linea in select * from jsonb_array_elements(v_base) loop
    select codigo into v_codigo from public.productos where id = (v_linea ->> 'producto_id')::uuid;
    select l into v_entrada from jsonb_array_elements(p_lineas) l where (l ->> 'producto_id')::uuid = (v_linea ->> 'producto_id')::uuid limit 1;
    if v_entrada ? 'descuento' and jsonb_typeof(v_entrada -> 'descuento') = 'object' then
      v_tipo := v_entrada -> 'descuento' ->> 'tipo';
      begin
        v_valor := (v_entrada -> 'descuento' ->> 'valor')::numeric;
      exception when others then
        raise exception 'Descuento no válido' using errcode = 'check_violation';
      end;
      if coalesce(v_valor, 0) <> 0 and not v_permiso then
        raise exception 'No tienes permiso para dar descuentos' using errcode = 'insufficient_privilege';
      end if;
    else
      select d.tipo, d.valor into v_tipo, v_valor from public.descuentos_tienda d
      where d.tienda_id = p_tienda_id and d.producto_id = (v_linea ->> 'producto_id')::uuid and d.activo;
      if not found then
        v_tipo := null;
        v_valor := null;
      end if;
    end if;
    v_final := public.validar_descuento(v_codigo, (v_linea ->> 'precio_unitario')::numeric,
      (v_linea ->> 'costo_unitario')::numeric, v_tipo, v_valor);
    v_salida := v_salida || (v_linea || jsonb_build_object('precio_lista', v_linea -> 'precio_unitario', 'precio_unitario', v_final));
  end loop;
  return v_salida;
end;
$$;

-- Precios que verá el usuario al vender o distribuir en una tienda (lista, descuento guardado y final).
create function public.precios_para_tienda(p_tienda_id uuid)
returns table (producto_id uuid, precio_lista numeric, tipo text, valor numeric, precio_final numeric)
language sql
stable
set search_path = ''
as $$
  select p.id, pp.precio_venta, d.tipo, d.valor, public.aplicar_descuento(pp.precio_venta, d.tipo, d.valor)
  from public.productos p
  join public.precios_producto pp on pp.producto_id = p.id and pp.vigente_desde <= now() and (pp.vigente_hasta is null or now() < pp.vigente_hasta)
  left join public.descuentos_tienda d on d.tienda_id = p_tienda_id and d.producto_id = p.id and d.activo
  where p.activo
$$;

create or replace function public.crear_venta_interna(
  p_clave uuid,
  p_tienda_id uuid,
  p_condicion text,
  p_lineas jsonb,
  p_distribucion_id uuid,
  p_medio_pago_id uuid,
  p_referencia text,
  p_observacion text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_tienda public.tiendas;
  v_venta_id uuid;
  v_total numeric(14, 2);
  v_cobro_id uuid;
  v_aplicacion_id uuid;
  v_ahora timestamptz := now();
begin
  select * into v_tienda from public.tiendas where id = p_tienda_id;

  if p_condicion not in ('contado', 'credito') then
    raise exception 'Elige si la venta es al contado o al crédito' using errcode = 'check_violation';
  end if;
  if p_condicion = 'credito' then
    if not v_tienda.credito_autorizado then
      raise exception 'Esta tienda no tiene crédito autorizado: solo puede comprar al contado' using errcode = 'check_violation';
    end if;
    if not public.es_administrador()
       and not exists (select 1 from public.usuarios where id = v_usuario and activo and puede_vender_credito) then
      raise exception 'No tienes permiso para vender al crédito' using errcode = 'insufficient_privilege';
    end if;
  else
    perform 1 from public.medios_pago where id = p_medio_pago_id and activo;
    if not found then
      raise exception 'Elige un medio de pago activo' using errcode = 'check_violation';
    end if;
  end if;

  perform set_config('app.accion', 'confirmar', true);
  insert into public.ventas (tienda_id, condicion_pago, distribucion_id, total, observacion, estado, clave_operacion,
    creado_por, confirmado_por, confirmado_en)
  select p_tienda_id, p_condicion, p_distribucion_id,
    sum(round((l ->> 'cantidad')::numeric * (l ->> 'precio_unitario')::numeric, 2)),
    nullif(btrim(p_observacion), ''), 'confirmada', p_clave, v_usuario, v_usuario, v_ahora
  from jsonb_array_elements(p_lineas) l
  returning id, total into v_venta_id, v_total;

  insert into public.detalle_venta (venta_id, producto_id, cantidad, precio_unitario, costo_unitario, precio_lista)
  select v_venta_id, (l ->> 'producto_id')::uuid, (l ->> 'cantidad')::numeric, (l ->> 'precio_unitario')::numeric,
    (l ->> 'costo_unitario')::numeric, (l ->> 'precio_lista')::numeric
  from jsonb_array_elements(p_lineas) l;

  perform public.exigir_en_poder(p_tienda_id, p_lineas, 'vender');
  insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
  select v_ahora, d.producto_id, p_tienda_id, 'venta', -d.cantidad, 'venta', v_venta_id, v_usuario
  from public.detalle_venta d where d.venta_id = v_venta_id;

  if p_condicion = 'contado' then
    insert into public.cobros (tienda_id, fecha, monto, medio_pago_id, referencia, venta_contado_id, estado, creado_por,
      confirmado_por, confirmado_en)
    values (p_tienda_id, v_ahora, v_total, p_medio_pago_id, nullif(btrim(p_referencia), ''), v_venta_id, 'confirmado', v_usuario,
      v_usuario, v_ahora)
    returning id into v_cobro_id;
    insert into public.aplicacion_cobro (cobro_id, venta_id, monto_aplicado, creado_por, creado_en)
    values (v_cobro_id, v_venta_id, v_total, v_usuario, v_ahora)
    returning id into v_aplicacion_id;
    -- Pago completo: a cada producto le corresponde exactamente su subtotal.
    insert into public.reparto_cobro (aplicacion_cobro_id, detalle_venta_id, producto_id, monto, regla_usada, creado_en)
    select v_aplicacion_id, d.id, d.producto_id, d.subtotal, 'contado: subtotal de cada línea', v_ahora
    from public.detalle_venta d where d.venta_id = v_venta_id;
  end if;

  perform set_config('app.accion', '', true);
  return v_venta_id;
end;
$$;

create or replace function public.registrar_venta(
  p_clave uuid,
  p_tienda_id uuid,
  p_condicion text,
  p_lineas jsonb,
  p_total_esperado numeric,
  p_medio_pago_id uuid default null,
  p_referencia text default null,
  p_observacion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_tienda public.tiendas;
  v_lineas jsonb;
  v_total numeric;
begin
  perform public.exigir_usuario_activo();
  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;
  select id into v_id from public.ventas where clave_operacion = p_clave;
  if found then
    return v_id;
  end if;

  select * into v_tienda from public.tiendas where id = p_tienda_id for update;
  if not found or not v_tienda.activo then
    raise exception 'La tienda no existe o está inactiva' using errcode = 'check_violation';
  end if;
  if v_tienda.modalidad is distinct from 'consignacion' then
    raise exception 'Esta tienda debe todo lo que se le entrega: su venta se registra al confirmar la distribución'
      using errcode = 'check_violation';
  end if;

  v_lineas := public.lineas_con_precio(p_lineas, p_tienda_id);
  select sum(round((l ->> 'cantidad')::numeric * (l ->> 'precio_unitario')::numeric, 2)) into v_total
  from jsonb_array_elements(v_lineas) l;
  if p_total_esperado is null or round(p_total_esperado, 2) <> v_total then
    raise exception 'Los precios cambiaron: el total ahora es %. Revisa antes de confirmar.', v_total using errcode = 'SDV01';
  end if;

  begin
    return public.crear_venta_interna(p_clave, p_tienda_id, p_condicion, v_lineas, null, p_medio_pago_id, p_referencia, p_observacion);
  exception when unique_violation then
    -- Dos envíos simultáneos con la misma clave: gana el primero.
    select id into v_id from public.ventas where clave_operacion = p_clave;
    if v_id is null then raise; end if;
    return v_id;
  end;
end;
$$;

create or replace function public.guardar_distribucion(
  p_clave uuid,
  p_tienda_id uuid,
  p_lineas jsonb,
  p_observacion text default null,
  p_confirmar boolean default false,
  p_total_esperado numeric default null,
  p_id uuid default null,
  p_version integer default null,
  p_condicion_pago text default null,
  p_medio_pago_id uuid default null,
  p_referencia text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_dist public.distribuciones;
  v_tienda public.tiendas;
  v_id uuid;
  v_lineas jsonb;
  v_total numeric(14, 2);
  v_ahora timestamptz := now();
begin
  perform public.exigir_usuario_activo();

  if p_clave is null then
    raise exception 'Falta la clave de operación' using errcode = 'check_violation';
  end if;

  -- Reintento del mismo envío: devolver lo ya registrado.
  if p_id is null then
    select * into v_dist from public.distribuciones where clave_operacion = p_clave;
    if found then
      if p_confirmar and v_dist.estado = 'borrador' then
        p_id := v_dist.id;
        p_version := v_dist.version;
      else
        return v_dist.id;
      end if;
    end if;
  end if;

  -- La tienda se bloquea para que ventas, devoluciones y anulaciones no se crucen.
  select * into v_tienda from public.tiendas where id = p_tienda_id for update;
  if not found or not v_tienda.activo then
    raise exception 'La tienda no existe o está inactiva' using errcode = 'check_violation';
  end if;
  if v_tienda.modalidad is null then
    raise exception 'Primero define en la tienda si paga solo lo vendido o todo lo entregado' using errcode = 'check_violation';
  end if;
  if p_confirmar and v_tienda.modalidad = 'firme' and p_condicion_pago is null then
    raise exception 'Esta tienda debe todo lo entregado: elige si es al contado o al crédito' using errcode = 'check_violation';
  end if;

  v_lineas := public.lineas_con_precio(p_lineas, p_tienda_id);

  if p_id is null then
    insert into public.distribuciones (tienda_id, observacion, clave_operacion, creado_por)
    values (p_tienda_id, nullif(btrim(p_observacion), ''), p_clave, v_usuario)
    on conflict (clave_operacion) do nothing
    returning * into v_dist;
    if v_dist.id is null then
      select id into v_id from public.distribuciones where clave_operacion = p_clave;
      return v_id;
    end if;
  else
    select * into v_dist from public.distribuciones where id = p_id for update;
    if not found then
      raise exception 'La distribución no existe' using errcode = 'no_data_found';
    end if;
    if v_dist.estado = 'confirmada' and p_confirmar then
      return v_dist.id;
    end if;
    if v_dist.estado <> 'borrador' then
      raise exception 'Solo se puede modificar un borrador' using errcode = 'check_violation';
    end if;
    if v_dist.creado_por is distinct from v_usuario and not public.es_administrador() then
      raise exception 'Solo quien creó el borrador o el administrador pueden modificarlo' using errcode = 'insufficient_privilege';
    end if;
    if p_version is not null and p_version <> v_dist.version then
      raise exception 'Este borrador cambió en otro celular. Vuelve a abrirlo.' using errcode = 'serialization_failure';
    end if;
    perform set_config('app.accion', 'editar borrador', true);
    delete from public.detalle_distribucion where distribucion_id = v_dist.id;
    update public.distribuciones
    set tienda_id = p_tienda_id, observacion = nullif(btrim(p_observacion), '')
    where id = v_dist.id;
  end if;

  insert into public.detalle_distribucion (distribucion_id, producto_id, cantidad, precio_unitario, costo_unitario, precio_lista)
  select v_dist.id, (l ->> 'producto_id')::uuid, (l ->> 'cantidad')::numeric, (l ->> 'precio_unitario')::numeric,
    (l ->> 'costo_unitario')::numeric, (l ->> 'precio_lista')::numeric
  from jsonb_array_elements(v_lineas) l;

  select coalesce(sum(subtotal), 0) into v_total from public.detalle_distribucion where distribucion_id = v_dist.id;

  if p_confirmar then
    if p_total_esperado is not null and round(p_total_esperado, 2) <> v_total then
      raise exception 'Los precios cambiaron: el total ahora es %. Revisa antes de confirmar.', v_total
        using errcode = 'SDV01';
    end if;
    perform set_config('app.accion', 'confirmar', true);
    update public.distribuciones
    set total = v_total, estado = 'confirmada', confirmado_por = v_usuario, confirmado_en = v_ahora
    where id = v_dist.id;

    insert into public.movimientos_inventario (fecha, producto_id, tienda_id, tipo, cantidad, documento_tipo, documento_id, creado_por)
    select v_ahora, d.producto_id, p_tienda_id, 'entrega', d.cantidad, 'distribucion', v_dist.id, v_usuario
    from public.detalle_distribucion d
    where d.distribucion_id = v_dist.id;

    -- Venta en firme: la venta nace con la distribución, con los mismos precios.
    if v_tienda.modalidad = 'firme' then
      perform public.crear_venta_interna(gen_random_uuid(), p_tienda_id, p_condicion_pago, v_lineas, v_dist.id,
        p_medio_pago_id, p_referencia, p_observacion);
    end if;
  else
    perform set_config('app.accion', 'editar borrador', true);
    update public.distribuciones set total = v_total where id = v_dist.id;
  end if;

  perform set_config('app.accion', '', true);
  return v_dist.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Usuarios: nuevo permiso "dar descuentos" (nulo = no cambiarlo).
-- ---------------------------------------------------------------------------
drop function public.actualizar_usuario(uuid, text, text, boolean, boolean, boolean, boolean, text);
create function public.actualizar_usuario(
  p_id uuid,
  p_nombre text,
  p_rol text,
  p_activo boolean,
  p_puede_vender_credito boolean,
  p_puede_registrar_pagos boolean,
  p_puede_ver_deudas boolean,
  p_motivo text default null,
  p_puede_dar_descuentos boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actual public.usuarios;
begin
  perform public.exigir_administrador();
  select * into v_actual from public.usuarios where id = p_id for update;
  if v_actual.id is null then
    raise exception 'El usuario no existe' using errcode = 'no_data_found';
  end if;

  if p_id = (select auth.uid()) and (p_rol <> 'administrador' or not p_activo) then
    raise exception 'No puedes quitarte el rol de administrador ni desactivarte' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion',
    case
      when v_actual.activo and not p_activo then 'desactivar usuario'
      when v_actual.rol <> p_rol or v_actual.activo <> p_activo then 'cambiar rol o estado'
      when (v_actual.puede_vender_credito, v_actual.puede_registrar_pagos, v_actual.puede_ver_deudas, v_actual.puede_dar_descuentos)
           is distinct from (p_puede_vender_credito, p_puede_registrar_pagos, p_puede_ver_deudas,
             coalesce(p_puede_dar_descuentos, v_actual.puede_dar_descuentos)) then 'cambiar permisos'
      else 'editar'
    end, true);
  perform set_config('app.motivo', coalesce(btrim(p_motivo), ''), true);

  update public.usuarios
  set nombre = btrim(p_nombre),
      rol = p_rol,
      activo = p_activo,
      puede_vender_credito = p_puede_vender_credito,
      puede_registrar_pagos = p_puede_registrar_pagos,
      puede_ver_deudas = p_puede_ver_deudas,
      puede_dar_descuentos = coalesce(p_puede_dar_descuentos, v_actual.puede_dar_descuentos),
      desactivado_en = case
        when not p_activo and v_actual.activo then now()
        when p_activo then null
        else v_actual.desactivado_en
      end
  where id = p_id;

  if not exists (select 1 from public.usuarios where rol = 'administrador' and activo) then
    raise exception 'Debe quedar al menos un administrador activo' using errcode = 'check_violation';
  end if;

  perform set_config('app.accion', '', true);
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reporte de descuentos por cliente (solo administrador).
-- ---------------------------------------------------------------------------
create function public.reporte_descuentos(p_desde timestamptz, p_hasta timestamptz)
returns table (
  tienda_id uuid,
  tienda text,
  codigo text,
  producto text,
  cantidad numeric,
  monto_lista numeric,
  monto_cobrado numeric,
  descuento numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_administrador();
  return query
  select t.id, t.nombre, p.codigo, p.nombre, sum(d.cantidad),
    sum(round(d.cantidad * coalesce(d.precio_lista, d.precio_unitario), 2)), sum(d.subtotal),
    sum(round(d.cantidad * coalesce(d.precio_lista, d.precio_unitario), 2)) - sum(d.subtotal)
  from public.detalle_venta d
  join public.ventas v on v.id = d.venta_id
  join public.tiendas t on t.id = v.tienda_id
  join public.productos p on p.id = d.producto_id
  where v.estado = 'confirmada' and v.confirmado_en >= p_desde and v.confirmado_en < p_hasta
    and d.precio_lista is not null and d.precio_lista <> d.precio_unitario
  group by t.id, t.nombre, p.codigo, p.nombre
  order by t.nombre, p.codigo;
end;
$$;

revoke execute on function
  public.puede_dar_descuentos(),
  public.aplicar_descuento(numeric, text, numeric),
  public.validar_descuento(text, numeric, numeric, text, numeric),
  public.lineas_con_precio(jsonb, uuid),
  public.guardar_descuento_tienda(uuid, uuid, text, numeric, text),
  public.precios_para_tienda(uuid),
  public.actualizar_usuario(uuid, text, text, boolean, boolean, boolean, boolean, text, boolean),
  public.reporte_descuentos(timestamptz, timestamptz)
from public, anon;
revoke execute on function public.lineas_con_precio(jsonb, uuid), public.validar_descuento(text, numeric, numeric, text, numeric)
from authenticated;
grant execute on function
  public.puede_dar_descuentos(),
  public.aplicar_descuento(numeric, text, numeric),
  public.guardar_descuento_tienda(uuid, uuid, text, numeric, text),
  public.precios_para_tienda(uuid),
  public.actualizar_usuario(uuid, text, text, boolean, boolean, boolean, boolean, text, boolean),
  public.reporte_descuentos(timestamptz, timestamptz)
to authenticated;
