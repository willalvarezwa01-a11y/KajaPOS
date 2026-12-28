# KajaPOS — Empaquetar 3 APK Android Independientes

El ecosistema web está dividido en **3 aplicaciones independientes** conectadas en tiempo real a la misma base de datos en la nube (Firestore), cada una con su propio `manifest`, iconos, nombre, enlace profundo y notificaciones del sistema:

| App | Rol | URL de arranque | ID Android sugerido | Manifiesto PWA |
| :--- | :--- | :--- | :--- | :--- |
| **KajaPOS Negocio** | Vendedor / Caja / Envíos | `https://TU_DOMINIO/?app=vendedor` | `com.kajapos.vendedor` | `/manifest.webmanifest` |
| **KajaPOS Tienda** | Clientes / Catálogo / Compras | `https://TU_DOMINIO/catalogo.html` | `com.kajapos.tienda` | `/manifest-tienda.webmanifest` |
| **KajaPOS Admin** | Solo tú (Control de Licencias) | `https://TU_DOMINIO/admin.html` | `com.kajapos.admin` | `/manifest-admin.webmanifest` |

---

## Opción 1: Instalación inmediata WebAPK en Android / iPhone (sin compilar)

1. Abre la URL de cada app en **Google Chrome (Android)** o visita `/apps.html` (`/apps.html?modo=admin` para incluir tu app Admin).
2. Toca **Instalar App** o el menú `⋮ -> Instalar aplicación`.
3. Android creará **3 apps independientes** en la pantalla de inicio con sus iconos propios y notificaciones del sistema mediante Service Worker (`sw-notifications.js`).

---

## Opción 2: Generar 3 archivos `.apk` firmados (PWABuilder o Bubblewrap TWA)

Con Node.js + Java/Android SDK en tu equipo puedes empaquetar cada URL en su `.apk` oficial usando **Bubblewrap**:

```bash
npm i -g @bubblewrap/cli

# 1. APK del Vendedor (KajaPOS Negocio)
mkdir apk-vendedor && cd apk-vendedor
bubblewrap init --manifest="https://TU_DOMINIO/manifest.webmanifest"
bubblewrap build

# 2. APK del Cliente (KajaPOS Tienda)
mkdir ../apk-tienda && cd ../apk-tienda
bubblewrap init --manifest="https://TU_DOMINIO/manifest-tienda.webmanifest"
bubblewrap build

# 3. APK Solo para ti (KajaPOS Admin Licencias)
mkdir ../apk-admin && cd ../apk-admin
bubblewrap init --manifest="https://TU_DOMINIO/manifest-admin.webmanifest"
bubblewrap build
```

Cuando Bubblewrap pregunte el **Application ID**, asigna:
- `com.kajapos.vendedor`
- `com.kajapos.tienda`
- `com.kajapos.admin`

De esta forma las 3 aplicaciones pueden coexistir instaladas en un mismo teléfono o enviarse por separado sin conflicto.
