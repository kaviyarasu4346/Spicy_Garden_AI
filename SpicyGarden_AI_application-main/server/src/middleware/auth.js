import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import AdminUser from '../models/AdminUser.js';

const INVALID_AUTH_RESPONSE = { error: 'Invalid or expired token' };

export const authenticate = async (req, res, next) => {
  const token = req.cookies?.admin_token;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch (_err) {
    return res.status(401).json(INVALID_AUTH_RESPONSE);
  }

  try {
    const user = await AdminUser.findById(decoded.id).select('-passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json(INVALID_AUTH_RESPONSE);
    }

    req.adminUser = user;
    req.user = {
      id: String(user._id),
      email: user.email || decoded.email,
      role: user.role,
    };
    return next();
  } catch (_err) {
    return res.status(401).json(INVALID_AUTH_RESPONSE);
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    return next();
  };
};
