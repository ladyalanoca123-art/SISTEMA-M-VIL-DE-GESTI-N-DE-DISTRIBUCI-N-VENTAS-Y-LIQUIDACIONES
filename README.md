# Sistema móvil de gestión de distribución, ventas y liquidaciones

PWA *mobile first* para Android. El diseño completo está en el documento **Capa 1: Análisis y diseño** (versión 6). Este repositorio avanza por capas, y cada capa se aprueba antes de empezar la siguiente.

El sistema es **genérico**: no tiene nombres de empresas, rubros, precios, unidades ni monedas fijas en el código. Todo eso lo carga el administrador desde la app.

## Estado actual: Capa 9, historial, respaldo y seguridad

| Incluye | Dónde |
|---|---|
| **Historial de movimientos** (solo administrador): quién hizo qué y cuándo, con filtros por fecha, usuario, tienda y tipo de operación, y el detalle de lo que cambió. Nadie lo puede editar ni borrar | `src/paginas/configuracion/Historial.tsx`, función `consultar_historial` |
| **Registro de inicios de sesión** desde el servidor con el gancho *Custom Access Token* de Supabase Auth: inicio con contraseña y acceso por recuperación; las renovaciones de sesión no cuentan. Sin contraseñas ni tokens. La app no puede escribir accesos | función `registrar_acceso` (ver Puesta en marcha, paso 8) |
| **Respaldo nocturno cifrado** hacia un almacenamiento privado (Cloudflare R2), con clave pública de age. Nunca va al repositorio | `.github/workflows/respaldo.yml`, `scripts/respaldo.sh`, `scripts/restaurar-respaldo.sh` |
| **Pantalla Respaldo** (solo administrador): fecha de la última copia nocturna, si el registro de accesos está activo y **descarga de una copia completa** con aviso de datos financieros (queda en el historial) | `src/paginas/configuracion/Respaldo.tsx`, función `exportar_datos` |
| **Consulta sin conexión**: se ven las listas guardadas en el celular (tiendas, productos, mercadería, documentos), solo del usuario que las descargó y por 24 horas. Costos, ganancias, liquidaciones, reportes, usuarios e historial nunca se guardan en disco. Sin conexión no se confirma nada | `src/lib/cacheConsultas.ts` |
| **Crédito por confianza**: además del administrador, quien tiene el permiso *Puede vender al crédito* marca o quita el crédito de una tienda, con motivo y en el historial. No hay intereses, plazos ni límites | `cambiar_credito_tienda` |
| **Devoluciones opcionales** (D-08): se activan o desactivan en Parámetros comerciales. Empiezan desactivadas; si están apagadas no aparecen en la app y la base de datos las rechaza | `devoluciones_activas`, `activar_devoluciones` |
| **Revisión de seguridad automática**: todas las tablas con RLS, nada accesible sin sesión, vistas con permisos de quien consulta, funciones privilegiadas con `search_path` vacío | `supabase/pruebas/90_seguridad.sql` |
| **Prueba de respaldo y restauración**: llena una base, la respalda cifrada, la restaura en otra y comprueba que los saldos son idénticos | `scripts/probar-respaldo.sh` |

El cierre por inactividad y el borrado de datos al cerrar sesión ya estaban desde la Capa 2. D-20: los gastos (gasolina, viáticos) no se registran en la app.

## Colores y modo oscuro

- **Montos** (`src/lib/montos.ts`): verde lo cobrado y la ganancia, dorado lo que falta cobrar. En cero no llevan color. El PDF y el Excel no cambian.
- **Etiqueta de cada tienda**: "Debe Bs …" o "Al día". Solo la ve quien puede ver deudas o registrar pagos.
- **Círculo con la inicial** (`src/componentes/CirculoTienda.tsx`): el color sale del identificador de la tienda, así que no cambia. Son 8 colores y pueden repetirse.
- **Modo oscuro** (Configuración → Apariencia): Claro, Oscuro o Como el celular. Empieza en Claro y se guarda en cada celular. Los colores se definen en `src/index.css`: usa `bg-superficie` y `bg-fondo` en vez de blanco y gris, y `bg-marca` o `bg-exito` para rellenos con texto blanco.

## Capa 8, Inicio, reportes y exportación

| Incluye | Dónde |
|---|---|
| **Inicio**: vendido al contado y al crédito de hoy y del mes, cobrado, pendiente de cobro, por pagar a la empresa y ganancia (estos dos solo el administrador); alertas (borradores, liquidaciones abiertas, ventas con saldo más antiguas); accesos rápidos; últimos 10 movimientos | `src/paginas/inicio/PanelInicio.tsx`, funciones `alertas_inicio`, `ultimos_movimientos` |
| **Reportes** con filtro de fechas (hoy, este mes, mes anterior o fechas elegidas): general; ventas al contado y al crédito con cobrado y pendiente; por tienda (con **Elegir tiendas** para sumar solo algunas; sin marcar ninguna suma todas); por producto; devoluciones | `src/paginas/reportes/`, funciones `reporte_general`, `reporte_por_tienda`, `reporte_por_producto`, `reporte_devoluciones` |
| **Reportes de crédito** (con permiso de ver deudas o registrar pagos): deudas por cliente y antigüedad (tramos de 30 días, solo para leer: no son vencimientos), clientes con pago parcial y al día, pagos por cliente y por venta | funciones `reporte_deudas_antiguedad`, `reporte_estado_clientes`, `reporte_pagos` |
| **Ganancias** (solo administrador): liquidada y estimada por proveedor, con la regla de cada proveedor; lo que no se puede estimar aparece aparte como *monto sin dato* | función `reporte_ganancias` |
| **Exportar PDF y Excel** de cualquier reporte; las librerías se cargan solo al exportar | `src/lib/exportar.ts` (jsPDF y write-excel-file) |
| Lo vendido y lo cobrado siempre en columnas separadas; cada función respeta los permisos de quien la llama | `supabase/migrations/20261222000001_reportes.sql` |

## Descuentos por cliente (precio negociado), entre la Capa 8 y la 9

- El precio de lista del producto no cambia. Al vender o distribuir, quien tiene permiso puede cambiar el precio de una línea con un descuento en monto por unidad o en porcentaje.
- Cada línea guarda el precio de lista y el precio final; la diferencia es el descuento. La base de datos vuelve a calcular el precio final y el total.
- Precio especial por tienda: en la ficha de la tienda se guarda un descuento por producto, que se aplica solo en las siguientes ventas y entregas a esa tienda. Al registrar se puede cambiar.
- Control: solo el administrador y los operadores con el permiso "Puede dar descuentos" (Configuración, Usuarios). El precio final debe ser mayor a cero y no puede quedar por debajo del costo de la empresa cuando ese costo está registrado. No hay un descuento máximo fijo: el sistema no inventa límites.
- Reporte "Descuentos por cliente" (solo administrador): lo vendido a precio de lista, lo cobrado y la diferencia, por tienda y producto.
- Las devoluciones se valoran al precio de lista.

## Capa 7, Liquidaciones y pagos a la empresa

| Incluye | Dónde |
|---|---|
| **Forma de liquidar de cada proveedor**, sin valores por defecto: cuándo se le debe (por lo vendido o por lo entregado) y cómo se calcula la ganancia (margen o porcentaje de comisión que escribe el administrador). D-06 y D-07 en consulta: se aplicó la opción recomendada, *se elige en cada proveedor* | Configuración → Proveedores, funciones `configurar_liquidacion_proveedor`, `proveedores_liquidacion` |
| **Calcular una liquidación** por proveedor y período: entran solo documentos confirmados del período, de productos de ese proveedor y que no estén en otra liquidación vigente. Nace **abierta** para revisarla | Reportes → Liquidaciones, función `generar_liquidacion` |
| Si un producto se vendió sin costo registrado y la ganancia es por margen, la app pide escribir ese costo antes de liquidar | error `SDV02` |
| **Cerrar** (los documentos quedan bloqueados) y **anular** con motivo (libera los documentos) | funciones `cerrar_liquidacion`, `anular_liquidacion` |
| **Pagos a la empresa** de liquidaciones cerradas, nunca más que el saldo; anulación con motivo | funciones `registrar_pago_empresa`, `anular_pago_empresa` |
| **Por pagar a cada empresa** y **PDF de la liquidación** | vista `por_pagar_empresa`, `src/lib/pdfLiquidacion.ts` |
| La base, el tipo de ganancia y el porcentaje se copian en cada liquidación: cambiarlos después no altera las anteriores (RF-45) | tabla `liquidaciones` |
| Un mismo documento no entra en dos liquidaciones vigentes (RF-31); una venta o distribución incluida en una liquidación vigente (abierta o cerrada) no se anula | índice `detalle_liquidacion_origen_unico`, trigger `bloquear_anulacion_liquidada` |
| Solo el administrador ve liquidaciones, costos, ganancias y la forma de ganancia de cada proveedor | políticas de `liquidaciones`, `detalle_liquidacion`, `pagos_empresa` |

Pendientes que no se inventaron: **D-22** (la liquidación *por lo cobrado* espera saber cómo se reparte un pago parcial entre productos), **D-08** (devoluciones aceptadas por la empresa), **D-11** (no hay período fijo: se elige cada vez), **D-20** (gastos: no se registran en la app), **D-24** (deudas que nunca se pagan: las resuelve el jefe fuera del sistema). *Por lo recibido* no aplica porque la mercadería va directo a las tiendas (D-03).

## Capa 6, Pagos en cuotas, saldos y deudas

| Incluye | Dónde |
|---|---|
| **Pagos de una venta al crédito**: monto, medio de pago y referencia; nunca más que el saldo y con 2 decimales como máximo | `src/paginas/ventas/Pagos.tsx`, función `registrar_pago` |
| **Máximo de pagos por venta** configurable por el administrador (empieza en 3, el máximo de cuotas que da el negocio; puede ser *sin límite*). Los pagos anulados no cuentan (D-26) | Configuración → Parámetros comerciales, funciones `max_pagos_por_venta`, `guardar_max_pagos` |
| **Resumen después de cada pago** con importe original, pagado antes, este pago, total pagado, saldo y estado (RF-52), más **comprobante PDF** para compartir | `src/lib/pdfPago.ts` |
| **Historial de pagos** de la venta numerado (Pago n.º 1, 2…) y **anulación** solo del administrador, con motivo | vista `pagos_venta`, función `anular_pago` |
| **Deuda por tienda**: saldo total, ventas con saldo y últimos pagos en la ficha; deuda en la lista de tiendas | vista `deudas_tiendas` |
| Pestaña **Cobros** en Ventas | `ListaCobros` |
| Solo ven pagos y deudas el administrador y los operadores con permiso de *ver deudas* o *registrar pagos* | función `puede_ver_pagos`, políticas de `cobros` y `aplicacion_cobro` |

Pendientes que no se inventaron: **D-22** (cómo se reparte un pago al crédito entre los productos de la venta: se define con las comisiones de la Capa 7; por ahora el pago queda sin reparto), **D-10** (un pago corresponde a una sola venta) y **D-12** (no se acepta pagar de más). No hay intereses, recargos, vencimientos ni límites de crédito.

## Capa 5, Ventas y devoluciones

| Incluye | Dónde |
|---|---|
| **Forma de pago de cada tienda** (D-01): no se pregunta al crearla. Paga cada entrega (`firme`) y el contado o crédito se elige al distribuir. *Paga solo lo que vende* (`consignacion`) es opcional: se activa en Parámetros comerciales y empieza apagada. Las tiendas que ya estaban en consignación siguen igual hasta que el administrador las cambie | `tiendas.modalidad`, formulario de tienda, clave `consignacion` de `configuracion` |
| **Ventas** en tiendas en consignación: se anota lo vendido o se cuenta lo que queda (D-09 abierta: se permiten las dos formas) | `src/paginas/ventas/FormularioVenta.tsx`, función `registrar_venta` |
| **Venta al contado** = venta + cobro + aplicación + reparto por producto en una sola operación; saldo 0 y estado Pagado | función interna `crear_venta_interna` |
| **Venta al crédito** solo a tiendas autorizadas y por usuarios con permiso; saldo = total, estado Pendiente; sin intereses ni vencimientos (D-28) | vista `ventas_estado_pago` |
| **Venta en firme**: al confirmar la distribución se elige contado o crédito y la venta nace en la misma operación (RF-49) | función `guardar_distribucion` |
| **Devoluciones** con motivo en tiendas en consignación; no se devuelve más de lo que la tienda tiene | función `registrar_devolucion` |
| **Anulaciones** solo del administrador, con motivo: una venta al contado se anula junto con su cobro; anular una distribución en firme anula su venta | funciones `anular_venta`, `anular_devolucion`, `anular_distribucion` |
| Ficha de tienda con **entregado, vendido, devuelto y en poder** por producto | vista `mercaderia_en_poder` |

Pendientes que no se inventaron: **D-25** (devoluciones en tiendas que deben todo: por ahora no se registran), **D-08** (destino de lo devuelto), **D-27** (se mantiene que el contado exige el pago completo).

## Capa 4, Distribuciones

| Incluye | Dónde |
|---|---|
| **Nueva distribución en 3 pasos**: tienda, productos (buscador, botones + y −, cantidades con coma decimal) y resumen con la tienda en grande | `src/paginas/ventas/FormularioDistribucion.tsx` |
| **Cantidad × Precio = Subtotal** y total siempre visible; la base de datos vuelve a calcular todo y, si un precio cambió, avisa antes de confirmar | función `guardar_distribucion` |
| Precio y costo **congelados** en cada línea: un cambio de precio posterior no altera lo entregado | `detalle_distribucion` |
| **Borrador, confirmar y anular**: el borrador no cuenta; lo confirmado no se edita; solo el administrador anula, con motivo | `DetalleDistribucion.tsx`, funciones `descartar_borrador_distribucion` y `anular_distribucion` |
| **Sin duplicados**: clave de operación creada al abrir el formulario; reenviar no registra dos veces | `clave_operacion` (única) |
| **Kardex** inmutable y **mercadería en poder de cada tienda**, visible en su ficha con el botón Distribuir | `movimientos_inventario`, vista `mercaderia_en_poder` |
| **Comprobante PDF de entrega** para compartir por WhatsApp (solo distribuciones confirmadas) | `src/lib/pdfDistribucion.ts` |
| Pestaña **Ventas** con la lista de distribuciones, buscador y filtro por estado | `src/paginas/ventas/Ventas.tsx` |

Según D-03, la mercadería va directo a las tiendas: no hay recepciones ni stock propio. Si una distribución genera además una venta (D-01) se resuelve en la Capa 5.

## Capa 3, Catálogos

| Incluye | Dónde |
|---|---|
| **Tiendas** (clientes): nombre libre o apodo, responsable, celular, dirección y notas (la columna `zona` se conserva sin uso); buscador sin importar tildes ni mayúsculas; activar o desactivar sin borrar | `src/paginas/tiendas/` |
| Autorizar o retirar crédito a una tienda, con motivo obligatorio (solo administrador). No fija montos, plazos ni intereses | `FichaTienda.tsx`, función `cambiar_credito_tienda` |
| **Productos**: código, código de barras opcional, descripción, unidad (texto libre), categoría opcional; buscador por código, código de barras o nombre | `src/paginas/productos/` |
| **Precios con historial**: el precio de venta y el costo opcional se cambian con fecha de inicio y motivo; nunca se sobrescribe un precio anterior; el operador no ve el costo | `DetalleProducto.tsx`, funciones `crear_producto`, `cambiar_precio`, `precio_vigente` |
| **Proveedores**: uno o varios; con uno solo, el selector se oculta (RF-42) | `src/paginas/configuracion/Proveedores.tsx` |
| **Usuarios y permisos**: dar de alta en la app las cuentas creadas en Supabase, cambiar rol, permisos y estado con motivo; nadie puede quitarse a sí mismo el rol ni dejar el sistema sin administrador | `src/paginas/configuracion/Usuarios.tsx` |
| **Datos del negocio**: nombre, identificación fiscal, teléfono, dirección y símbolo de moneda; medios de pago y motivos de devolución editables | `src/paginas/configuracion/Negocio.tsx` |
| **Historial de cambios** inmutable de todos los catálogos y usuarios (quién, cuándo, antes, después, motivo) | `supabase/migrations/20261217000001_auditoria.sql` |
| Seguridad por filas: todos los usuarios activos leen los catálogos; solo el administrador los modifica; nada se borra | `supabase/migrations/20261217000002_catalogos.sql` |

El único dato inicial es el medio de pago "Efectivo", que el administrador puede desactivar.

## Capa 2, Fundaciones

| Incluye | Dónde |
|---|---|
| Proyecto React + TypeScript + Vite, Tailwind | `src/` |
| PWA instalable: manifiesto, íconos y service worker que solo guarda los archivos de la app, nunca datos del negocio | `vite.config.ts`, `public/` |
| Inicio y cierre de sesión con correo y contraseña (RF-01) | `src/auth/`, `src/paginas/Ingresar.tsx` |
| Recuperación de contraseña por correo (RF-02) | `src/paginas/RecuperarContrasena.tsx`, `NuevaContrasena.tsx` |
| Cierre por inactividad (RF-04), configurable con `VITE_MINUTOS_INACTIVIDAD` (30 minutos por defecto, valor provisional) | `src/auth/AuthProvider.tsx` |
| Borrado de datos locales al cerrar sesión, por inactividad, al cambiar de usuario o si el usuario está desactivado (RF-44) | `src/lib/datosLocales.ts` |
| Al reconectar: renovación de la sesión y nueva lectura de estado, rol y permisos antes de permitir operar (7.5) | `src/auth/AuthProvider.tsx` |
| Rutas protegidas; pantallas de administrador bloqueadas para el operador | `src/rutas/` |
| 5 pestañas (Inicio, Ventas, Tiendas, Reportes, Configuración) con barra inferior; menú lateral en pantallas grandes | `src/componentes/Layout.tsx` |
| Primera migración: tabla `usuarios` con rol, estado y permisos individuales, con seguridad por filas (RLS) | `supabase/migrations/` |
| Integración continua: lint, tipos, pruebas unitarias, pruebas SQL y Playwright | `.github/workflows/ci.yml` |

Las pantallas de las pestañas están vacías a propósito: se completan en las capas siguientes.

## Pruebas

```bash
npm ci
npm test            # pruebas unitarias (Vitest)
npm run test:sql    # migraciones y políticas de seguridad en un PostgreSQL temporal (necesita PostgreSQL 15+ instalado)
npm run test:respaldo  # respaldo cifrado y restauración con los mismos saldos (necesita PostgreSQL y age)
npm run test:e2e    # Playwright en tamaño de celular (Pixel 7) y de computadora
npm run lint && npm run typecheck
```

Las pruebas de Playwright usan un Supabase simulado (`e2e/supabaseFalso.ts`) y nunca tocan datos reales. Para usar un Chrome ya instalado en vez del que descarga Playwright, define `PLAYWRIGHT_CHROMIUM_PATH`.

## Puesta en marcha (lo hace el administrador una sola vez)

Se usan dos proyectos de Supabase, uno de **pruebas** y otro de **producción**. El plan gratuito permite dos.

### 1. Supabase

1. Crea el proyecto en [supabase.com](https://supabase.com).
2. Aplica las migraciones **en orden de nombre**: en **SQL Editor**, pega y ejecuta el contenido de cada archivo de `supabase/migrations/` (primero `20261215000001_usuarios.sql`, luego `20261217000001_auditoria.sql`, `20261217000002_catalogos.sql`, `20261218000001_distribuciones.sql`, `20261219000001_ventas.sql`, `20261220000001_pagos.sql`, `20261221000001_liquidaciones.sql`, `20261222000001_reportes.sql`, `20261223000001_descuentos.sql`, `20261224000001_historial_respaldo.sql` y `20261225000001_max_pagos.sql`). También puedes usar `supabase db push` con la CLI de Supabase.
3. En **Authentication → Sign In / Providers**:
   - Desactiva **Allow new users to sign up**: solo el administrador crea cuentas.
   - Deja habilitado solo **Email** (correo y contraseña).
   - Pon como mínimo **8 caracteres** de contraseña.
4. En **Authentication → URL Configuration**:
   - **Site URL**: la dirección de la app, por ejemplo `https://distribucion-ventas.TU-CUENTA.workers.dev`.
   - **Redirect URLs**: agrega `https://distribucion-ventas.TU-CUENTA.workers.dev/nueva-contrasena` (y `http://localhost:5173/nueva-contrasena` para desarrollo).
5. Crea el primer administrador:
   - En **Authentication → Users → Add user**, crea la cuenta con correo y contraseña y copia su **UID**.
   - En **SQL Editor**, ejecuta lo siguiente con ese UID:

     ```sql
     insert into public.usuarios (id, nombre, rol) values ('UID-copiado', 'Nombre del jefe', 'administrador');
     ```

   Este paso por SQL solo se hace para el **primer** administrador.
6. Para cada usuario nuevo después:
   - En **Authentication → Users → Add user** (o **Invite user**), crea la cuenta con su correo.
   - En la app, el administrador entra a **Configuración → Usuarios y permisos → Cuentas por dar de alta**, le pone nombre y rol.
   - Así la app nunca necesita la clave secreta de Supabase.
7. En **Project Settings → API Keys**, copia la **URL del proyecto** y la **clave pública** (*publishable* o *anon*).
   - **Nunca** uses la clave `service_role` ni la clave secreta en la app.

8. Activa el **registro de inicios de sesión**: en **Authentication → Hooks**, agrega el gancho **Customize Access Token (JWT) Claims**, tipo **Postgres**, esquema `public`, función `registrar_acceso`, y actívalo. Después de entrar una vez, en la app **Configuración → Respaldo** debe decir *Activo*.

### Respaldo nocturno (Cloudflare R2, gratis hasta 10 GB)

1. Crea la clave de cifrado en **tu computadora** (no en la nube) con [age](https://github.com/FiloSottile/age): `age-keygen -o clave-respaldo.txt`.
   - El archivo `clave-respaldo.txt` es la **clave privada**: guárdala en tu gestor de contraseñas y en una copia impresa. Sin ella nadie puede abrir los respaldos, ni siquiera tú.
   - La línea `# public key: age1...` es la **clave pública**: esa es la que se usa para cifrar.
2. En Cloudflare, crea un depósito **R2 privado** (por ejemplo `respaldos-negocio`) y un **token de API de R2** con permiso de lectura y escritura **solo sobre ese depósito**.
3. En el depósito, agrega dos reglas de ciclo de vida (*Object lifecycle rules*): borrar los objetos con prefijo `diarias/` a los **30 días** y los de `mensuales/` a los **365 días**.
4. En GitHub, **Settings → Secrets and variables → Actions**, crea estos secretos:
   - `RESPALDO_DB_URL`: en Supabase, **Connect → Session pooler**, la cadena de conexión con la contraseña de la base.
   - `RESPALDO_CLAVE_PUBLICA`: la clave pública `age1...`.
   - `R2_CUENTA_ID`, `R2_CLAVE_ID`, `R2_CLAVE_SECRETA`, `R2_DEPOSITO`: los datos del token y del depósito.
5. En **Actions → Respaldo nocturno → Run workflow**, ejecútalo una vez a mano. En la app, **Configuración → Respaldo** debe mostrar la fecha de la copia.

La tarea corre cada día a las 07:00 UTC. Mientras falte algún secreto, avisa y no hace nada.

**Prueba de restauración (una vez al mes, con el administrador presente):**
1. Descarga de R2 la copia más reciente.
2. En el proyecto **de pruebas** de Supabase, con las migraciones aplicadas, ejecuta:
   `CONFIRMO_BORRAR_DESTINO=si scripts/restaurar-respaldo.sh respaldo-....sql.gz.age clave-respaldo.txt "cadena-de-conexión-del-proyecto-de-pruebas"`
3. Compara la huella de saldos en las dos bases: `psql "cadena" -At -f scripts/huella-saldos.sql`. Deben dar el mismo valor.

Nunca restaures sobre producción sin revisarlo antes: el script borra los datos de la base de destino.

### 2. Cloudflare (despliegue automático)

La configuración está en `wrangler.jsonc` y `.node-version`.

1. En Cloudflare: **Workers & Pages → Create application → GitHub** y elige este repositorio.
2. Configuración:
   - Nombre: `distribucion-ventas` (debe ser igual al `name` de `wrangler.jsonc`)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
3. La dirección de Supabase y la clave pública están en `.env.production`; no hace falta definir variables en Cloudflare. Ahí solo van valores públicos, nunca claves secretas.
4. Desde ese momento, cada cambio que entre en `main` se publica solo.

#### Dos copias: práctica y negocio

El mismo código de `main` se publica en dos copias separadas. No comparten datos ni usuarios.

| | Práctica | Negocio (datos reales) |
|---|---|---|
| Worker y dirección | `distribucion-ventas` | `distribucion-negocio` |
| Valores de Supabase | `.env.production` | `.env.negocio` |
| Build command | `npm run build` | `npm run build:negocio` |
| Deploy command | `npx wrangler deploy` | `npx wrangler deploy --env negocio` |

- En el Worker `distribucion-negocio`, desactiva las compilaciones de otras ramas (*non-production branch builds*): un cambio en revisión no debe usar los datos reales.
- La compilación del negocio se detiene si falta `.env.negocio` o si apunta a la base de práctica.
- Cada cambio de `main` llega a las dos copias. Si trae una **migración nueva**, aplícala en los **dos** proyectos de Supabase antes de unirlo.
- El respaldo nocturno guarda una sola base: `RESPALDO_DB_URL` debe ser la del **negocio**.

Las direcciones de la app, como `/tiendas`, funcionan al recargar (`not_found_handling`). Las cabeceras de seguridad están en `public/_headers`.

### 3. Instalar en el celular

Abre la dirección de la app en **Chrome para Android** y usa **Menú → Instalar aplicación** (o **Agregar a la pantalla principal**).

## Desarrollo local

```bash
cp .env.example .env.local   # completa con el proyecto de PRUEBAS
npm ci
npm run dev
```

`.env.local` no se sube al repositorio. No se guardan claves privadas, respaldos ni datos financieros en el código.

## Decisiones pendientes que afectan a esta capa

- **D-14** (matriz de permisos): la tabla `usuarios` ya tiene los tres permisos individuales, desactivados por defecto. Qué ve cada rol se ajustará cuando se responda. Por ahora, el operador ve tiendas y productos con su precio de venta, pero no el costo ni el historial de cambios.
- **Proveedores**: el sistema admite uno o varios.
- **Unidades**: texto libre por producto (por ejemplo PZA, CAJA, KG), sin lista fija.
- **Tiempo de inactividad (RF-04)**: el valor de 30 minutos es técnico y provisional.
