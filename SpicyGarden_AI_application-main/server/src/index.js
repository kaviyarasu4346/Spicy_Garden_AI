import app from './app.js';
import connectDB from './config/db.js';
import { config } from './config/env.js';

const start = async () => {
  try {
    await connectDB();

    app.listen(config.port, '0.0.0.0', () => {
      console.log(
        `Spicy Garden server running on port ${config.port}`
      );
    });
  } catch (error) {
    console.error('SERVER_START_FAILED', {
      message: error.message,
    });

    process.exit(1);
  }
};

start();
