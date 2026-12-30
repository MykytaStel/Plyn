import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/700.css';
import '@fontsource/literata/400.css';
import '@fontsource/literata/700.css';
import 'open-dyslexic/open-dyslexic-regular.css';
import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import { App } from './App';
import { AppErrorBoundary } from './features/errors/AppErrorBoundary';
import './styles/fonts.css';
import './styles/index.css';
import { registerAppServiceWorker } from './services/pwa/registerApp';
import { startSystemTextSize } from './services/screen/systemTextSize';
import { db } from './services/storage/db';
import { useSettingsStore } from './store/useSettingsStore';

// Apply the saved reading theme before the first paint, and start opening
// local storage without blocking the initial render.
useSettingsStore.getState().applyToDom();
void db.open().catch(() => {});
registerAppServiceWorker();
startSystemTextSize();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
