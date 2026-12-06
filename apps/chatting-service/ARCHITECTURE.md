# Chat architecture

The chatting service exposes an authenticated WebSocket endpoint on port 6006. A user or seller authenticates the upgrade with the same access-token cookie used by the HTTP APIs. Messages are delivered immediately over WebSocket and echoed to the sender.

Every accepted message is also published to the `chat.new_message` Kafka topic using `conversationId` as the key. The future consumer batches messages for roughly three seconds (or a bounded batch size) before writing them with Prisma, protecting MongoDB from one write per message. Redis stores short-lived presence keys and unseen counters so multiple service instances share state.

Required runtime settings are `KAFKA_BROKER`, `KAFKA_USERNAME`, `KAFKA_PASSWORD`, optional `KAFKA_CA_PATH`, `KAFKA_CHAT_TOPIC`, `REDIS_DATABASE_URL`, and `ACCESS_TOKEN_SECRET`. Create the Confluent topic `chat.new_message` with six partitions (or configure `KAFKA_CHAT_TOPIC` to an existing topic).
