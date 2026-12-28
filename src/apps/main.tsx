import { createRoot } from 'react-dom/client';
import '../index.css';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AppsHub } from './AppsHub';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AppsHub />
  </ErrorBoundary>
);
