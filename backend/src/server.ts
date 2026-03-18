import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { generalLimiter, authLimiter, restBidLimiter } from './middlewares/rateLimiter';
import authRoutes from './controllers/authController';
import lobbyRoutes from './controllers/lobbyController';
import { setupSocketServer } from './sockets/socketServer';
import { Server as SocketServer } from 'socket.io';
import { authMiddleware } from './middlewares/authMiddleware';

// Exported so controllers can emit socket events
export let io: SocketServer;

// Fix: BigInt JSON serialization
(BigInt.prototype as any).toJSON = function () {
    return this.toString();
};

const app = express();
const server = http.createServer(app);

// Middleware
// Trust proxy headers (ngrok -> Next.js -> Express = 2 hops)
app.set('trust proxy', 2);

// Security headers (XSS protection, clickjacking prevention, MIME sniffing, etc.)
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            connectSrc: ["'self'", env.FRONTEND_URL],
            imgSrc: ["'self'", 'data:'],
            frameSrc: ["'none'"],
        },
    },
    crossOriginEmbedderPolicy: false, // required if serving assets cross-origin
}));

// CORS: only allow the configured frontend origin in production
app.use(cors({
    origin: function (origin, callback) {
        // In development, allow all origins (including no-origin tools like curl/Postman)
        if (env.NODE_ENV === 'development') {
            callback(null, true);
        } else if (!origin || origin === env.FRONTEND_URL) {
            // In production, only the configured frontend URL is allowed
            callback(null, true);
        } else {
            callback(new Error(`CORS blocked origin: ${origin}`));
        }
    },
    credentials: true,
}));
app.use(express.json({ limit: '10kb' })); // cap request body size
app.use(cookieParser());
app.use(generalLimiter);

// Health check
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes — auth routes get a stricter rate limiter
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/lobbies', lobbyRoutes);

// Player list endpoint
app.get('/api/players', async (_req, res) => {
    try {
        const { prisma } = await import('./config/db');
        const players = await prisma.player.findMany({
            where: { sport: 'FOOTBALL' },
            orderBy: { rating: 'desc' },
        });
        res.json({
            players: players.map(p => ({
                ...p,
                base_price: p.base_price.toString(),
            })),
        });
    } catch {
        res.status(500).json({ error: 'Failed to fetch players' });
    }
});

// Results endpoint
app.get('/api/results/:lobbyId', async (req, res) => {
    try {
        const { prisma } = await import('./config/db');
        const { TeamService } = await import('./services/teamService');
        const teams = await TeamService.getTeamsForLobby(req.params.lobbyId);

        const results = [];
        for (const team of teams) {
            const rating = await TeamService.getSquadRating(team.id);
            results.push({
                userId: team.user_id,
                username: team.user.username,
                squadRating: rating,
                playerCount: team.players.length,
                players: team.players.map((tp) => ({
                    name: tp.player.name,
                    position: tp.player.position,
                    rating: tp.player.rating,
                    priceBought: tp.price_bought.toString(),
                    league: tp.player.league,
                })),
            });
        }

        results.sort((a, b) => b.squadRating - a.squadRating);

        // Get stored match results
        const { redis } = await import('./config/redis');
        const matchResultsStr = await redis.get(`auction:${req.params.lobbyId}:match_results`);

        res.json({
            results,
            matchResults: matchResultsStr ? JSON.parse(matchResultsStr) : null
        });
    } catch {
        res.status(500).json({ error: 'Failed to fetch results' });
    }
});

// Auction state REST endpoint (fallback for socket issues)
app.get('/api/auction/:lobbyId/state', async (req, res) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const { prisma } = await import('./config/db');
        const lobbyId = req.params.lobbyId;
        const state = await AuctionService.getAuctionState(lobbyId);

        if (!state || state.status === 'not_started' || state.status === 'inactive') {
            res.json({ active: false });
            return;
        }

        const lobby = await prisma.lobby.findUnique({ where: { id: lobbyId }, select: { budget: true } });

        // Get current player data from DB
        let currentPlayer = null;
        if (state.currentPlayerId) {
            const player = await prisma.player.findUnique({ where: { id: state.currentPlayerId } });
            
            if (player) {
                const scaleFactor = lobby ? Number(lobby.budget) / 100000000 : 1;
                const adjustedBasePrice = Math.round(Number(player.base_price) * scaleFactor);
                currentPlayer = {
                    id: player.id,
                    name: player.name,
                    position: player.position,
                    rating: player.rating,
                    league: player.league,
                    base_price: adjustedBasePrice.toString(),
                };
            }
        }

        // Get bidder name
        let highestBidderName = '';
        if (state.highestBidder) {
            const bidder = await prisma.user.findUnique({ where: { id: state.highestBidder }, select: { username: true } });
            highestBidderName = bidder?.username || '';
        }

        // Get budgets for all participants
        const participants = await prisma.lobbyParticipant.findMany({ where: { lobby_id: lobbyId }, select: { user_id: true } });
        const userIds = participants.map(p => p.user_id);
        const budgets = await AuctionService.getAllBudgets(lobbyId, userIds);

        const playerIndex = (await AuctionService.getNextPlayerIndex(lobbyId)) + 1;
        const queue = await AuctionService.getPlayerQueue(lobbyId);

        const { redis } = await import('./config/redis');
        const connectedCount = await AuctionService.getConnectedCount(lobbyId);
        const expectedStr = await redis.get(`auction:${lobbyId}:expected_players`);

        // Get match results if already completed
        const matchResultsStr = await redis.get(`auction:${lobbyId}:match_results`);
        const matchResults = matchResultsStr ? JSON.parse(matchResultsStr) : null;

        // Get recent bids
        const recentBidsRaw = await prisma.bid.findMany({
            where: { lobby_id: lobbyId },
            orderBy: { created_at: 'desc' },
            take: 15,
            include: { user: { select: { username: true } } }
        });

        const recentBids = recentBidsRaw.map(b => ({
            userId: b.user_id,
            username: b.user.username,
            amount: Number(b.amount),
            time: b.created_at.toISOString()
        }));

        const totalParticipants = await AuctionService.getParticipantCount(lobbyId);

        // Get end votes
        const { count: voteCount, voters } = await AuctionService.getEndVotes(lobbyId);

        res.json({
            active: true,
            status: state.status,
            currentPlayer,
            initialBudget: lobby?.budget.toString() || '100000000',
            highestBid: state.highestBid || 0,
            highestBidder: state.highestBidder || '',
            highestBidderName,
            timerEnd: state.timerEnd,
            budgets,
            currentIndex: playerIndex,
            totalPlayers: queue.length,
            connectedCount,
            totalExpected: totalParticipants,
            recentBids,
            endVoteState: {
                count: voteCount,
                needed: totalParticipants,
                voters
            },
            matchResults,
            skipVoteState: {
                ...state.skipVoteState,
                needed: totalParticipants
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch auction state' });
    }
});

// Vote to end (REST)
app.post('/api/auction/:lobbyId/vote-end', authMiddleware as any, async (req: any, res: any) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const lobbyId = req.params.lobbyId;
        const userId = req.user.userId;

        const state = await AuctionService.getAuctionState(lobbyId);
        if (state.status !== 'active' && state.status !== 'waiting_for_players') {
            res.status(400).json({ error: 'Auction is not active' });
            return;
        }

        const voteCount = await AuctionService.voteToEnd(lobbyId, userId);
        const totalParticipants = await AuctionService.getParticipantCount(lobbyId);
        const { voters } = await AuctionService.getEndVotes(lobbyId);

        if (io) {
            io.to(lobbyId).emit('end-vote-update', {
                voteCount,
                totalNeeded: totalParticipants,
                voters,
            });
        }

        // Require 100% consensus of all lobby participants
        if (voteCount >= totalParticipants && totalParticipants >= 1) {
            const { completeAuction } = await import('./sockets/socketServer');
            if (io) await completeAuction(io, lobbyId);
            res.json({ success: true, voteCount, completed: true });
        } else {
            res.json({ success: true, voteCount, completed: false, needed: totalParticipants });
        }
    } catch (err) {
        res.status(500).json({ error: 'Vote failed' });
    }
});

app.post('/api/auction/:lobbyId/vote-skip', authMiddleware as any, async (req: any, res: any) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const lobbyId = req.params.lobbyId;
        const userId = req.user.userId;

        const state = await AuctionService.getAuctionState(lobbyId);
        if (state.status !== 'active') {
            res.status(400).json({ error: 'Auction is not active' });
            return;
        }

        const voteCount = await AuctionService.voteToSkip(lobbyId, userId);
        const totalParticipants = await AuctionService.getParticipantCount(lobbyId);

        // Notify everyone via socket
        if (io) {
            const { voters } = await AuctionService.getSkipVotes(lobbyId);
            io.to(lobbyId).emit('skip-vote-update', { count: voteCount, needed: totalParticipants, voters });
        }

        // Require 100% consensus
        if (voteCount >= totalParticipants && totalParticipants >= 1) {
            const { startNextPlayerAuction } = await import('./sockets/socketServer');

            // Clear current auction state and results for this player
            await AuctionService.clearSkipVotes(lobbyId);
            await AuctionService.incrementPlayerIndex(lobbyId);

            if (io) {
                io.to(lobbyId).emit('player-skipped', { reason: 'Voted to skip' });
                await startNextPlayerAuction(io, lobbyId);
            }
            res.json({ success: true, voteCount, skipped: true });
        } else {
            res.json({ success: true, voteCount, skipped: false, needed: totalParticipants });
        }
    } catch (err) {
        res.status(500).json({ error: 'Skip vote failed' });
    }
});

app.post('/api/auction/:lobbyId/cancel-skip', authMiddleware as any, async (req: any, res: any) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const lobbyId = req.params.lobbyId;
        const userId = req.user.userId;

        const voteCount = await AuctionService.removeSkipVote(lobbyId, userId);
        const totalConnected = await AuctionService.getConnectedCount(lobbyId);

        if (io) {
            const { voters } = await AuctionService.getSkipVotes(lobbyId);
            io.to(lobbyId).emit('skip-vote-update', { count: voteCount, needed: totalConnected, voters });
        }

        res.json({ success: true, voteCount });
    } catch (err) {
        res.status(500).json({ error: 'Cancel skip vote failed' });
    }
});

// Cancel vote (REST)
app.post('/api/auction/:lobbyId/cancel-vote', authMiddleware as any, async (req: any, res: any) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const lobbyId = req.params.lobbyId;
        const userId = req.user.userId;

        const voteCount = await AuctionService.removeEndVote(lobbyId, userId);
        const totalConnected = await AuctionService.getConnectedCount(lobbyId);
        const { voters } = await AuctionService.getEndVotes(lobbyId);

        if (io) {
            io.to(lobbyId).emit('end-vote-update', {
                voteCount,
                totalNeeded: totalConnected,
                voters,
            });
        }

        res.json({ success: true, voteCount });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ---- REST API for critical auction actions (works through ngrok) ----

// Start auction (REST — eliminates socket dependency for starting)
app.post('/api/auction/:lobbyId/start', authMiddleware as any, async (req: any, res: any) => {
    try {
        const { prisma } = await import('./config/db');
        const { AuctionService } = await import('./services/auctionService');
        const { TeamService } = await import('./services/teamService');
        const { redis } = await import('./config/redis');
        const { startNextPlayerAuction } = await import('./sockets/socketServer');
        const lobbyId = req.params.lobbyId as string;

        const lobby = await prisma.lobby.findUnique({
            where: { id: lobbyId },
            include: { participants: true },
        });

        if (!lobby) { res.status(404).json({ error: 'Lobby not found' }); return; }
        if (lobby.host_id !== req.user.userId) { res.status(403).json({ error: 'Only the host can start the auction' }); return; }
        if (lobby.status !== 'WAITING') { res.status(400).json({ error: 'Auction already started or completed' }); return; }
        if (lobby.participants.length < 2) { res.status(400).json({ error: 'Need at least 2 players to start' }); return; }

        // Get all football players and shuffle
        const players = await prisma.player.findMany({ where: { sport: 'FOOTBALL' } });
        const shuffled = players.sort(() => Math.random() - 0.5);
        const auctionPlayers = shuffled.slice(0, lobby.squad_size * lobby.participants.length);

        // Initialize auction in Redis
        const participants = lobby.participants.map((p: any) => ({
            userId: p.user_id,
            budget: Number(lobby.budget),
        }));
        await AuctionService.initAuction(lobbyId, auctionPlayers.map((p: any) => p.id), participants);

        // Update lobby status
        await prisma.lobby.update({ where: { id: lobbyId }, data: { status: 'LIVE' } });

        // Create teams
        for (const p of lobby.participants) {
            await TeamService.createTeam(lobbyId, p.user_id);
        }

        // Emit auction started via sockets
        if (io) {
            io.to(lobbyId).emit('auction-started', {
                totalPlayers: auctionPlayers.length,
                budget: lobby.budget.toString(),
                squadSize: lobby.squad_size,
            });
        }

        // Wait for all players to connect before starting bids
        await AuctionService.setStatus(lobbyId, 'waiting_for_players');
        await redis.set(`auction:${lobbyId}:expected_players`, lobby.participants.length.toString());

        if (io) {
            io.to(lobbyId).emit('waiting-for-players', { connected: 0, total: lobby.participants.length });
        }

        // Safety timeout: start after 15 seconds regardless
        setTimeout(async () => {
            try {
                const currentStatus = await redis.get(`auction:${lobbyId}:status`);
                if (currentStatus === 'waiting_for_players') {
                    await AuctionService.setStatus(lobbyId, 'active');
                    await redis.del(`auction:${lobbyId}:expected_players`);
                    if (io) await startNextPlayerAuction(io, lobbyId);
                }
            } catch (err) {
                console.error('Safety timeout start error:', err);
            }
        }, 15000);

        res.json({ success: true, message: 'Auction started' });
    } catch (err: any) {
        console.error('REST start-auction error:', err);
        res.status(500).json({ error: err.message || 'Failed to start auction' });
    }
});

// Place bid (REST — eliminates socket dependency for bidding)
app.post('/api/auction/:lobbyId/bid', restBidLimiter, authMiddleware as any, async (req: any, res: any) => {
    try {
        const { AuctionService } = await import('./services/auctionService');
        const { prisma } = await import('./config/db');
        const lobbyId = req.params.lobbyId as string;
        const { amount } = req.body;
        const userId = req.user.userId as string;

        if (!amount || amount <= 0) { res.status(400).json({ error: 'Invalid bid amount' }); return; }

        const result = await AuctionService.placeBid(lobbyId, userId, amount);
        if (!result.success) { res.status(400).json({ error: result.error }); return; }

        const timerEnd = await AuctionService.getTimerEnd(lobbyId);
        const bidder = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } });

        // Persist bid to database for live feed polling
        const playerState = await AuctionService.getAuctionState(lobbyId);
        await prisma.bid.create({
            data: {
                lobby_id: lobbyId,
                player_id: playerState.currentPlayerId!,
                user_id: userId,
                amount: BigInt(amount),
            },
        });

        // Broadcast bid via sockets to all participants
        if (io) {
            io.to(lobbyId).emit('new-bid', {
                userId,
                username: bidder?.username || 'Player',
                amount,
                timerEnd,
            });
        }

        res.json({ success: true, timerEnd });
    } catch (err: any) {
        console.error('REST bid error:', err);
        res.status(500).json({ error: err.message || 'Failed to place bid' });
    }
});

// Setup Socket.io
io = setupSocketServer(server);

// Cleanup expired lobbies every 1 minute
setInterval(async () => {
    try {
        const { LobbyService } = await import('./services/lobbyService');
        const endedLobbies = await LobbyService.cleanupExpiredLobbies();
        if (endedLobbies.length > 0 && io) {
            endedLobbies.forEach(lobby => {
                io.to(lobby.id).emit('lobby-ended', { reason: 'Timed out' });
                console.log(`🧹 Cleaned up expired lobby: ${lobby.id} (${lobby.invite_code})`);
            });
        }
    } catch (err) {
        console.error('Lobby cleanup error:', err);
    }
}, 60 * 1000);

// Start server
server.listen(env.PORT, () => {
    console.log(`
  🏟️  Football Auction Server
  ━━━━━━━━━━━━━━━━━━━━━━━━━
  🌐 HTTP:   http://localhost:${env.PORT}
  🔌 WS:     ws://localhost:${env.PORT}
  📡 Health: http://localhost:${env.PORT}/api/health
  🌍 Env:    ${env.NODE_ENV}
  ━━━━━━━━━━━━━━━━━━━━━━━━━
  `);
});

export default server;
