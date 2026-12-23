import { createRoot } from 'react-dom/client';
import '../index.css';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { CatalogApp } from './CatalogApp';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CatalogApp />
  </ErrorBoundary>
);
