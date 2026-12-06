// Read-only connectivity checks; never print credentials or send email.
const path = require('node:path');
const { Redis } = require('ioredis');
const nodemailer = require('nodemailer');
const env = require('dotenv').parse(require('node:fs').readFileSync(path.resolve(__dirname, '../.env')));

async function main() {
  console.log('Configuration: root .env');
  console.log('Google IDs configured and matching:', Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_ID === env.NEXT_PUBLIC_GOOGLE_CLIENT_ID));
  const configuredRedis = env.REDIS_DATABASE_URL;
  if (!configuredRedis) throw new Error('REDIS_DATABASE_URL is missing');
  const target = new URL(configuredRedis);
  console.log('Redis target:', ['localhost', '127.0.0.1', '::1'].includes(target.hostname) ? 'local' : 'configured remote provider');
  const redis = new Redis(configuredRedis, { lazyConnect: true, connectTimeout: 10000, commandTimeout: 10000, retryStrategy: () => null, maxRetriesPerRequest: 0 });
  redis.on('error', (error) => console.log('Redis connection error code:', error.code || error.name));
  try {
    await redis.connect();
    console.log('Redis PING:', await redis.ping());
  } catch {
    console.log('Redis PING: FAILED');
    process.exitCode = 1;
  } finally { redis.disconnect(); }
  const smtp = nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 587, service: env.SMTP_SERVICE || undefined, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 10000 });
  try {
    await smtp.verify();
    console.log('SMTP connection/authentication: OK (no email sent)');
  } catch (error) {
    console.log('SMTP verification: FAILED; code:', error.code || error.name);
    process.exitCode = 1;
  } finally { smtp.close(); }
}
main().catch(() => { console.log('Dependency verification failed. Check root .env configuration.'); process.exitCode = 1; });
