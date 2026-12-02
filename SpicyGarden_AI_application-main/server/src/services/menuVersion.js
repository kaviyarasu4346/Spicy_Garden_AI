import RestaurantConfig from '../models/RestaurantConfig.js';

let _cachedVersion = null;

async function getConfig() {
  let config = await RestaurantConfig.findOne().lean();
  if (!config) {
    config = await RestaurantConfig.create({ restaurantName: 'Spicy Garden' });
  }
  return config;
}

export async function getMenuVersion() {
  if (_cachedVersion !== null) return _cachedVersion;
  const config = await getConfig();
  _cachedVersion = config.menuVersion || 1;
  return _cachedVersion;
}

export async function incrementMenuVersion() {
  const config = await RestaurantConfig.findOneAndUpdate(
    {},
    { $inc: { menuVersion: 1 } },
    { new: true }
  );
  _cachedVersion = config?.menuVersion || 1;
  return _cachedVersion;
}

export function invalidateMenuVersionCache() {
  _cachedVersion = null;
}
