import '@fontsource-variable/geist';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { loadSettings } from './lib/settings';

// In production the app lives in a sub-folder on GitHub Pages (/POSEMATCH/),
// so routes like /POSEMATCH/camera must be matched with that prefix stripped.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

// Load saved preferences (theme, sound, haptics) before the first paint so a
// light-theme user never sees a dark flash. loadSettings() never rejects.
void loadSettings().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter basename={basename}>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
});
