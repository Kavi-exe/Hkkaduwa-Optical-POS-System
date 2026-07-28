import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { authRouter } from './routes/auth';
import { productRouter } from './routes/products';
import { invoiceRouter } from './routes/invoices';
import { customerRouter } from './routes/customers';
import { categoryRouter } from './routes/categories';
import { dashboardRouter } from './routes/dashboard';
import { userRouter } from './routes/users';
import { reportRouter } from './routes/reports';
import { holdingRouter } from './routes/holding';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRouter);
app.use('/api/products', productRouter);
app.use('/api/invoices', invoiceRouter);
app.use('/api/customers', customerRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/users', userRouter);
app.use('/api/reports', reportRouter);
app.use('/api/holding', holdingRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Hikkaduwa Opticals POS API is running' });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;
