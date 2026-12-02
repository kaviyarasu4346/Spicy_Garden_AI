import { Router } from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import { getMetrics } from '../../services/metrics.js';
import { getTodayUsage } from '../../services/quotaGuard.js';
import { getStatus as getCircuitBreakerStatus, reset as resetCircuitBreaker } from '../../services/circuitBreaker.js';
import { getMenuVersion } from '../../services/menuVersion.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'RESTAURANT_ADMIN'));

router.get('/metrics', async (req, res) => {
  try {
    const metrics = await getMetrics();
    const todayUsage = await getTodayUsage();
    const circuitBreakerStatus = getCircuitBreakerStatus();
    const menuVersion = await getMenuVersion();

    res.json({
      metrics: metrics || {
        date: new Date().toISOString().split('T')[0],
        totalRequests: 0, localResponses: 0, mongodbResponses: 0,
        cacheHits: 0, cacheMisses: 0, groqCalls: 0, groq429Errors: 0,
        promptTokens: 0, completionTokens: 0, tokensSaved: 0,
        injectionBlocks: 0, outOfScopeBlocks: 0, avgLatencyMs: 0,
        estimatedTokensSaved: 0,
      },
      usage: todayUsage,
      circuitBreaker: circuitBreakerStatus,
      menuVersion,
    });
  } catch (err) {
    console.error('AI_METRICS_FAILED', { message: err.message });
    res.status(500).json({ error: 'Failed to fetch AI metrics' });
  }
});

router.post('/circuit-breaker/reset', async (req, res) => {
  try {
    resetCircuitBreaker();
    res.json({ message: 'Circuit breaker reset', status: getCircuitBreakerStatus() });
  } catch (err) {
    console.error('CIRCUIT_BREAKER_RESET_FAILED', { message: err.message });
    res.status(500).json({ error: 'Failed to reset circuit breaker' });
  }
});

export default router;
