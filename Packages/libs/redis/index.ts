import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_DATABASE_URL;
if (!redisUrl) {
    throw new Error('REDIS_DATABASE_URL is missing. Start services through the root .env launcher.');
}

const redis = new Redis(redisUrl, {
    connectTimeout: 10000,
    commandTimeout: 10000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
});

// Log only the error code; connection errors may contain provider credentials.
let reportedError = false;
redis.on('error', (error: NodeJS.ErrnoException) => {
    if (!reportedError) console.error('Redis connection unavailable:', error.code || error.name);
    reportedError = true;
});
redis.on('ready', () => { reportedError = false; });


export default redis;






