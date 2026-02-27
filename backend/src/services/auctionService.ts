import { redis } from '../config/redis';

// Redis key helpers
const keys = {
    currentPlayer: (lobbyId: string) => `auction:${lobbyId}:current_player`,
    playerQueue: (lobbyId: string) => `auction:${lobbyId}:player_queue`,
    highestBid: (lobbyId: string) => `auction:${lobbyId}:highest_bid`,
    highestBidder: (lobbyId: string) => `auction:${lobbyId}:highest_bidder`,
    timerEnd: (lobbyId: string) => `auction:${lobbyId}:timer_end`,
    budget: (lobbyId: string, userId: string) => `auction:${lobbyId}:budget:${userId}`,
    status: (lobbyId: string) => `auction:${lobbyId}:status`,
    soldPlayers: (lobbyId: string) => `auction:${lobbyId}:sold_players`,
    playerIndex: (lobbyId: string) => `auction:${lobbyId}:player_index`,
    connectedUsers: (lobbyId: string) => `auction:${lobbyId}:connected`,
    teamPositions: (lobbyId: string, userId: string) => `auction:${lobbyId}:positions:${userId}`,
    lastResult: (lobbyId: string) => `auction:${lobbyId}:last_result`,
};

export interface AuctionState {
    currentPlayerId: string | null;
    highestBid: number;
    highestBidder: string | null;
    timerEnd: number;
    status: string;
    lastResult: any | null;
    skipVoteState: { count: number; voters: string[] };
}

export class AuctionService {
    // Initialize auction state in Redis
    static async initAuction(lobbyId: string, playerIds: string[], participants: { userId: string; budget: number }[]) {
        const pipeline = redis.pipeline();

        // Store player queue as a list
        pipeline.del(keys.playerQueue(lobbyId));
        for (const pid of playerIds) {
            pipeline.rpush(keys.playerQueue(lobbyId), pid);
        }

        // Initialize budgets for each participant
        for (const p of participants) {
            pipeline.set(keys.budget(lobbyId, p.userId), p.budget.toString());
            pipeline.del(keys.teamPositions(lobbyId, p.userId));
        }

        // Set status
        pipeline.set(keys.status(lobbyId), 'active');
        pipeline.set(keys.playerIndex(lobbyId), '0');
        pipeline.del(keys.soldPlayers(lobbyId));

        await pipeline.exec();
    }

    // Set current player being auctioned
    static async setCurrentPlayer(lobbyId: string, playerId: string, basePrice: number) {
        const timerEnd = Date.now() + 30000; // 30 seconds
        const pipeline = redis.pipeline();
        pipeline.set(keys.currentPlayer(lobbyId), playerId);
        pipeline.set(keys.highestBid(lobbyId), basePrice.toString());
        pipeline.set(keys.highestBidder(lobbyId), '');
        pipeline.set(keys.timerEnd(lobbyId), timerEnd.toString());
        await pipeline.exec();
        return timerEnd;
    }

    // Get current auction state
    static async getAuctionState(lobbyId: string): Promise<AuctionState> {
        const [currentPlayerId, highestBid, highestBidder, timerEnd, status, lastResult] = await redis.mget(
            keys.currentPlayer(lobbyId),
            keys.highestBid(lobbyId),
            keys.highestBidder(lobbyId),
            keys.timerEnd(lobbyId),
            keys.status(lobbyId),
            keys.lastResult(lobbyId)
        );

        const { count: skipCount, voters: skipVoters } = await AuctionService.getSkipVotes(lobbyId);

        return {
            currentPlayerId,
            highestBid: parseInt(highestBid || '0', 10),
            highestBidder: highestBidder || null,
            timerEnd: parseInt(timerEnd || '0', 10),
            status: status || 'inactive',
            lastResult: lastResult ? JSON.parse(lastResult) : null,
            skipVoteState: { count: skipCount, voters: skipVoters }
        };
    }

    static async getStatus(lobbyId: string): Promise<string> {
        return (await redis.get(keys.status(lobbyId))) || 'inactive';
    }

    // Place a bid (atomic operation)
    static async placeBid(lobbyId: string, userId: string, amount: number): Promise<{ success: boolean; error?: string }> {
        // Use Redis WATCH/MULTI for atomicity
        const currentBidStr = await redis.get(keys.highestBid(lobbyId));
        const currentBid = parseInt(currentBidStr || '0', 10);
        const budgetStr = await redis.get(keys.budget(lobbyId, userId));
        const budget = parseInt(budgetStr || '0', 10);
        const timerEndStr = await redis.get(keys.timerEnd(lobbyId));
        const timerEnd = parseInt(timerEndStr || '0', 10);
        const status = await redis.get(keys.status(lobbyId));

        if (status !== 'active') {
            return { success: false, error: 'Auction is not active' };
        }
        if (Date.now() > timerEnd) {
            return { success: false, error: 'Timer has expired' };
        }
        if (amount <= currentBid) {
            return { success: false, error: 'Bid must be higher than current bid' };
        }
        if (amount > budget) {
            return { success: false, error: 'Insufficient budget' };
        }

        // Atomic update
        const pipeline = redis.pipeline();
        pipeline.set(keys.highestBid(lobbyId), amount.toString());
        pipeline.set(keys.highestBidder(lobbyId), userId);

        // Extend timer if bid in last 3 seconds
        const now = Date.now();
        if (timerEnd - now <= 3000) {
            const newTimerEnd = now + 5000;
            pipeline.set(keys.timerEnd(lobbyId), newTimerEnd.toString());
        }

        await pipeline.exec();

        // Save to DB for history (required for REST polling fallback)
        try {
            const { prisma } = await import('../config/db');
            await prisma.bid.create({
                data: {
                    lobby_id: lobbyId,
                    player_id: (await redis.get(keys.currentPlayer(lobbyId))) || '',
                    user_id: userId,
                    amount: BigInt(amount),
                },
            });
        } catch (err) {
            console.error('Failed to save bid to DB:', err);
        }

        return { success: true };
    }

    // Get user budget
    static async getBudget(lobbyId: string, userId: string): Promise<number> {
        const budget = await redis.get(keys.budget(lobbyId, userId));
        return parseInt(budget || '0', 10);
    }

    // Deduct budget after player sold
    static async deductBudget(lobbyId: string, userId: string, amount: number): Promise<void> {
        const current = await AuctionService.getBudget(lobbyId, userId);
        await redis.set(keys.budget(lobbyId, userId), (current - amount).toString());
    }

    // Get next player from queue
    static async getNextPlayerIndex(lobbyId: string): Promise<number> {
        const idx = await redis.get(keys.playerIndex(lobbyId));
        return parseInt(idx || '0', 10);
    }

    static async incrementPlayerIndex(lobbyId: string): Promise<void> {
        await redis.incr(keys.playerIndex(lobbyId));
    }

    // Get all player IDs in queue
    static async getPlayerQueue(lobbyId: string): Promise<string[]> {
        return redis.lrange(keys.playerQueue(lobbyId), 0, -1);
    }

    // Mark player as sold
    static async markPlayerSold(lobbyId: string, playerId: string, userId: string, price: number): Promise<void> {
        await redis.hset(keys.soldPlayers(lobbyId), playerId, JSON.stringify({ userId, price }));
    }

    // Track user position counts
    static async addPositionToUser(lobbyId: string, userId: string, position: string): Promise<void> {
        await redis.hincrby(keys.teamPositions(lobbyId, userId), position, 1);
    }

    static async getUserPositions(lobbyId: string, userId: string): Promise<Record<string, number>> {
        const positions = await redis.hgetall(keys.teamPositions(lobbyId, userId));
        const result: Record<string, number> = {};
        for (const [key, val] of Object.entries(positions)) {
            result[key] = parseInt(val, 10);
        }
        return result;
    }

    // Set auction status
    static async setStatus(lobbyId: string, status: string): Promise<void> {
        await redis.set(keys.status(lobbyId), status);
    }

    // Get all budgets for a lobby
    static async getAllBudgets(lobbyId: string, userIds: string[]): Promise<Record<string, number>> {
        const budgets: Record<string, number> = {};
        for (const userId of userIds) {
            budgets[userId] = await AuctionService.getBudget(lobbyId, userId);
        }
        return budgets;
    }

    // Clean up auction data from Redis
    static async cleanupAuction(lobbyId: string): Promise<void> {
        const allKeys = await redis.keys(`auction:${lobbyId}:*`);
        if (allKeys.length > 0) {
            await redis.del(...allKeys);
        }
    }

    // Track connected users in a lobby
    static async addConnectedUser(lobbyId: string, userId: string, socketId: string): Promise<void> {
        await redis.hset(keys.connectedUsers(lobbyId), userId, socketId);
    }

    static async removeConnectedUser(lobbyId: string, userId: string): Promise<void> {
        await redis.hdel(keys.connectedUsers(lobbyId), userId);
    }

    static async getConnectedUser(lobbyId: string, userId: string): Promise<string | null> {
        return redis.hget(keys.connectedUsers(lobbyId), userId);
    }

    static async getTimerEnd(lobbyId: string): Promise<number> {
        const val = await redis.get(keys.timerEnd(lobbyId));
        return parseInt(val || '0', 10);
    }

    // --- End-auction voting ---

    static async voteToEnd(lobbyId: string, userId: string): Promise<number> {
        await redis.sadd(`auction:${lobbyId}:end_votes`, userId);
        return redis.scard(`auction:${lobbyId}:end_votes`);
    }

    static async removeEndVote(lobbyId: string, userId: string): Promise<number> {
        await redis.srem(`auction:${lobbyId}:end_votes`, userId);
        return redis.scard(`auction:${lobbyId}:end_votes`);
    }

    static async getEndVotes(lobbyId: string): Promise<{ count: number; voters: string[] }> {
        const voters = await redis.smembers(`auction:${lobbyId}:end_votes`);
        return { count: voters.length, voters };
    }

    static async clearEndVotes(lobbyId: string): Promise<void> {
        await redis.del(`auction:${lobbyId}:end_votes`);
    }

    static async getConnectedCount(lobbyId: string): Promise<number> {
        return redis.hlen(keys.connectedUsers(lobbyId));
    }

    // --- Skip voting ---

    static async voteToSkip(lobbyId: string, userId: string): Promise<number> {
        await redis.sadd(`auction:${lobbyId}:skip_votes`, userId);
        return redis.scard(`auction:${lobbyId}:skip_votes`);
    }

    static async removeSkipVote(lobbyId: string, userId: string): Promise<number> {
        await redis.srem(`auction:${lobbyId}:skip_votes`, userId);
        return redis.scard(`auction:${lobbyId}:skip_votes`);
    }

    static async getSkipVotes(lobbyId: string): Promise<{ count: number; voters: string[] }> {
        const voters = await redis.smembers(`auction:${lobbyId}:skip_votes`);
        return { count: voters.length, voters };
    }

    static async clearSkipVotes(lobbyId: string): Promise<void> {
        await redis.del(`auction:${lobbyId}:skip_votes`);
    }

    // --- Last Result Persistence ---

    static async setLastResult(lobbyId: string, result: any): Promise<void> {
        await redis.set(keys.lastResult(lobbyId), JSON.stringify({ ...result, timestamp: Date.now() }));
    }

    static async getParticipantCount(lobbyId: string): Promise<number> {
        const { prisma } = await import('../config/db');
        return prisma.lobbyParticipant.count({
            where: { lobby_id: lobbyId }
        });
    }
}
