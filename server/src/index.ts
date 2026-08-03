import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './utils/env';
import { logger } from './utils/logger';
import { errorHandler, notFoundHandler } from './utils/errors';
import { requestLogger } from './middleware/requestLogger';
import { apiRateLimiter, authRateLimiter } from './middleware/rateLimit';
import { authRouter } from './routes/auth';
import { productRouter } from './routes/products';
import { invoiceRouter } from './routes/invoices';
import { customerRouter } from './routes/customers';
import { prescriptionRouter } from './routes/prescriptions';
import { categoryRouter } from './routes/categories';
import { dashboardRouter } from './routes/dashboard';
import { userRouter } from './routes/users';
import { reportRouter } from './routes/reports';
import { holdingRouter } from './routes/holding';
import { settingsRouter } from './routes/settings';
import { auditRouter } from './routes/audit';
import { backupRouter } from './routes/backup';
import prisma from './utils/prisma';

const app = express();

app.disable('x-powered-by');
app.use(helmet({
  // The API serves uploaded product images to the browser client.
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin: env.corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.use('/uploads', express.static(env.uploadDir));

// Health check (also verifies DB connectivity)
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', message: 'Hikkaduwa Opticals POS API is running' });
  } catch {
    res.status(503).json({ status: 'degraded', message: 'Database connection failed' });
  }
});

app.use('/api/auth', authRateLimiter, authRouter);
app.use('/api', apiRateLimiter);

app.use('/api/products', productRouter);
app.use('/api/invoices', invoiceRouter);
app.use('/api/customers', customerRouter);
app.use('/api/prescriptions', prescriptionRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/users', userRouter);
app.use('/api/reports', reportRouter);
app.use('/api/holding', holdingRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/audit', auditRouter);
app.use('/api/backup', backupRouter);

app.use('/api', notFoundHandler);

app.use(errorHandler);

if (!env.isTest) {
  app.listen(env.port, () => {
    logger.info(`Server running on port ${env.port} (${env.nodeEnv})`);
  });
}

export default app;
