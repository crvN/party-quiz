import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { io } from 'socket.io-client';
import { App } from './App';
import { createConnection } from './connection/connection';
import { ConnectionProvider } from './connection/ConnectionProvider';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
  <StrictMode>
    <ConnectionProvider connection={createConnection(io())}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ConnectionProvider>
  </StrictMode>,
);
