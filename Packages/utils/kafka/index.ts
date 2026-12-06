
import { Kafka } from 'kafkajs';
import fs from 'node:fs';

const requiredEnv = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required Kafka environment variable: ${name}`);
  }
  return value;
};

/** Create a Kafka client only when a worker is actually started. */
export const createKafkaClient = () => {
  const caPath = process.env.KAFKA_CA_PATH?.trim() || './certs/ca.pem';
  return new Kafka({
    clientId: process.env.KAFKA_CLIENT_ID?.trim() || 'eshop-analytics',
    brokers: [requiredEnv('KAFKA_BROKER')],
    ssl: {
      ca: [fs.readFileSync(caPath, 'utf8')],
    },
    sasl: {
      mechanism: 'scram-sha-256',
      username: requiredEnv('KAFKA_USERNAME'),
      password: requiredEnv('KAFKA_PASSWORD'),
    },
  });
};

export const userEventsTopic = () =>
  process.env.KAFKA_USER_EVENTS_TOPIC?.trim() || 'users_events';
