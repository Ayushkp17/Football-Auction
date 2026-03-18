import rateLimit from 'express-rate-limit';

// General limiter: 60 req/min per IP — applies to all routes
export const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    message: { error: 'Too many requests. Please slow down.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Auth limiter: 10 req/min per IP — prevents brute-force / account spam
export const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { error: 'Too many authentication attempts. Please wait a minute.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// REST bid limiter: 5 bids per 3 seconds per IP — prevents bid flooding via REST
export const restBidLimiter = rateLimit({
    windowMs: 3 * 1000,
    max: 5,
    message: { error: 'Bidding too fast. Slow down!' },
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
