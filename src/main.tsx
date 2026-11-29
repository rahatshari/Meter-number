import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Dismiss startup splash immediately on first painted frame so customers appear with zero delay
requestAnimationFrame(() => {
  const splash = document.getElementById('app-splash-screen');
  if (splash) {
    splash.remove();
  }
});
