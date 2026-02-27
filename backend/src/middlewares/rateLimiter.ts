import rateLimit from 'express-rate-limit';

export const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 5,
    message: { error: 'Too many login attempts. Try again in a minute.' },
    standardHeaders: true,
    legacyHeaders: false,
});

export const registerLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { error: 'Too many registration attempts. Try again in a minute.' },
    standardHeaders: true,
    legacyHeaders: false,
});

export const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    message: { error: 'Too many requests. Slow down.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Socket bid rate tracking (in-memory, per user)
const bidTimestamps: Map<string, number[]> = new Map();

export function checkBidRateLimit(userId: string): boolean {
    const now = Date.now();
    const userBids = bidTimestamps.get(userId) || [];

    // Keep only bids from last 1 second
    const recentBids = userBids.filter((t) => now - t < 1000);

    if (recentBids.length >= 2) {
        return false; // Rate limited
    }

    recentBids.push(now);
    bidTimestamps.set(userId, recentBids);
    return true;
}
