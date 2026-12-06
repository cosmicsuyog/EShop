import type { Consumer, EachMessagePayload } from 'kafkajs';
import prisma from '@packages/libs/prisma/index.js';
import { incrementUnseenCount } from '@packages/libs/redis/message.redis.js';
import { createKafkaClient } from '@packages/utils/kafka/index.js';
import type { SenderType } from '@packages/utils/chat/types.js';

const TOPIC = process.env.KAFKA_CHAT_TOPIC?.trim() || 'chat.new_message';
const GROUP_ID = 'chat-message-db-writer';
const BATCH_INTERVAL_MS = 3_000;
const MAX_BUFFER_SIZE = 500;

export interface BufferedMessage {
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  createdAt: string;
}

let buffer: BufferedMessage[] = [];
let flushTimer: NodeJS.Timeout | null = null;
let consumer: Consumer | null = null;
let flushing: Promise<void> | null = null;

const hasPrismaCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error &&
  (error as { code?: unknown }).code === code;

const isBufferedMessage = (value: unknown): value is BufferedMessage => {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  return typeof message.conversationId === 'string' && typeof message.senderId === 'string' &&
    (message.senderType === 'user' || message.senderType === 'seller') &&
    typeof message.content === 'string' && typeof message.createdAt === 'string' &&
    !Number.isNaN(Date.parse(message.createdAt));
};

const armFlushTimer = () => {
  if (flushTimer || buffer.length === 0) return;
  flushTimer = setTimeout(() => void flushBufferToDb(), BATCH_INTERVAL_MS);
  flushTimer.unref();
};

const persistBatch = async (messages: BufferedMessage[]) => {
  const data = messages.map((message) => ({
    conversationId: message.conversationId,
    senderId: message.senderId,
    senderType: message.senderType,
    content: message.content,
    createdAt: new Date(message.createdAt),
  }));
  try {
    await prisma.message.createMany({ data });
    return messages;
  } catch (error) {
    // MongoDB createMany has no skipDuplicates. Retry duplicate-prone batches one row at a time,
    // retaining only records that were actually written for unseen-counter updates.
    if (!hasPrismaCode(error, 'P2002')) throw error;
    const persisted: BufferedMessage[] = [];
    for (const [index, message] of messages.entries()) {
      try {
        await prisma.message.create({ data: data[index] });
        persisted.push(message);
      } catch (rowError) {
        if (!hasPrismaCode(rowError, 'P2002')) throw rowError;
      }
    }
    return persisted;
  }
};

const incrementReceiverCounts = async (messages: BufferedMessage[]) => {
  const conversationIds = [...new Set(messages.map((message) => message.conversationId))];
  const participants = await prisma.participant.findMany({
    where: { conversationId: { in: conversationIds } },
    select: { conversationId: true, userId: true, sellerId: true },
  });
  const participantMap = new Map<string, { userId: string | null; sellerId: string | null }>();
  for (const participant of participants) {
    const current = participantMap.get(participant.conversationId) ?? { userId: null, sellerId: null };
    participantMap.set(participant.conversationId, {
      userId: participant.userId ?? current.userId,
      sellerId: participant.sellerId ?? current.sellerId,
    });
  }
  await Promise.all(messages.flatMap((message) => {
    const participant = participantMap.get(message.conversationId);
    if (!participant) return [];
    const receiverType = message.senderType === 'user' ? 'seller' : 'user';
    const receiverId = receiverType === 'seller' ? participant.sellerId : participant.userId;
    if (!receiverId || receiverId === message.senderId) return [];
    return [
      incrementUnseenCount(receiverType, receiverId, message.conversationId),
      prisma.participant.updateMany({
        where: receiverType === 'seller'
          ? { conversationId: message.conversationId, sellerId: receiverId }
          : { conversationId: message.conversationId, userId: receiverId },
        data: { unreadCount: { increment: 1 } },
      }),
    ];
  }));
};

/** Persists the pending Kafka messages and only then updates unseen counters. */
export async function flushBufferToDb(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    const toInsert = buffer.splice(0, buffer.length);
    if (toInsert.length === 0) return;
    try {
      const persisted = await persistBatch(toInsert);
      if (persisted.length > 0) {
        await incrementReceiverCounts(persisted);
        await prisma.conversationGroup.updateMany({
          where: { id: { in: [...new Set(persisted.map((message) => message.conversationId))] } },
          data: { updatedAt: new Date() },
        });
      }
      console.info(`Flushed ${persisted.length} messages to DB and Redis`);
    } catch (error) {
      console.error('Failed to flush chat messages to DB; re-queueing batch', error);
      buffer.unshift(...toInsert);
      armFlushTimer();
    }
  })();

  try {
    await flushing;
  } finally {
    flushing = null;
  }
}

/** Starts the Kafka-to-Prisma writer with a bounded, loss-aware message buffer. */
export async function startConsumer(): Promise<void> {
  if (process.env.CHAT_CONSUMER_DISABLED === 'true' || consumer) return;
  consumer = createKafkaClient().consumer({ groupId: GROUP_ID });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPIC, fromBeginning: false });
  console.info('Kafka consumer connected and subscribed');
  await consumer.run({
    eachMessage: async ({ message }: EachMessagePayload) => {
      if (!message.value) return;
      try {
        const parsed: unknown = JSON.parse(message.value.toString());
        if (!isBufferedMessage(parsed)) throw new Error('Invalid chat message payload');
        buffer.push(parsed);
        if (buffer.length >= MAX_BUFFER_SIZE) await flushBufferToDb();
        else armFlushTimer();
      } catch (error) {
        console.error('Failed to parse Kafka message', error);
      }
    },
  });
}

/** Flushes outstanding writes before a service shutdown and disconnects the consumer. */
export async function stopConsumer(): Promise<void> {
  await flushBufferToDb();
  if (consumer) {
    await consumer.disconnect();
    consumer = null;
  }
}
