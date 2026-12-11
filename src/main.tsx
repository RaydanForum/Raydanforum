import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { oldHostRedirectTarget } from './lib/site';

// Served from the old domain (e.g. *.bolt.host)? Send the visitor to the same
// page on the official domain instead of showing an outdated copy.
const redirectTarget = oldHostRedirectTarget(window.location);

if (redirectTarget) {
  window.location.replace(redirectTarget);
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
