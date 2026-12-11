import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.routes';
import roleRoutes from './routes/role.routes';

dotenv.config();

const app = express();

// ======================
// Middlewares
// ======================
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  })
);
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ======================
// Health check
// ======================
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'WA Dashboard Backend is running',
    timestamp: new Date().toISOString(),
  });
});

// ======================
// Routes
// ======================
app.use('/api/auth', authRoutes);
app.use('/api/roles', roleRoutes);

// ======================
// 404 handler
// ======================
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan',
  });
});

// ======================
// Error handler
// ======================
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

export default app;
