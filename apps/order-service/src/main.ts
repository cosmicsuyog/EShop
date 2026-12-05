import 'dotenv/config';
import { createApp } from './app.js';

if (process.env.NODE_ENV !== 'production' && !/^mongodb:\/\/127\.0\.0\.1:27018\/eshop_development\?/.test(process.env.DATABASE_URL ?? '')) {
  throw new Error('Order service requires the isolated local MongoDB database in development.');
}

const port = Number(process.env.ORDER_SERVICE_PORT) || 6004;
createApp().listen(port, () => {
  console.log(`Order service listening on http://localhost:${port}`);
  if (process.env.NODE_ENV !== 'production') {
    console.warn('Stripe development reminder: keep `stripe listen --forward-to localhost:6004/api/create-order` running or paid orders will not be finalized.');
  }
});
