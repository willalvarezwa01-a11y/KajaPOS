import { createRoot } from 'react-dom/client';
import '../index.css';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DemoVideoApp } from './DemoVideoApp';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <DemoVideoApp />
  </ErrorBoundary>
);
