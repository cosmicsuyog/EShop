import { createKafkaClient } from '@packages/utils/kafka/index.js';
import { clients } from './logger-clients.js';

const consumer = createKafkaClient().consumer({ groupId: 'log-events-group' });
const logQueue: string[] = [];
const MAX_QUEUE_SIZE = 5_000;
const OPEN = 1;

const processLogs = () => {
  if (logQueue.length === 0) return;
  const logs = logQueue.splice(0);
  console.log(`Processing ${logs.length} logs in a batch`);
  for (const log of logs) for (const client of clients) {
    if (client.readyState === OPEN) client.send(log);
    else clients.delete(client);
  }
};

setInterval(processLogs, 3_000);

/** Consume live logs. Production deployments should persist them in OpenSearch or Loki. */
export const consumeKafkaMessages = async () => {
  await consumer.connect();
  await consumer.subscribe({ topic: 'logs', fromBeginning: false });
  await consumer.run({ eachMessage: async ({ message }) => {
    if (!message.value) return;
    logQueue.push(message.value.toString());
    if (logQueue.length > MAX_QUEUE_SIZE) logQueue.splice(0, logQueue.length - MAX_QUEUE_SIZE);
  } });
};
