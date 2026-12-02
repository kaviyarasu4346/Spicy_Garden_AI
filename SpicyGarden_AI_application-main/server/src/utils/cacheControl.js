export function setPrivateNoStore(res) {
  if (typeof res?.set === 'function') {
    res.set('Cache-Control', 'private, no-store');
    return;
  }
  if (typeof res?.setHeader === 'function') {
    res.setHeader('Cache-Control', 'private, no-store');
    return;
  }
  if (res && typeof res === 'object') {
    res.headers = { ...(res.headers || {}), 'Cache-Control': 'private, no-store' };
  }
}

export function applyPrivateNoStore(_req, res, next) {
  setPrivateNoStore(res);
  next();
}
