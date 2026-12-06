import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { errorMiddleware } from '@packages/error-handler/error-middleware.js';
import { createWebSocketServer, disconnectChatProducer } from './websocket.js';
import { startConsumer, stopConsumer } from './chat-message.consumer.js';
import { chattingRouter } from './routes/chatting.route.js';

const app = express();
app.use(cors({ origin: [process.env.USER_UI_ORIGIN ?? 'http://localhost:3000', process.env.SELLER_UI_ORIGIN ?? 'http://localhost:3001'], credentials: true }));
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());
app.use('/api', chattingRouter);
app.get('/', (_req, res) => res.json({ service: 'chatting-service', status: 'ok' }));
app.get('/health-check', (_req, res) => res.json({ service: 'chatting-service', status: 'ok' }));
app.use(errorMiddleware);

const server = http.createServer(app);
const port = Number(process.env.CHATTING_SERVICE_PORT) || 6006;
const bootstrap = async () => {
  // The HTTP API must remain available while Kafka reconnects. Conversation
  // creation is an ordinary request and should not become a gateway 502 just
  // because the live-message transport is temporarily unavailable.
  server.listen(port, () => console.log(`Chatting service listening on http://localhost:${port}`));
  void createWebSocketServer(server).catch((error: unknown) =>
    console.error('Chat WebSocket server failed to start:', error)
  );
  void startConsumer().catch((error: unknown) => console.error('Chat consumer failed to start:', error));
};
void bootstrap();

const shutdown = () => {
  void stopConsumer()
    .catch((error: unknown) => console.error('Chat consumer shutdown failed:', error))
    .finally(() => void disconnectChatProducer().finally(() => server.close(() => process.exit(0))));
};
process.once('SIGTERM', shutdown); process.once('SIGINT', shutdown);
