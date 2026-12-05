import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { WebSocketServer, type WebSocket } from 'ws';
import prisma from '@packages/libs/prisma/index.js';
import redis from '@packages/libs/redis/index.js';
import { verifyAdminToken } from '@packages/libs/auth/verifyAdminToken.js';
import { clients } from './logger-clients.js';
import { consumeKafkaMessages } from './logger-consumer.js';

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.get('/', (_req, res) => res.json({ service: 'logger-service', status: 'ok' }));
app.get('/health-check', (_req, res) => res.json({ service: 'logger-service', status: 'ok' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const getToken = (request: http.IncomingMessage) => {
  const cookie = request.headers.cookie?.match(/(?:^|;\s*)accessToken=([^;]+)/)?.[1];
  const auth = request.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return cookie ? decodeURIComponent(cookie) : auth;
};
const authenticateAdmin = async (request: http.IncomingMessage) => {
  const token = getToken(request);
  if (!token) return false;
  try {
    const claims = verifyAdminToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    const active = await redis.get(`admin_refresh_session:${claims.jti}`);
    if (active !== claims.id) return false;
    const admin = await prisma.users.findUnique({ where: { id: claims.id }, select: { role: true, sessionVersion: true } });
    return Boolean(admin && admin.role === 'admin' && admin.sessionVersion === claims.sessionVersion);
  } catch { return false; }
};
server.on('upgrade', async (request, socket, head) => {
  if (!request.url?.startsWith('/ws') || !(await authenticateAdmin(request))) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (client) => wss.emit('connection', client, request));
});
wss.on('connection', (client: WebSocket) => {
  clients.add(client);
  console.log('New logger client connected');
  client.on('close', () => { clients.delete(client); console.log('Logger client disconnected'); });
});
const port = Number(process.env.LOGGER_SERVICE_PORT || process.env.PORT) || 6008;
server.listen(port, () => console.log(`Logger service listening on port ${port}`));
void consumeKafkaMessages().catch((error) => console.error('Logger Kafka consumer stopped:', error));
