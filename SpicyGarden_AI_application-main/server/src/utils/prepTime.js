import { config } from '../config/env.js';

export function calculatePrepTime(items) {
  if (!items?.length) return config.restaurant.kitchenQueueBuffer;

  const maxPrepTime = Math.max(...items.map((item) => item.preparationTime || 15));
  return maxPrepTime + config.restaurant.kitchenQueueBuffer;
}
