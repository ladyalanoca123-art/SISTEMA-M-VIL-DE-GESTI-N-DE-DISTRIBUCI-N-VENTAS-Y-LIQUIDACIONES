# Sistema móvil de gestión de distribución, ventas y liquidaciones

PWA *mobile first* para Android. El diseño completo está en el documento **Capa 1: Análisis y diseño** (versión 6). Este repositorio avanza por capas, y cada capa se aprueba antes de empezar la siguiente.

## Estado actual: Capa 2, Fundaciones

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
npm run test:e2e    # Playwright en tamaño de celular (Pixel 7) y de computadora
npm run lint && npm run typecheck
```

Las pruebas de Playwright usan un Supabase simulado (`e2e/supabaseFalso.ts`) y nunca tocan datos reales. Para usar un Chrome ya instalado en vez del que descarga Playwright, define `PLAYWRIGHT_CHROMIUM_PATH`.

## Puesta en marcha (lo hace el administrador una sola vez)

Se usan dos proyectos de Supabase, uno de **pruebas** y otro de **producción**. El plan gratuito permite dos.

### 1. Supabase

1. Crea el proyecto en [supabase.com](https://supabase.com).
2. Aplica la migración: en **SQL Editor**, pega y ejecuta el contenido de `supabase/migrations/20261215000001_usuarios.sql`. También puedes usar `supabase db push` con la CLI de Supabase.
3. En **Authentication → Sign In / Providers**:
   - Desactiva **Allow new users to sign up**: solo el administrador crea cuentas.
   - Deja habilitado solo **Email** (correo y contraseña).
   - Pon como mínimo **8 caracteres** de contraseña.
4. En **Authentication → URL Configuration**:
   - **Site URL**: la dirección de la app, por ejemplo `https://tu-app.pages.dev`.
   - **Redirect URLs**: agrega `https://tu-app.pages.dev/nueva-contrasena` (y `http://localhost:5173/nueva-contrasena` para desarrollo).
5. Crea el primer administrador:
   - En **Authentication → Users → Add user**, crea la cuenta con correo y contraseña y copia su **UID**.
   - En **SQL Editor**, ejecuta lo siguiente con ese UID:

     ```sql
     insert into public.usuarios (id, nombre, rol) values ('UID-copiado', 'Nombre del jefe', 'administrador');
     ```

   Los operadores se crean igual, con `'operador'`. Desde la Capa 3 se gestionarán desde la app.
6. En **Project Settings → API Keys**, copia la **URL del proyecto** y la **clave pública** (*publishable* o *anon*).
   - **Nunca** uses la clave `service_role` ni la clave secreta en la app.

### 2. Cloudflare Pages (despliegue automático)

1. En Cloudflare: **Workers & Pages → Create → Pages → Connect to Git** y elige este repositorio.
2. Configuración de compilación:
   - Framework: **None** (o Vite)
   - Build command: `npm run build`
   - Output directory: `dist`
3. En **Environment variables**, para *Production* (y para *Preview* con el proyecto de pruebas), define:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_MINUTOS_INACTIVIDAD` (opcional)
   - `NODE_VERSION` = `22`
4. Desde ese momento, cada cambio que entre en `main` se publica solo, y cada pull request genera una vista previa.

Cloudflare Pages responde con `index.html` a cualquier ruta que no sea un archivo. Por eso las direcciones de la app, como `/tiendas`, funcionan al recargar. Las cabeceras de seguridad están en `public/_headers`.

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

- **D-14** (matriz de permisos): la tabla `usuarios` ya tiene los tres permisos individuales, desactivados por defecto. Qué ve cada rol se ajustará cuando se responda.
- **Tiempo de inactividad (RF-04)**: el valor de 30 minutos es técnico y provisional.
