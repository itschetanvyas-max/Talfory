import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { createProvider } from './data';
import './styles/index.css';

const root = createRoot(document.getElementById('root')!);
createProvider()
  .then((provider) =>
    root.render(
      <StrictMode>
        <App provider={provider} />
      </StrictMode>,
    ),
  )
  .catch((e: unknown) => {
    // Configuration errors (e.g. malformed Supabase URL) are shown plainly rather than as a blank page.
    const el = document.createElement('pre');
    el.style.cssText = 'padding:24px;font:13px system-ui;white-space:pre-wrap';
    el.textContent = `The app could not start: ${e instanceof Error ? e.message : String(e)}`;
    document.getElementById('root')!.replaceChildren(el);
  });
