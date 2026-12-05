import { createKafkaClient } from '../kafka/index.js';

type LogType = 'success' | 'error' | 'warning' | 'info' | 'debug';
type LogInput = { type?: LogType; message: string; source?: string };
let producer: ReturnType<ReturnType<typeof createKafkaClient>['producer']> | undefined;
let connectPromise: Promise<void> | undefined;

const getProducer = async () => {
  if (!producer) producer = createKafkaClient().producer();
  if (!connectPromise) connectPromise = producer.connect();
  await connectPromise;
  return producer;
};

/** Fire-and-forget application logging; logging failures never break requests. */
export const sendLog = async ({ type = 'info', message, source = 'unknown' }: LogInput) => {
  try {
    const payload = { type, message, timestamp: new Date().toISOString(), source };
    await (await getProducer()).send({ topic: 'logs', messages: [{ value: JSON.stringify(payload) }] });
  } catch (error) {
    console.warn('Unable to publish application log:', error instanceof Error ? error.message : error);
  }
};
