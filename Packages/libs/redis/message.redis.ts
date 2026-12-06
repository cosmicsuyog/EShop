import redis from './index.js';

export type MessageReceiverType = 'user' | 'seller';

/** Keeps the unseen-counter naming contract identical in REST, WebSocket and Kafka code. */
export const unseenMessageKey = (
  receiverType: MessageReceiverType,
  receiverId: string,
  conversationId: string
) => `unseen:${receiverType}_${receiverId}:${conversationId}`;

export const incrementUnseenCount = async (
  receiverType: MessageReceiverType,
  receiverId: string,
  conversationId: string
) => Number(await redis.incr(unseenMessageKey(receiverType, receiverId, conversationId)));

export const getUnseenCount = async (
  receiverType: MessageReceiverType,
  receiverId: string,
  conversationId: string
) => {
  const value = await redis.get(unseenMessageKey(receiverType, receiverId, conversationId));
  return value === null ? 0 : Number(value) || 0;
};

export const clearUnseenCount = (
  receiverType: MessageReceiverType,
  receiverId: string,
  conversationId: string
) => redis.del(unseenMessageKey(receiverType, receiverId, conversationId));
