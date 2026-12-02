import rateLimit from 'express-rate-limit';

export const createLimiter = ({ windowMs = 15 * 60 * 1000, max = 100, message = 'Too many requests, please try again later.' } = {}) => {
  return rateLimit({
    windowMs,
    max,
    message: { error: message },
  });
};
