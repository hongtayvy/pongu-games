import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { RoomProvider } from './room';
import { Table } from './Table';
import './styles.css';

// ?table=CODE opens the read-only shared screen instead of a player seat.
const tableCode = new URLSearchParams(window.location.search).get('table')?.toUpperCase();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {tableCode ? (
      <Table code={tableCode} />
    ) : (
      <RoomProvider>
        <App />
      </RoomProvider>
    )}
  </StrictMode>,
);
