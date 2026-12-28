import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'tienda-icon.svg',
          'tienda-apple-touch-icon.png',
          'tienda-192x192.png',
          'tienda-512x512.png',
          'tienda-maskable-512x512.png',
          'admin-icon.svg',
          'admin-apple-touch-icon.png',
          'admin-192x192.png',
          'admin-512x512.png',
          'admin-maskable-512x512.png',
          'manifest-tienda.webmanifest',
          'manifest-admin.webmanifest',
          'sw-notifications.js',
        ],
        manifest: {
          id: './?app=vendedor',
          name: 'KajaPOS Negocio — Punto de Venta',
          short_name: 'KajaPOS',
          description: 'App de vendedor con punto de venta, ofertas, inventario, créditos y notificaciones reales de pedidos web.',
          theme_color: '#0F766E',
          background_color: '#F6F7F9',
          display: 'standalone',
          orientation: 'any',
          start_url: './?app=vendedor',
          scope: './',
          lang: 'es',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: './og-kajapos.jpg',
              sizes: '1200x675',
              type: 'image/jpeg',
              form_factor: 'wide',
              label: 'KajaPOS Negocio — Punto de venta, pedidos y créditos',
            },
          ],
        },
        workbox: {
          importScripts: ['./sw-notifications.js'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
          navigateFallbackDenylist: [
            /\/admin(\.html)?([/?#]|$)/,
            /\/catalogo(\.html)?([/?#]|$)/,
            /\/demo(\.html)?([/?#]|$)/,
            /\/apps(\.html)?([/?#]|$)/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Ensures catalogo.html and admin.html keep their own standalone manifests
      // instead of inheriting the root vendor POS manifest injected by vite-plugin-pwa.
      {
        name: 'kajapos-per-app-manifests',
        enforce: 'post',
        transformIndexHtml: {
          order: 'post',
          handler(html, ctx) {
            const fileName = path.basename((ctx.filename || '').split('?')[0]);
            if (
              fileName === 'catalogo.html' ||
              fileName === 'admin.html' ||
              fileName === 'apps.html' ||
              fileName === 'demo.html'
            ) {
              return html.replace(
                /<link\s+rel=["']manifest["']\s+href=["'](?:[^"']*\/)?manifest\.webmanifest["'][^>]*>/gi,
                ''
              );
            }
            return html;
          },
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          for (const target of ['catalogo.html', 'admin.html', 'apps.html', 'demo.html']) {
            const fullPath = path.join(distDir, target);
            if (fs.existsSync(fullPath)) {
              const raw = fs.readFileSync(fullPath, 'utf-8');
              const cleaned = raw.replace(
                /<link\s+rel=["']manifest["']\s+href=["'](?:[^"']*\/)?manifest\.webmanifest["'][^>]*>/gi,
                ''
              );
              if (cleaned !== raw) {
                fs.writeFileSync(fullPath, cleaned, 'utf-8');
              }
            }
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          admin: path.resolve(__dirname, 'admin.html'),
          catalogo: path.resolve(__dirname, 'catalogo.html'),
          demo: path.resolve(__dirname, 'demo.html'),
          apps: path.resolve(__dirname, 'apps.html'),
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
