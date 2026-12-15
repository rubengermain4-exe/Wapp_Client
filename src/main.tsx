import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource-variable/figtree';
import './styles/global.css';
import './styles/settings-navigation.css';
import App from './app/App';
createRoot(document.getElementById('root')!).render(<HashRouter><App /></HashRouter>);
