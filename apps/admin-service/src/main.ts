import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { errorMiddleware } from '@packages/error-handler/error-middleware.js';
import router from './routes/admin.route.js';

const app = express();
app.use(cors({
  origin: [process.env.ADMIN_UI_ORIGIN ?? 'http://localhost:3002', process.env.USER_UI_ORIGIN ?? 'http://localhost:3000', process.env.SELLER_UI_ORIGIN ?? 'http://localhost:3001'],
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.get('/', (_req, res) => res.send('Welcome to admin service!'));
app.get('/health-check', (_req, res) => res.json({ service: 'admin-service', status: 'ok' }));
app.use('/api', router);
app.use(errorMiddleware);

const port = Number(process.env.ADMIN_SERVICE_PORT) || 6005;
app.listen(port, () => console.log(`Admin service listening on http://localhost:${port}`));
