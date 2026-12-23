-- Máximo de pagos por venta al crédito (D-26): el negocio da como mucho 3 cuotas
-- (decisión del 23 de diciembre de 2026). Se puede seguir cambiando en Parámetros comerciales.
-- Solo cambia el valor inicial: si el administrador ya puso otro número, se respeta.
update public.configuracion
set valor = jsonb_build_object('max_pagos_por_venta', 3)
where clave = 'pagos' and valor = '{"max_pagos_por_venta": 4}'::jsonb;
