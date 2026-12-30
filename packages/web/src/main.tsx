import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { connectToServer } from './connection/connection';
import { ConnectionProvider } from './connection/ConnectionProvider';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
  <StrictMode>
    <ConnectionProvider connection={connectToServer()}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ConnectionProvider>
  </StrictMode>,
);
