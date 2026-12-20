import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Bridge clean canonical URLs (e.g. /artikel/slug-berita, /kegiatan?id=keg-...) into HashRouter seamlessly
// while keeping server-side OG metadata intact for WhatsApp and social media crawlers.
if (typeof window !== 'undefined') {
  const { pathname, search, hash } = window.location;
  if (
    !hash &&
    (
      pathname === '/artikel' ||
      pathname.startsWith('/artikel/') ||
      pathname === '/kegiatan' ||
      pathname === '/pelatihan' ||
      pathname === '/daftar-pelatihan' ||
      pathname === '/e-majalah'
    )
  ) {
    const targetHash = `#${pathname}${search}`;
    window.history.replaceState(null, '', `/${targetHash}`);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
