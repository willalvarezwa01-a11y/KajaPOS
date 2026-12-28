import { registerSW } from 'virtual:pwa-register';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CatalogApp } from './catalog/CatalogApp';
import { DemoVideoApp } from './demo/DemoVideoApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

registerSW({ immediate: true });

function RootRouter() {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    // Safety net: even if a cached service worker or server rewrite serves index.html
    // for /catalogo.html?... or /?catalogo=..., render the public storefront instead of the POS.
    if (
      path.startsWith('/catalogo') ||
      params.has('catalogo') ||
      (params.has('negocio') && !params.has('autostart'))
    ) {
      return (
        <ErrorBoundary>
          <CatalogApp />
        </ErrorBoundary>
      );
    }
    if (path.startsWith('/demo')) {
      return (
        <ErrorBoundary>
          <DemoVideoApp />
        </ErrorBoundary>
      );
    }
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(<RootRouter />);

