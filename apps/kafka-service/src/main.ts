import 'dotenv/config';
import { createKafkaClient, userEventsTopic } from '@packages/utils/kafka';
import type { UserEvent, UserEventAction } from '@packages/utils/kafka/publishUserEvent';
import { updateUserAnalytics } from './services/analytics.service';

const validActions = new Set<UserEventAction>([
  'product_view',
  'add_to_cart',
  'remove_from_cart',
  'add_to_wishlist',
  'remove_from_wishlist',
  'purchase',
]);
const eventQueue: UserEvent[] = [];
let flushing = false;

const parseEvent = (value: Buffer | null): UserEvent | null => {
  if (!value) return null;
  try {
    const event = JSON.parse(value.toString()) as Partial<UserEvent>;
    if (typeof event.action !== 'string' || !validActions.has(event.action as UserEventAction)) return null;
    if (event.userId && typeof event.userId !== 'string') return null;
    if (event.productId && typeof event.productId !== 'string') return null;
    return event as UserEvent;
  } catch {
    return null;
  }
};

export const flushEventQueue = async () => {
  if (flushing || eventQueue.length === 0) return;
  flushing = true;
  const batch = eventQueue.splice(0, eventQueue.length);
  const failed: UserEvent[] = [];
  try {
    for (const event of batch) {
      try {
        await updateUserAnalytics(event);
      } catch (error) {
        console.error('Error processing user activity event:', error);
        failed.push(event);
      }
    }
  } finally {
    eventQueue.unshift(...failed);
    flushing = false;
  }
};

export const consumeKafkaMessages = async () => {
  const consumer = createKafkaClient().consumer({
    groupId: process.env.KAFKA_USER_EVENTS_GROUP?.trim() || 'eshop-user-events',
  });
  await consumer.connect();
  await consumer.subscribe({ topic: userEventsTopic(), fromBeginning: false });
  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = parseEvent(message.value);
      if (event) eventQueue.push(event);
    },
  });
  return consumer;
};

const run = async () => {
  if (process.env.KAFKA_CONSUMER_DISABLED === 'true') {
    console.log('Kafka consumer is disabled by KAFKA_CONSUMER_DISABLED.');
    return;
  }
  try {
    await consumeKafkaMessages();
  } catch (error) {
    console.error('Kafka consumer could not start:', error);
  }
};

const interval = setInterval(() => void flushEventQueue(), 3000);
interval.unref();
void run();
