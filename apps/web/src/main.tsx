import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';

// Prevent pinch-to-zoom on school portal app routes (skip non-passive touch listeners on marketing landing page for 100 Lighthouse scroll score)
if (typeof window !== 'undefined') {
  const host = (window.location.hostname || '').toLowerCase();
  const isMarketingRoot =
    (host === 'onecampusos.useoneid.com' ||
      host === 'www.onecampusos.useoneid.com' ||
      host === 'onecampusos.com' ||
      host === 'www.onecampusos.com') &&
    !window.location.search.includes('school=');

  if (!isMarketingRoot) {
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

    document.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    let lastTouchEnd = 0;
    document.addEventListener(
      'touchend',
      (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
          e.preventDefault();
        }
        lastTouchEnd = now;
      },
      { passive: false }
    );
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find root element');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
