import type { IncomingMessage as HttpIncomingMessage, Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { Producer } from 'kafkajs';
import prisma from '@packages/libs/prisma/index.js';
import redis from '@packages/libs/redis/index.js';
import { clearUnseenCount, getUnseenCount, incrementUnseenCount } from '@packages/libs/redis/message.redis.js';
import { verifySellerToken } from '@packages/libs/auth/verifySellerToken.js';
import { verifyUserToken } from '@packages/libs/auth/verifyUserToken.js';
import { createKafkaClient } from '@packages/utils/kafka/index.js';
import type { ChatMessagePayload, IncomingMessage, SenderType, WsEvent } from '@packages/utils/chat/types.js';

const MAX_MESSAGE_LENGTH = 4_000;
const connectedUsers = new Map<string, WebSocket>();
let producer: Producer | null = null;
let producerConnected = false;

const useLocalPersistenceFallback = process.env.NODE_ENV !== 'production';

const getProducer = () => {
  if (!producer) producer = createKafkaClient().producer();
  return producer;
};

const cookieValue = (request: HttpIncomingMessage, name: string) => {
  const cookies = request.headers.cookie?.split(';').map((value) => value.trim()) ?? [];
  return cookies.find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
};

const authenticate = async (request: HttpIncomingMessage): Promise<{ id: string; role: SenderType } | null> => {
  const token = cookieValue(request, 'accessToken') ?? cookieValue(request, 'seller-access-token') ?? /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
  if (!token) return null;
  try {
    const seller = verifySellerToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    if (await redis.get(`seller_refresh_session:${seller.jti}`) !== seller.id) return null;
    return { id: seller.id, role: 'seller' };
  } catch { /* attempt user authentication below */ }
  try {
    const user = verifyUserToken(token, process.env.ACCESS_TOKEN_SECRET, 'access');
    if (await redis.get(`user_refresh_session:${user.jti}`) !== user.id) return null;
    return { id: user.id, role: 'user' };
  } catch { return null; }
};

const socketKey = (type: SenderType, id: string) => `${type}_${id}`;
const presenceKey = (type: SenderType, id: string) => `online:${type}:${id}`;
const send = (socket: WebSocket | undefined, event: WsEvent) => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
};

export async function createWebSocketServer(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (request, socket, head) => {
    const auth = await authenticate(request);
    if (!auth) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request, auth));
  });

  wss.on('connection', (ws: WebSocket, _request: HttpIncomingMessage, auth: { id: string; role: SenderType }) => {
    const registeredUserId = socketKey(auth.role, auth.id);
    const onlineKey = presenceKey(auth.role, auth.id);
    connectedUsers.set(registeredUserId, ws);
    void redis.setex(onlineKey, 300, '1');
    const refreshPresence = setInterval(() => void redis.setex(onlineKey, 300, '1'), 60_000);
    refreshPresence.unref();

    ws.on('message', async (raw) => {
      try {
        const text = raw.toString();
        // A plain `user_<id>` fallback is deliberately ignored; the upgrade cookie is authoritative.
        if (!text.trim().startsWith('{')) return;
        const data = JSON.parse(text) as Partial<IncomingMessage>;
        if (data.type === 'MARK_AS_SEEN' && typeof data.conversationId === 'string') {
          await clearUnseenCount(auth.role, auth.id, data.conversationId);
          return;
        }
        if (typeof data.toUserId !== 'string' || typeof data.messageBody !== 'string' || typeof data.conversationId !== 'string' ||
          data.messageBody.trim().length === 0 || data.messageBody.length > MAX_MESSAGE_LENGTH ||
          (typeof data.fromUserId === 'string' && data.fromUserId !== auth.id)) return;

        const receiverType: SenderType = auth.role === 'user' ? 'seller' : 'user';
        const conversation = await prisma.conversationGroup.findFirst({
          where: { id: data.conversationId, participantIds: { hasEvery: [auth.id, data.toUserId] } },
          select: { id: true },
        });
        if (!conversation) return;

        const payload: ChatMessagePayload = {
          conversationId: data.conversationId,
          senderId: auth.id,
          senderType: auth.role,
          content: data.messageBody.trim(),
          createdAt: new Date().toISOString(),
        };
        if (producerConnected) {
          await getProducer().send({ topic: process.env.KAFKA_CHAT_TOPIC?.trim() || 'chat.new_message', messages: [{ key: payload.conversationId, value: JSON.stringify(payload) }] });
        } else if (useLocalPersistenceFallback) {
          await prisma.$transaction([
            prisma.message.create({ data: { ...payload, createdAt: new Date(payload.createdAt) } }),
            prisma.conversationGroup.update({ where: { id: payload.conversationId }, data: { updatedAt: new Date() } }),
          ]);
          await incrementUnseenCount(receiverType, data.toUserId, payload.conversationId);
        } else {
          throw new Error('Chat service is reconnecting to its message transport.');
        }

        const receiverSocketKey = socketKey(receiverType, data.toUserId);
        send(connectedUsers.get(receiverSocketKey), { type: 'NEW_MESSAGE', payload });
        send(ws, { type: 'NEW_MESSAGE', payload });
        // The Kafka consumer is the only unseen-counter writer, after persistence succeeds.
        // Reading here lets a connected receiver receive a live count without double-counting.
        const count = await getUnseenCount(receiverType, data.toUserId, payload.conversationId);
        send(connectedUsers.get(receiverSocketKey), {
          type: 'UNSEEN_COUNT_UPDATE',
          payload: { conversationId: payload.conversationId, count },
        });
      } catch (error) {
        console.error('Error processing websocket message', error);
      }
    });

    ws.on('close', () => {
      clearInterval(refreshPresence);
      if (connectedUsers.get(registeredUserId) === ws) connectedUsers.delete(registeredUserId);
      console.log(`Disconnected user ${auth.id}`);
      void redis.del(onlineKey);
    });
    ws.on('error', (error) => console.error('WebSocket error', error));
  });

  try {
    await getProducer().connect();
    producerConnected = true;
    console.log('Kafka producer connected');
  } catch (error) {
    if (useLocalPersistenceFallback) {
      console.warn('Kafka unavailable; using direct message persistence for local development.', error);
    } else {
      throw error;
    }
  }

  console.log('WebSocket server ready');
  return wss;
}

export const disconnectChatProducer = () => producer?.disconnect() ?? Promise.resolve();
