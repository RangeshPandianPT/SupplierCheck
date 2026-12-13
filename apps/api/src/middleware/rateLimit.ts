import rateLimit from 'express-rate-limit';

export function createAuthRateLimiter(enabled = true) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: enabled ? 20 : 10000,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });
}
