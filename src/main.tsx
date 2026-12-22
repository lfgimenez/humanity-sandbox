import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './ui/styles.css';
import { preloadLazyModules } from './ui/utils/lazyModules';
import { applyTheme, resolveInitialTheme } from './ui/theme/useTheme';

applyTheme(resolveInitialTheme());

// S1: depois da abertura, para não disputar rede com a primeira tela.
window.addEventListener('load', () => window.setTimeout(() => void preloadLazyModules(), 1500), { once: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary regionLabel="aplicação" fullScreen>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
