const CLOSED = 'CLOSED';
const OPEN = 'OPEN';
const HALF_OPEN = 'HALF_OPEN';

const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 60 * 1000;

let state = CLOSED;
let failureCount = 0;
let retryAfter = 0;

export function recordSuccess() {
  failureCount = 0;
  state = CLOSED;
}

export function recordFailure() {
  failureCount++;
  if (failureCount >= FAILURE_THRESHOLD) {
    state = OPEN;
    retryAfter = Date.now() + COOLDOWN_MS;
  }
}

export function isOpen() {
  if (state === CLOSED) return false;

  if (state === OPEN) {
    if (Date.now() >= retryAfter) {
      state = HALF_OPEN;
      return false;
    }
    return true;
  }

  return false;
}

export function getStatus() {
  return { state, failureCount, retryAfter: new Date(retryAfter).toISOString() };
}

export function reset() {
  state = CLOSED;
  failureCount = 0;
  retryAfter = 0;
}
