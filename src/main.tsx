import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { start } from './data/store';
import './styles.css';

// Refuse to run inside another site's frame (GitHub Pages can't send frame-ancestors headers).
if (window.top !== window.self) {
  document.body.textContent = 'This board cannot be shown inside another page.';
} else {
  start();
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}
