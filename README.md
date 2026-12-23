# KajaPOS — Punto de Venta Multi-Empresa con Licencias Web

Aplicación web progresiva (PWA) instalable en **Android, iPhone y PC**, diseñada para publicar en **GitHub** y administrar múltiples negocios con bases de datos independientes, licencias revocables en tiempo real, inventario, créditos y abonos con pasarela de pagos, control de usuarios y **tickets personalizables con envío por WhatsApp**.

## Funciones principales

- **Estado de licencia en caja / gestión exclusiva en Admin:** Desde la caja el cliente solo consulta el tiempo restante, plan, cupos y clave de su licencia. Crear, renovar, cerrar o reactivar licencias (`KJ-XXXX-XXXX-XXXX`) vive exclusivamente en la página independiente `/admin.html`.
- **Bases de datos independientes por negocio:** Cada sucursal o cliente opera bajo su propia ruta aislada `/tenants/{tenantId}/...` en Firestore (productos, clientes, ventas, créditos, abonos, usuarios y configuración de tickets/pagos).
- **Tickets personalizados y envío por WhatsApp:** Configura nombre comercial, encabezado (dirección/RFC), teléfono de WhatsApp, saludo inicial, pie de garantía, ancho térmico (`58mm` / `80mm`), código de país y campos visibles. Incluye vista previa térmica en vivo, impresión directa (`@media print`), copia al portapapeles y enlace directo `https://wa.me/...` en ventas, historial y abonos.
- **Créditos y abonos con pasarela:** Planes semanales, quincenales o mensuales con enganche e interés opcional. Registra abonos en efectivo, terminal, Stripe (validación Luhn sandbox), Mercado Pago (liga de cobro) y SPEI. Envía comprobantes de abono y recordatorios de pago por WhatsApp.
- **Control de usuarios y roles:** `Administrador`, `Gerente` y `Cajero`, con PIN de caja y límite de cupos por licencia (`maxUsers`).
- **Instalable en Android, iPhone y PC (PWA):** Manifiesto web, service worker y botón de instalación integrado con guía para Safari en iOS.

## Página independiente de administrador (`admin.html`)

KajaPOS incluye una **segunda página web independiente** pensada exclusivamente para el administrador (`codemastermx20@gmail.com`), ideal para publicar en GitHub Pages:

- **URL local / servidor:** `/admin.html`
- **URL en GitHub Pages:** `https://TU_USUARIO.github.io/TU_REPOSITORIO/admin.html`
- **Funciones:**
  - Generación individual o por lote (hasta 10 claves `KJ-XXXX-XXXX-XXXX`) con envío directo por WhatsApp.
  - Monitoreo en tiempo real de licencias activas, por vencer (≤ 7 días), cerradas o vencidas e ingreso mensual estimado.
  - Inspector de uso de la base de datos aislada de cada cliente (productos, clientes, ventas, créditos, abonos y cupos de usuario).
  - Cierre remoto (`Cerrar`), reactivación (`Reactivar`), rotación de clave, renovación (`+30 d`, `+90 d`, `+1 año`) y exportación a CSV.

> En modo nube, `admin.html` valida estrictamente que la cuenta sea `codemastermx20@gmail.com` y comparte la misma base de datos de Firestore que la caja (`index.html`). Al cerrar una licencia desde `admin.html`, el POS del cliente se bloquea al instante.

## Catálogo público para clientes (`catalogo.html`) y Facebook

Cada negocio tiene un **catálogo público en línea** sin inicio de sesión para enviar por WhatsApp o publicar en Facebook:

- **URL por negocio:** `https://TU_USUARIO.github.io/TU_REPOSITORIO/catalogo.html?negocio=ID_DEL_NEGOCIO`
- **Funciones:** Fotos, búsqueda, filtros por categoría, disponibilidad en tiempo real, detalle de producto, bolsa de compras y **envío de pedido completo por WhatsApp**.
- **Privacidad:** En la nube se guarda una instantánea pública de solo lectura (`/publicCatalogs/{tenantId}`) **sin costos, sin clientes y sin llaves privadas**.
- **Reconocimiento en Facebook y WhatsApp:**
  - `index.html` y `catalogo.html` incluyen **Open Graph (`og:title`, `og:description`, `og:image`, `og:locale`)**, **Twitter Cards** y datos estructurados **Schema.org (JSON-LD)**.
  - Imágenes sociales dedicadas en `public/og-kajapos.jpg` y `public/og-catalogo.jpg` (`robots.txt` permite explícitamente `facebookexternalhit` y `Facebot` y bloquea `admin.html`).
  - Desde **Inventario → Compartir catálogo** puedes copiar el enlace, compartir directo en Facebook o WhatsApp y **descargar un CSV compatible con Meta Commerce Manager** para subir tu catálogo a Facebook e Instagram.
  - Después de publicar en GitHub Pages, valida la tarjeta en [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/).

## Publicar en GitHub y GitHub Pages

1. Usa el botón de GitHub en AI Studio para sincronizar este proyecto con tu repositorio.
2. Verifica que `firebase-applet-config.json` y `firestore.rules` estén configurados en tu proyecto de Firebase (y agrega el dominio `TU_USUARIO.github.io` en **Firebase Authentication → Dominios autorizados**).
3. En tu repositorio de GitHub ve a **Settings → Pages** y selecciona **Source: GitHub Actions**. El flujo `.github/workflows/deploy-pages.yml` publicará automáticamente:
   - `/` — Punto de venta (POS)
   - `/catalogo.html` — Catálogo público para clientes y Facebook
   - `/admin.html` — Consola privada de licencias para `codemastermx20@gmail.com`
4. Si prefieres compilar manualmente:

```bash
npm install
npm run build
```

## Pruebas unitarias

```bash
npx --yes tsx --test src/utils/posMath.test.ts
```

## Seguridad

- Nunca guardes llaves secretas de Stripe o Mercado Pago en el frontend (`PaymentSettings`). Solo llaves públicas (`pk_...`) o ligas de pago.
- Revisa y audita `firestore.rules` antes de compartir el sistema con múltiples clientes en producción.
