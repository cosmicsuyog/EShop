import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { createWriteLimiter, globalWriteLimit } from './rate-limits';
import proxy from 'express-http-proxy';
import morgan from 'morgan';
import { developmentStorefrontOrigins } from '@packages/libs/auth/uiOrigins.js';

type GatewayOptions = {
  authServiceUrl?: string;
  productServiceUrl?: string;
  orderServiceUrl?: string;
  adminServiceUrl?: string;
  chattingServiceUrl?: string;
  recommendationServiceUrl?: string;
  loggerServiceUrl?: string;
};

const unavailableUpstream = (service: string) =>
  (error: Error, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(error);
    }

    return res.status(502).json({
      error: `${service} is unavailable`,
    });
  };

export const createApp = (options: GatewayOptions = {}) => {
  const app = express();
  const productServiceUrl =
    options.productServiceUrl ??
    process.env.PRODUCT_SERVICE_URL ??
    'http://localhost:6002';
  const authServiceUrl =
    options.authServiceUrl ??
    process.env.AUTH_SERVICE_URL ??
    'http://localhost:6001';
  const orderServiceUrl = options.orderServiceUrl ?? process.env.ORDER_SERVICE_URL ?? 'http://localhost:6004';
  const adminServiceUrl = options.adminServiceUrl ?? process.env.ADMIN_SERVICE_URL ?? 'http://localhost:6005';
  const chattingServiceUrl = options.chattingServiceUrl ?? process.env.CHATTING_SERVICE_URL ?? 'http://localhost:6006';
  const recommendationServiceUrl = options.recommendationServiceUrl ?? process.env.RECOMMENDATION_SERVICE_URL ?? 'http://localhost:6007';
  const loggerServiceUrl = options.loggerServiceUrl ?? process.env.LOGGER_SERVICE_URL ?? 'http://localhost:6008';

  app.use(
    cors({
      origin: [
        process.env.USER_UI_ORIGIN ?? 'http://localhost:3000',
        process.env.SELLER_UI_ORIGIN ?? 'http://localhost:3001',
        process.env.ADMIN_UI_ORIGIN ?? 'http://localhost:3002',
        ...developmentStorefrontOrigins(),
      ],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
      exposedHeaders: ['Retry-After'],
    })
  );

  app.use(morgan('dev'));
  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ extended: true, limit: '100mb' }));
  app.use(cookieParser());
  app.set('trust proxy', 1);

  app.use(createWriteLimiter(15 * 60 * 1000, globalWriteLimit()));
  const reviewCreationLimiter = createWriteLimiter(60 * 60 * 1000, 5);
  app.use('/api/cart', createWriteLimiter(60 * 1000, 60));

  app.get('/gateway-health', (_req, res) => {
    res.send({ message: 'Welcome to api-gateway!' });
  });

  app.post('/product/api/products/:id/reviews', reviewCreationLimiter);
  app.post('/product/api/reviews/images', reviewCreationLimiter);
  app.use('/product', proxy(productServiceUrl, { proxyErrorHandler: unavailableUpstream('Product service') }));
  app.use('/order', proxy(orderServiceUrl, {
    proxyErrorHandler: unavailableUpstream('Order service'),
  }));
  app.use('/admin', proxy(adminServiceUrl, {
    proxyErrorHandler: unavailableUpstream('Admin service'),
  }));
  app.use('/chatting', proxy(chattingServiceUrl, { proxyErrorHandler: unavailableUpstream('Chatting service') }));
  app.use('/recommendation', proxy(recommendationServiceUrl, { proxyErrorHandler: unavailableUpstream('Recommendation service') }));
  app.use('/logger', proxy(loggerServiceUrl, { proxyErrorHandler: unavailableUpstream('Logger service') }));
  app.use(
    '/',
    proxy(authServiceUrl, {
      proxyErrorHandler: unavailableUpstream('Auth service'),
    })
  );

  return app;
};
