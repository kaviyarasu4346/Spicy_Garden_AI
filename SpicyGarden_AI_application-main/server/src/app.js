import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';

import kioskRoutes from './routes/kiosk.js';
import menuRoutes from './routes/menu.js';
import cartRoutes from './routes/cart.js';
import chatRoutes from './routes/chat.js';
import paymentRoutes from './routes/payments.js';
import orderRoutes from './routes/orders.js';
import receiptRoutes from './routes/receipt.js';

import adminAuthRoutes from './routes/admin/auth.js';
import adminMenuRoutes from './routes/admin/menu.js';
import adminOrderRoutes from './routes/admin/orders.js';
import adminCategoryRoutes from './routes/admin/categories.js';
import adminDashboardRoutes from './routes/admin/dashboard.js';
import adminPaymentRoutes from './routes/admin/payments.js';
import adminReportingRoutes from './routes/admin/reporting.js';
import adminAiRoutes from './routes/admin/ai.js';

const app = express();

app.set('trust proxy', 1);

app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests, please try again later.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many login attempts. Please try again later.',
  },
});

app.use('/api', limiter);
app.use('/api/admin/auth/login', authLimiter);

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Spicy Garden API is running',
    service: 'spicy-garden-api',
    healthCheck: '/api/health',
    environment: process.env.NODE_ENV || 'development',
  });
});

app.get('/api/health', async (req, res) => {
  try {
    const mongooseModule = await import('mongoose');
    const MenuItem = (await import('./models/MenuItem.js')).default;

    const mongoose = mongooseModule.default;
    const dbConnected = mongoose.connection.readyState === 1;

    let menuItemCount = 0;

    if (dbConnected) {
      menuItemCount = await MenuItem.countDocuments({
        isActive: true,
      });
    }

    return res.status(200).json({
      success: true,
      status: 'healthy',
      server: 'running',
      service: 'spicy-garden-api',
      database: dbConnected ? 'connected' : 'disconnected',
      menuItemCount,
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
      groqModel:
        process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('HEALTH_CHECK_FAILED', {
      message: error.message,
    });

    return res.status(200).json({
      success: true,
      status: 'degraded',
      server: 'running',
      service: 'spicy-garden-api',
      database: 'error',
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api/kiosk', kioskRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/orders', receiptRoutes);

app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/admin/menu', adminMenuRoutes);
app.use('/api/admin/orders', adminOrderRoutes);
app.use('/api/admin/categories', adminCategoryRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin/payments', adminPaymentRoutes);
app.use('/api/admin/reporting', adminReportingRoutes);
app.use('/api/admin/ai', adminAiRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    method: req.method,
    path: req.originalUrl,
  });
});

app.use(errorHandler);

export default app;
