import { createKafkaClient, userEventsTopic } from './index.js';
import type { Producer } from 'kafkajs';

export type UserEventAction =
  | 'product_view'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'add_to_wishlist'
  | 'remove_from_wishlist'
  | 'purchase';

export type UserEvent = {
  userId?: string;
  productId?: string;
  shopId?: string;
  action: UserEventAction;
  device?: string;
  country?: string;
  city?: string;
};

let producerPromise: Promise<Producer> | null = null;

const getProducer = () => {
  if (!producerPromise) {
    const producer = createKafkaClient().producer();
    producerPromise = producer.connect().then(() => producer);
  }
  return producerPromise;
};

export const publishUserEvent = async (event: UserEvent) => {
  const producer = await getProducer();
  await producer.send({
    topic: userEventsTopic(),
    messages: [{ key: event.userId ?? event.productId, value: JSON.stringify(event) }],
  });
};

export const disconnectUserEventProducer = async () => {
  if (!producerPromise) return;
  const pendingProducer = producerPromise;
  producerPromise = null;
  const producer = await pendingProducer;
  await producer.disconnect();
};
