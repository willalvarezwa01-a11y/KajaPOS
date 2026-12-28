import { registerSW } from 'virtual:pwa-register';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { CatalogApp } from './CatalogApp';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CatalogApp />
  </ErrorBoundary>
);

