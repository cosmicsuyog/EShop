import express, { type NextFunction, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { errorMiddleware } from '@packages/error-handler/error-middleware.js';
import { requireCustomer, requireCustomerOrSeller, type CustomerRequest, type OrderViewerRequest } from './auth.js';
import { requireAuthenticatedAdmin, requireAdmin } from '@packages/middleware/admin-auth.middleware.js';
import { createPaymentIntentSession, createPaymentSession, getCustomerOrder, getOrderDetails, handleStripeOrderEvent, listAdminOrders, listCustomerOrders, listSellerOrders, updateSellerDeliveryStatus, verifyCoupon } from './orders.js';
import { verifyStripeEvent } from './stripe.js';
import { requireAuthenticatedSeller } from '@packages/middleware/seller-auth.middleware.js';
import prisma from '@packages/libs/prisma/index.js';

const objectId = /^[a-f\d]{24}$/i;

export const createApp = () => {
  const app = express();
  app.use(cors({ origin: process.env.USER_UI_ORIGIN || 'http://localhost:3000', credentials: true }));
  // These routes must run before express.json; Stripe signs the exact raw bytes.
  // Stripe should call port 6004 directly so the gateway's auth middleware is bypassed.
  const stripeWebhookHandler = async (req: express.Request, res: express.Response) => {
    let event;
    try {
      if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Expected a raw JSON payload.' });
      event = verifyStripeEvent(req.body, req.header('stripe-signature'));
    } catch {
      return res.status(400).json({ error: 'Order webhook signature is invalid.' });
    }
    try { await handleStripeOrderEvent(event); return res.json({ received: true }); }
    catch (error) { console.error('Order webhook failed:', error); return res.status(500).json({ error: 'Order webhook processing failed.' }); }
  };
  const rawStripeBody = express.raw({ type: 'application/json', limit: '1mb' });
  app.post('/api/create-order', rawStripeBody, stripeWebhookHandler);
  app.post('/api/stripe-webhook', rawStripeBody, stripeWebhookHandler);
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  app.get('/health-check', (_req, res) => res.json({ service: 'order-service', status: 'ok' }));
  const createPaymentSessionHandler = async (req: CustomerRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      return res.status(201).json(await createPaymentSession(req.customerId, req.body));
    } catch (error) { return next(error); }
  };
  // Keep the original endpoint while exposing the tutorial-compatible name.
  app.post('/api/payment-session', requireCustomer, createPaymentSessionHandler);
  app.post('/api/create-payment-session', requireCustomer, createPaymentSessionHandler);
  const createPaymentIntentHandler = async (req: CustomerRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      return res.status(201).json(await createPaymentIntentSession(req.customerId, req.body));
    } catch (error) { return next(error); }
  };
  app.post('/api/create-payment-intent', requireCustomer, createPaymentIntentHandler);
  app.get('/api/get-seller-orders', requireAuthenticatedSeller, async (req, res, next) => {
    try {
      const sellerId = req.authenticatedSeller?.id;
      if (!sellerId) return res.status(401).json({ error: 'Seller session is required.' });
      return res.json({ success: true, orders: await listSellerOrders(sellerId) });
    } catch (error) { return next(error); }
  });
  app.get('/api/get-order-details/:id', requireCustomerOrSeller, async (req: OrderViewerRequest, res, next) => {
    try {
      return res.json({ success: true, order: await getOrderDetails(req.params.id, { userId: req.customerId, sellerId: req.authenticatedSeller?.id, admin: req.adminUser?.role === 'admin' }) });
    } catch (error) { return next(error); }
  });
  app.get('/api/get-admin-orders', requireAuthenticatedAdmin, requireAdmin, async (_req, res, next) => {
    try { return res.json({ success: true, orders: await listAdminOrders() }); }
    catch (error) { return next(error); }
  });
  app.put('/api/update-status/:orderId', requireAuthenticatedSeller, async (req, res, next) => {
    try {
      const sellerId = req.authenticatedSeller?.id;
      if (!sellerId) return res.status(401).json({ error: 'Seller session is required.' });
      return res.json({ success: true, order: await updateSellerDeliveryStatus(sellerId, req.params.orderId, typeof req.body?.deliveryStatus === 'string' ? req.body.deliveryStatus : '') });
    } catch (error) { return next(error); }
  });
  app.put('/api/verify-coupon', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      const couponCode = typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim() : '';
      return res.json(await verifyCoupon(couponCode, req.body?.cart));
    } catch (error) { return next(error); }
  });
  app.get('/api/get-user-orders', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      return res.json({ success: true, orders: await listCustomerOrders(req.customerId) });
    } catch (error) { return next(error); }
  });
  app.get('/api/payment-intent', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
      if (!objectId.test(sessionId)) return res.status(400).json({ error: 'A payment session ID is required.' });
      const order = await prisma.orders.findFirst({ where: { id: sessionId, userId: req.customerId }, select: { id: true, paymentIntentId: true, totalCents: true, discountCents: true, couponCode: true, currency: true } });
      if (!order?.paymentIntentId) return res.status(404).json({ error: 'Payment session not found.' });
      const { getStripePaymentIntent } = await import('./stripe.js');
      const intent = await getStripePaymentIntent(order.paymentIntentId);
      if (!intent.client_secret) return res.status(502).json({ error: 'Stripe did not return a payment client secret.' });
      return res.json({ sessionId: order.id, clientSecret: intent.client_secret, totalCents: order.totalCents, discountCents: order.discountCents, couponCode: order.couponCode, currency: order.currency });
    } catch (error) { return next(error); }
  });
  app.get('/api/verify-payment-session', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
      if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
        return res.status(400).json({ error: 'A Stripe checkout session ID is required.' });
      }
      const order = await prisma.orders.findFirst({
        where: { userId: req.customerId, stripeSessionId: sessionId },
        select: { id: true, status: true, totalCents: true, currency: true },
      });
      if (!order) return res.status(404).json({ error: 'Payment session not found.' });
      return res.json({ valid: true, order });
    } catch (error) { return next(error); }
  });
  app.get('/api/orders', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      return res.json({ orders: await listCustomerOrders(req.customerId) });
    } catch (error) { return next(error); }
  });
  app.get('/api/orders/:orderId', requireCustomer, async (req: CustomerRequest, res, next) => {
    try {
      if (!req.customerId) return res.status(401).json({ error: 'Customer session is required.' });
      return res.json({ order: await getCustomerOrder(req.customerId, req.params.orderId) });
    } catch (error) { return next(error); }
  });
  app.get('/api/seller/orders', requireAuthenticatedSeller, async (req, res, next) => {
    try {
      const sellerId = req.authenticatedSeller?.id;
      if (!sellerId) return res.status(401).json({ error: 'Seller session is required.' });
      const items = await prisma.orderItems.findMany({
        where: { sellerId, order: { is: { status: 'Paid' } } }, orderBy: { order: { createdAt: 'desc' } }, take: 100,
        select: {
          title: true, quantity: true, subtotalCents: true, discountCents: true,
          order: { select: { id: true, status: true, createdAt: true } },
        },
      });
      return res.json({ items });
    } catch (error) { return next(error); }
  });
  app.get('/api/seller/notifications', requireAuthenticatedSeller, async (req, res, next) => {
    try {
      const sellerId = req.authenticatedSeller?.id;
      if (!sellerId) return res.status(401).json({ error: 'Seller session is required.' });
      const notifications = await prisma.sellerOrderNotifications.findMany({
        where: { sellerId }, orderBy: { createdAt: 'desc' }, take: 50,
      });
      return res.json({ notifications });
    } catch (error) { return next(error); }
  });
  app.use(errorMiddleware);
  return app;
};
