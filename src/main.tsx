import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Telefona/bilgisayara uygulama olarak kurulabilmesi ve internet yokken açılabilmesi için.
// Geliştirme sırasında (npm run dev) eski dosyaların önbellekten gelmemesi için kapalı.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker kaydedilemedi:', e));
  });
}
