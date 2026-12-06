import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { gameInfos, type Session } from '@pongu/shared';
import { RoomManager, type Result } from './rooms';

const PORT = Number(process.env.PORT) || 4000;
const origins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',');

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200).end('ok');
  } else {
    res.writeHead(404).end();
  }
});
const io = new Server(httpServer, { cors: { origin: origins, methods: ['GET', 'POST'] } });
const rooms = new RoomManager();

type AckFn = (res: Result<object>) => void;
const ackOf = (a: unknown): AckFn => (typeof a === 'function' ? (a as AckFn) : () => {});

interface SocketData {
  code?: string;
  playerId?: string;
}

function broadcast(code: string) {
  const state = rooms.roomState(code);
  if (!state) return;
  io.to(code).emit('room', state);
  const views = rooms.views(code);
  if (!views) return;
  for (const s of io.sockets.sockets.values()) {
    const d = s.data as SocketData;
    if (d.code === code && d.playerId) s.emit('game-view', views.get(d.playerId) ?? null);
  }
}

function attach(socket: Socket, session: Session) {
  const d = socket.data as SocketData;
  d.code = session.code;
  d.playerId = session.playerId;
  void socket.join(session.code);
  socket.emit('games', gameInfos());
  broadcast(session.code);
}

io.on('connection', (socket) => {
  const d = socket.data as SocketData;

  socket.on('create-room', (payload, ack) => {
    const res = rooms.create(payload?.name);
    if (res.ok) attach(socket, res.session);
    ackOf(ack)(res);
  });

  // First join (name) or rejoin (token).
  socket.on('join-room', (payload, ack) => {
    const res = rooms.join(payload?.code, payload?.name, payload?.token);
    if (res.ok) attach(socket, res.session);
    ackOf(ack)(res);
  });

  // Reattach after a page reload or dropped connection, using only the stored token.
  socket.on('rejoin', (payload, ack) => {
    const found = rooms.authenticate(String(payload?.code ?? ''), String(payload?.token ?? ''));
    if (!found) return ackOf(ack)({ ok: false, error: 'Session expired.' });
    const res = rooms.join(found.room.code, '', payload.token);
    if (res.ok) attach(socket, res.session);
    ackOf(ack)(res);
  });

  // Identity comes from the socket, never from the payload.
  const guarded = (fn: (code: string, playerId: string, payload: any) => Result) => (payload: unknown, ack: unknown) => {
    if (!d.code || !d.playerId) return ackOf(ack)({ ok: false, error: 'Not in a room.' });
    const res = fn(d.code, d.playerId, payload);
    ackOf(ack)(res);
    if (res.ok) broadcast(d.code);
  };

  socket.on('select-game', guarded((c, p, x) => rooms.selectGame(c, p, String(x?.gameId), x?.options)));
  socket.on('start-game', guarded((c, p) => rooms.start(c, p)));
  socket.on('action', guarded((c, p, x) => rooms.action(c, p, x?.action)));
  socket.on('back-to-lobby', guarded((c, p) => rooms.backToLobby(c, p)));
  socket.on('leave-room', (_payload, ack) => {
    if (d.code && d.playerId) {
      const code = d.code;
      rooms.leave(code, d.playerId);
      void socket.leave(code);
      d.code = undefined;
      d.playerId = undefined;
      broadcast(code);
    }
    ackOf(ack)({ ok: true });
  });

  socket.on('disconnect', () => {
    if (d.code && d.playerId) {
      rooms.disconnect(d.code, d.playerId);
      broadcast(d.code);
    }
  });
});

setInterval(() => rooms.sweep(), 10 * 60 * 1000).unref();

httpServer.listen(PORT, () => console.log(`pongugames server on :${PORT}`));
