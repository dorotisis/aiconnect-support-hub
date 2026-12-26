import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import { App } from './ui/App';
import './ui/app.css';

createRoot(document.getElementById('root')!).render(<App />);
