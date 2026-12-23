/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * La copia del negocio (--mode negocio) nunca debe publicarse sin su base de datos
 * ni apuntando a la de práctica: si pasa, la compilación se detiene.
 */
function comprobarCopiaNegocio(): Plugin {
  return {
    name: 'comprobar-copia-negocio',
    apply: 'build',
    configResolved({ mode, envDir }) {
      if (mode !== 'negocio') return
      const carpeta = envDir || process.cwd()
      const negocio = loadEnv('negocio', carpeta)
      const practica = loadEnv('production', carpeta)
      if (!negocio.VITE_SUPABASE_URL || !negocio.VITE_SUPABASE_PUBLISHABLE_KEY) {
        throw new Error('Faltan la dirección y la clave pública de Supabase en .env.negocio.')
      }
      if (negocio.VITE_SUPABASE_URL === practica.VITE_SUPABASE_URL) {
        throw new Error('.env.negocio apunta a la base de datos de práctica.')
      }
    },
  }
}

export default defineConfig({
  plugins: [
    comprobarCopiaNegocio(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Distribución y Ventas',
        short_name: 'Distribución',
        description: 'Gestión de distribución, ventas, cobros y liquidaciones',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#101c33',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Solo se guardan los archivos de la app (pantallas, estilos, íconos).
        // Nunca se guardan respuestas con datos del negocio (Capa 1, 7.5).
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
