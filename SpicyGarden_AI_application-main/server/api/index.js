import app from '../src/app.js';
import mongoose from 'mongoose';
import { config } from '../src/config/env.js';

let cachedDbPromise = null;

async function connectWithRetry(retries = 3, delay = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(config.mongodb.uri);
      console.log('MongoDB connected for Vercel');
      return;
    } catch (error) {
      console.error(`MongoDB connection attempt ${i + 1} failed:`, error.message);
      if (i < retries - 1) {
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw error;
      }
    }
  }
}

async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) return;

  if (!cachedDbPromise) {
    cachedDbPromise = connectWithRetry();
  }

  await cachedDbPromise;
}

export default async function handler(req, res) {
  try {
    await ensureDbConnected();
  } catch (error) {
    console.error('VERCEL_DB_CONNECT_FAILED', { message: error.message });
    return res.status(500).json({
      success: false,
      error: 'Database connection failed',
    });
  }

  return app(req, res);
}
