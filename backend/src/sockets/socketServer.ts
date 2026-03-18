import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { AuthService } from '../services/authService';
import { AuctionService } from '../services/auctionService';
import { TeamService } from '../services/teamService';
import { checkBidRateLimit } from '../middlewares/rateLimiter';
import { prisma } from '../config/db';
import { redis } from '../config/redis';
import { env } from '../config/env';

interface AuctionSocket extends Socket {
    userId?: string;
    username?: string;
    lobbyId?: string;
}

// Active auction timers
const auctionTimers: Map<string, NodeJS.Timeout> = new Map();

export function setupSocketServer(httpServer: HTTPServer): SocketServer {
    const io = new SocketServer(httpServer, {
        cors: {
            origin: function (origin, callback) {
                // Only allow all origins in explicit development mode
                if (env.NODE_ENV === 'development') {
                    callback(null, true);
                } else if (!origin || origin === env.FRONTEND_URL) {
                    callback(null, true);
                } else {
                    callback(new Error(`CORS blocked origin: ${origin}`));
                }
            },
            methods: ['GET', 'POST'],
            credentials: true,
        },
        pingTimeout: 60000,
        pingInterval: 25000,
    });

    // JWT authentication middleware for sockets
    io.use(async (socket: AuctionSocket, next: (err?: Error) => void) => {
        try {
            const token = socket.handshake.auth?.token;
            if (!token) {
                return next(new Error('Authentication required'));
            }
            const payload = AuthService.verifyAccessToken(token);
            socket.userId = payload.userId;
            socket.username = payload.username;
            next();
        } catch {
            next(new Error('Invalid token'));
        }
    });

    io.on('connection', (socket: AuctionSocket) => {
        console.log(`🔌 Socket connected: ${socket.username} (${socket.id})`);

        // Join a lobby room
        socket.on('join-lobby', async (lobbyId: string) => {
            try {
                // Verify user is participant
                const participant = await prisma.lobbyParticipant.findFirst({
                    where: { lobby_id: lobbyId, user_id: socket.userId! },
                });
                if (!participant) {
                    socket.emit('error', { message: 'You are not in this lobby' });
                    return;
                }

                // Check if user already has a connection
                const existingSocket = await AuctionService.getConnectedUser(lobbyId, socket.userId!);
                if (existingSocket && existingSocket !== socket.id) {
                    // Disconnect the old socket
                    const oldSocket = io.sockets.sockets.get(existingSocket);
                    if (oldSocket) {
                        oldSocket.emit('error', { message: 'Connected from another tab' });
                        oldSocket.disconnect(true);
                    }
                }

                socket.lobbyId = lobbyId;
                socket.join(lobbyId);
                await AuctionService.addConnectedUser(lobbyId, socket.userId!, socket.id);

                // Notify room
                io.to(lobbyId).emit('user-joined', {
                    userId: socket.userId,
                    username: socket.username,
                });

                // Send current auction state if auction is active
                const state = await AuctionService.getAuctionState(lobbyId);
                if (state.status === 'active' && state.currentPlayerId) {
                    const player = await prisma.player.findUnique({ where: { id: state.currentPlayerId } });
                    const lobby = await prisma.lobby.findUnique({ where: { id: lobbyId }, select: { budget: true } });
                    const scaleFactor = lobby ? Number(lobby.budget) / 100000000 : 1;
                    const adjustedBasePrice = player ? Math.round(Number(player.base_price) * scaleFactor) : 0;
                    
                    const budget = await AuctionService.getBudget(lobbyId, socket.userId!);
                    socket.emit('auction-state', {
                        initialBudget: lobby?.budget.toString(),
                        currentPlayer: player ? {
                            id: player.id,
                            name: player.name,
                            position: player.position,
                            rating: player.rating,
                            base_price: adjustedBasePrice.toString(),
                            league: player.league,
                        } : null,
                        highestBid: state.highestBid,
                        highestBidder: state.highestBidder,
                        timerEnd: state.timerEnd,
                        remainingBudget: budget,
                    });
                }

                console.log(`👤 ${socket.username} joined lobby ${lobbyId}`);

                // Check if we're waiting for all players to join the auction
                const auctionStatus = await redis.get(`auction:${lobbyId}:status`);
                if (auctionStatus === 'waiting_for_players') {
                    const connectedCount = await AuctionService.getConnectedCount(lobbyId);
                    const expectedStr = await redis.get(`auction:${lobbyId}:expected_players`);
                    const expectedCount = parseInt(expectedStr || '0', 10);

                    // Broadcast player progress to everyone
                    io.to(lobbyId).emit('waiting-for-players', {
                        connected: connectedCount,
                        total: expectedCount,
                    });

                    // All players connected — start the auction!
                    if (connectedCount >= expectedCount && expectedCount >= 1) {
                        await AuctionService.setStatus(lobbyId, 'active');
                        await redis.del(`auction:${lobbyId}:expected_players`);
                        await startNextPlayerAuction(io, lobbyId);
                    }
                }

                // Send initial end-vote totals to the newly connected user
                if (auctionStatus === 'active' || auctionStatus === 'waiting_for_players') {
                    const connectedCount = await AuctionService.getConnectedCount(lobbyId);
                    const { count: voteCount, voters } = await AuctionService.getEndVotes(lobbyId);
                    socket.emit('end-vote-update', {
                        voteCount,
                        totalNeeded: connectedCount,
                        voters,
                    });
                }

            } catch (err: any) {
                socket.emit('error', { message: err.message });
            }
        });

        // Start auction (host only)
        socket.on('start-auction', async (lobbyId: string) => {
            try {
                const lobby = await prisma.lobby.findUnique({
                    where: { id: lobbyId },
                    include: { participants: true },
                });

                if (!lobby) {
                    socket.emit('error', { message: 'Lobby not found' });
                    return;
                }
                if (lobby.host_id !== socket.userId) {
                    socket.emit('error', { message: 'Only the host can start the auction' });
                    return;
                }
                if (lobby.status !== 'WAITING') {
                    socket.emit('error', { message: 'Auction already started or completed' });
                    return;
                }
                if (lobby.participants.length < 2) {
                    socket.emit('error', { message: 'Need at least 2 players to start' });
                    return;
                }

                // Get all football players and shuffle them
                const players = await prisma.player.findMany({
                    where: { sport: 'FOOTBALL' },
                });

                const shuffled = players.sort(() => Math.random() - 0.5);
                const auctionPlayers = shuffled.slice(0, lobby.squad_size * lobby.participants.length);

                // Initialize auction in Redis
                const participants = lobby.participants.map((p: { user_id: string }) => ({
                    userId: p.user_id,
                    budget: Number(lobby.budget),
                }));
                await AuctionService.initAuction(lobbyId, auctionPlayers.map((p: { id: string }) => p.id), participants);

                // Update lobby status
                await prisma.lobby.update({
                    where: { id: lobbyId },
                    data: { status: 'LIVE' },
                });

                // Create teams for all participants
                for (const p of lobby.participants) {
                    await TeamService.createTeam(lobbyId, p.user_id);
                }

                // Emit auction started
                io.to(lobbyId).emit('auction-started', {
                    totalPlayers: auctionPlayers.length,
                    budget: lobby.budget.toString(),
                    squadSize: lobby.squad_size,
                });

                // DON'T start bidding yet — wait for all players to connect to the auction page
                await AuctionService.setStatus(lobbyId, 'waiting_for_players');
                await redis.set(`auction:${lobbyId}:expected_players`, lobby.participants.length.toString());

                // Emit waiting status
                io.to(lobbyId).emit('waiting-for-players', {
                    connected: 0,
                    total: lobby.participants.length,
                });

                // Safety timeout: start after 15 seconds regardless
                setTimeout(async () => {
                    try {
                        const currentStatus = await redis.get(`auction:${lobbyId}:status`);
                        if (currentStatus === 'waiting_for_players') {
                            await AuctionService.setStatus(lobbyId, 'active');
                            await redis.del(`auction:${lobbyId}:expected_players`);
                            await startNextPlayerAuction(io, lobbyId);
                        }
                    } catch (err) {
                        console.error('Safety timeout start error:', err);
                    }
                }, 15000);

            } catch (err: any) {
                console.error('Start auction error:', err);
                socket.emit('error', { message: 'Failed to start auction' });
            }
        });

        // Place bid
        socket.on('place-bid', async (data: { lobbyId: string; amount: number }) => {
            try {
                const { lobbyId, amount } = data;

                if (!socket.userId || !lobbyId) {
                    socket.emit('error', { message: 'Invalid bid request' });
                    return;
                }

                // Rate limit
                if (!checkBidRateLimit(socket.userId)) {
                    socket.emit('error', { message: 'Bidding too fast. Slow down!' });
                    return;
                }

                // Place bid atomically
                const result = await AuctionService.placeBid(lobbyId, socket.userId, amount);

                if (!result.success) {
                    socket.emit('bid-rejected', { error: result.error });
                    return;
                }

                // Get updated timer
                const timerEnd = await AuctionService.getTimerEnd(lobbyId);

                // Persist bid to database for live feed polling
                await prisma.bid.create({
                    data: {
                        lobby_id: lobbyId,
                        player_id: (await AuctionService.getAuctionState(lobbyId)).currentPlayerId!,
                        user_id: socket.userId,
                        amount: BigInt(amount),
                    },
                });

                // Broadcast new bid to all in lobby
                io.to(lobbyId).emit('new-bid', {
                    userId: socket.userId,
                    username: socket.username,
                    amount,
                    timerEnd,
                });

            } catch (err: any) {
                socket.emit('error', { message: 'Bid failed' });
            }
        });

        // Vote to end auction
        socket.on('vote-end-auction', async (lobbyId: string) => {
            try {
                if (!socket.userId) return;

                const state = await AuctionService.getAuctionState(lobbyId);
                if (state.status !== 'active') {
                    socket.emit('error', { message: 'Auction is not active' });
                    return;
                }

                const voteCount = await AuctionService.voteToEnd(lobbyId, socket.userId);
                const totalConnected = await AuctionService.getConnectedCount(lobbyId);
                const { voters } = await AuctionService.getEndVotes(lobbyId);

                // Broadcast vote update to everyone in the lobby
                io.to(lobbyId).emit('end-vote-update', {
                    voteCount,
                    totalNeeded: totalConnected,
                    voters,
                });

                // If all players voted, end the auction
                if (voteCount >= totalConnected && totalConnected >= 1) {
                    // Clear any running timer
                    const existingTimer = auctionTimers.get(lobbyId);
                    if (existingTimer) {
                        clearInterval(existingTimer);
                        auctionTimers.delete(lobbyId);
                    }

                    await AuctionService.clearEndVotes(lobbyId);
                    await completeAuction(io, lobbyId);
                }
            } catch (err: any) {
                socket.emit('error', { message: 'Vote failed' });
            }
        });

        // Cancel end-auction vote
        socket.on('cancel-end-vote', async (lobbyId: string) => {
            try {
                if (!socket.userId) return;

                const voteCount = await AuctionService.removeEndVote(lobbyId, socket.userId);
                const totalConnected = await AuctionService.getConnectedCount(lobbyId);
                const { voters } = await AuctionService.getEndVotes(lobbyId);

                io.to(lobbyId).emit('end-vote-update', {
                    voteCount,
                    totalNeeded: totalConnected,
                    voters,
                });
            } catch (err: any) {
                socket.emit('error', { message: 'Cancel vote failed' });
            }
        });

        // Disconnect
        socket.on('disconnect', async () => {
            if (socket.lobbyId && socket.userId) {
                await AuctionService.removeConnectedUser(socket.lobbyId, socket.userId);
                // Remove end-auction vote if player disconnects
                await AuctionService.removeEndVote(socket.lobbyId, socket.userId);

                io.to(socket.lobbyId).emit('user-left', {
                    userId: socket.userId,
                    username: socket.username,
                });

                // Update vote count for remaining players
                const totalParticipants = await AuctionService.getParticipantCount(socket.lobbyId);
                const { count: voteCount, voters: endVoters } = await AuctionService.getEndVotes(socket.lobbyId);
                const { count: skipCount, voters: skipVoters } = await AuctionService.getSkipVotes(socket.lobbyId);

                if (totalParticipants > 0) {
                    io.to(socket.lobbyId).emit('end-vote-update', {
                        voteCount,
                        totalNeeded: totalParticipants,
                        voters: endVoters,
                    });
                    io.to(socket.lobbyId).emit('skip-vote-update', {
                        count: skipCount,
                        needed: totalParticipants,
                        voters: skipVoters,
                    });
                }
            }
            console.log(`🔌 Socket disconnected: ${socket.username}`);
        });
    });

    return io;
}

// Start auctioning the next player
export async function startNextPlayerAuction(io: SocketServer, lobbyId: string) {
    const playerQueue = await AuctionService.getPlayerQueue(lobbyId);
    const currentIndex = await AuctionService.getNextPlayerIndex(lobbyId);

    if (currentIndex >= playerQueue.length) {
        // Auction complete
        await completeAuction(io, lobbyId);
        return;
    }

    const playerId = playerQueue[currentIndex];
    const player = await prisma.player.findUnique({ where: { id: playerId } });

    if (!player) {
        // Skip missing player
        await AuctionService.incrementPlayerIndex(lobbyId);
        await startNextPlayerAuction(io, lobbyId);
        return;
    }

    // Fetch lobby to calculate scaled base price
    const lobby = await prisma.lobby.findUnique({
        where: { id: lobbyId },
        include: { participants: true },
    });
    const scaleFactor = lobby ? Number(lobby.budget) / 100000000 : 1;
    const adjustedBasePrice = Math.round(Number(player.base_price) * scaleFactor);

    // Set player in Redis with adjusted price
    const timerEnd = await AuctionService.setCurrentPlayer(lobbyId, playerId, adjustedBasePrice);

    // Emit player-up event
    const userIds = lobby?.participants.map((p: { user_id: string }) => p.user_id) || [];
    const budgets = await AuctionService.getAllBudgets(lobbyId, userIds);

    io.to(lobbyId).emit('player-up', {
        initialBudget: lobby?.budget.toString(),
        player: {
            id: player.id,
            name: player.name,
            position: player.position,
            rating: player.rating,
            base_price: adjustedBasePrice.toString(),
            league: player.league,
        },
        currentIndex: currentIndex + 1,
        totalPlayers: playerQueue.length,
        timerEnd,
        budgets,
    });

    // Start server-side timer
    startAuctionTimer(io, lobbyId);
}

// Server-authoritative timer
export async function startAuctionTimer(io: SocketServer, lobbyId: string) {
    // Clear any existing timer
    const existingTimer = auctionTimers.get(lobbyId);
    if (existingTimer) clearInterval(existingTimer);

    const timer = setInterval(async () => {
        try {
            const state = await AuctionService.getAuctionState(lobbyId);
            const now = Date.now();

            if (state.status !== 'active') {
                clearInterval(timer);
                auctionTimers.delete(lobbyId);
                return;
            }

            const remaining = Math.max(0, state.timerEnd - now);

            // Emit timer update
            io.to(lobbyId).emit('timer-update', {
                remaining: Math.ceil(remaining / 1000),
                timerEnd: state.timerEnd,
            });

            // Timer expired
            if (remaining <= 0) {
                clearInterval(timer);
                auctionTimers.delete(lobbyId);

                if (state.highestBidder && state.highestBidder !== '') {
                    // Player sold
                    await sellPlayer(io, lobbyId, state.currentPlayerId!, state.highestBidder, state.highestBid);
                } else {
                    // No bids - skip player
                    const result = { type: 'skipped', player: state.currentPlayerId };
                    await AuctionService.setLastResult(lobbyId, result);
                    io.to(lobbyId).emit('player-skipped', {
                        playerId: state.currentPlayerId,
                    });
                }

                // Move to next player (index increment is now inside startNextPlayerAuction or handled more carefully)
                // We keep the player index AS IS for the duration of the transition so the UI doesn't jump

                // Small delay before next player (increased to 5s for ngrok reliability)
                setTimeout(() => {
                    AuctionService.incrementPlayerIndex(lobbyId).then(() => {
                        startNextPlayerAuction(io, lobbyId);
                    });
                }, 5000);
            }
        } catch (err) {
            console.error('Timer error:', err);
            clearInterval(timer);
            auctionTimers.delete(lobbyId);
        }
    }, 1000);

    auctionTimers.set(lobbyId, timer);
}

// Sell player to highest bidder
export async function sellPlayer(
    io: SocketServer,
    lobbyId: string,
    playerId: string,
    userId: string,
    price: number
) {
    const player = await prisma.player.findUnique({ where: { id: playerId } });
    if (!player) return;

    // Deduct budget
    await AuctionService.deductBudget(lobbyId, userId, price);

    // Track position
    await AuctionService.addPositionToUser(lobbyId, userId, player.position);

    // Mark sold in Redis
    await AuctionService.markPlayerSold(lobbyId, playerId, userId, price);

    // Save persistent result for ngrok fallback
    await AuctionService.setLastResult(lobbyId, {
        type: 'sold',
        player: { id: player.id, name: player.name },
        buyer: { userId, username: (await prisma.user.findUnique({ where: { id: userId }, select: { username: true } }))?.username || 'Unknown' },
        price
    });

    // Save to database
    const team = await prisma.team.findUnique({
        where: { lobby_id_user_id: { lobby_id: lobbyId, user_id: userId } },
    });
    if (team) {
        await TeamService.addPlayerToTeam(team.id, playerId, price);
    }

    // Save bid record
    await prisma.bid.create({
        data: {
            lobby_id: lobbyId,
            player_id: playerId,
            user_id: userId,
            amount: BigInt(price),
        },
    });

    // Get buyer username
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { username: true },
    });

    // Get updated budget
    const remainingBudget = await AuctionService.getBudget(lobbyId, userId);

    // Emit player sold
    io.to(lobbyId).emit('player-sold', {
        player: {
            id: player.id,
            name: player.name,
            position: player.position,
            rating: player.rating,
            league: player.league,
        },
        buyer: {
            userId,
            username: user?.username || 'Unknown',
        },
        price,
        remainingBudget,
    });
}

// Complete auction
export async function completeAuction(io: SocketServer, lobbyId: string) {
    try {
        // Guard: Check if already completed
        const existingStatus = await AuctionService.getStatus(lobbyId);
        if (existingStatus === 'completed') return;

        // Update lobby status
        await prisma.lobby.update({
            where: { id: lobbyId },
            data: { status: 'COMPLETED' },
        });

        // Set Redis status
        await AuctionService.setStatus(lobbyId, 'completed');

        // Get teams and calculate ratings
        const teams = await TeamService.getTeamsForLobby(lobbyId);
        const leaderboard = [];

        for (const team of teams) {
            const rating = await TeamService.getSquadRating(team.id);
            leaderboard.push({
                userId: team.user_id,
                username: team.user.username,
                squadRating: rating,
                playerCount: team.players.length,
                players: team.players.map((tp: any) => ({
                    name: tp.player.name,
                    position: tp.player.position,
                    rating: tp.player.rating,
                    priceBought: tp.price_bought.toString(),
                    league: tp.player.league,
                })),
            });
        }

        // Sort by squad rating
        leaderboard.sort((a, b) => b.squadRating - a.squadRating);

        // Simple match simulation if 2+ teams
        let matchResults = null;
        if (leaderboard.length >= 2) {
            matchResults = TeamService.simulateMatch(
                leaderboard[0].squadRating,
                leaderboard[1].squadRating
            );
        }

        const matchResultsData = matchResults ? {
            teamA: leaderboard[0].username,
            teamB: leaderboard[1].username,
            goalsA: matchResults.goalsA,
            goalsB: matchResults.goalsB,
        } : null;

        if (matchResultsData) {
            await redis.set(`auction:${lobbyId}:match_results`, JSON.stringify(matchResultsData));
        }

        io.to(lobbyId).emit('auction-complete', {
            leaderboard,
            matchResults: matchResultsData,
        });

        // Clean up Redis after delay
        setTimeout(() => AuctionService.cleanupAuction(lobbyId), 60000);

    } catch (err) {
        console.error('Complete auction error:', err);
    }
}
