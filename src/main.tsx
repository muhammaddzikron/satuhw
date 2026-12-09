import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Bridge clean canonical URLs (e.g. /artikel/slug-berita) into HashRouter seamlessly
// while keeping server-side OG metadata intact for social crawlers.
if (typeof window !== 'undefined') {
  const { pathname, search, hash } = window.location;
  if (!hash && (pathname === '/artikel' || pathname.startsWith('/artikel/'))) {
    const targetHash = `#${pathname}${search}`;
    window.history.replaceState(null, '', `/${targetHash}`);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
