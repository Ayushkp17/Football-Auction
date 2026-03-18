import { prisma } from '../config/db';
import { v4 as uuidv4 } from 'uuid';

export class LobbyService {
    static generateInviteCode(): string {
        return uuidv4().slice(0, 8).toUpperCase();
    }

    static async createLobby(
        hostId: string,
        sportType: 'FOOTBALL' | 'CRICKET',
        budget: number,
        squadSize: number,
        isPublic: boolean
    ) {
        const inviteCode = LobbyService.generateInviteCode();

        const lobby = await prisma.lobby.create({
            data: {
                host_id: hostId,
                sport_type: sportType,
                budget: BigInt(budget),
                squad_size: squadSize,
                invite_code: inviteCode,
                is_public: isPublic,
            },
            include: {
                host: { select: { id: true, username: true } },
            },
        });

        // Auto-add host as participant
        await prisma.lobbyParticipant.create({
            data: {
                lobby_id: lobby.id,
                user_id: hostId,
                remaining_budget: BigInt(budget),
            },
        });

        return {
            ...lobby,
            budget: lobby.budget.toString(),
        };
    }

    static async joinLobby(inviteCode: string, userId: string) {
        const lobby = await prisma.lobby.findUnique({
            where: { invite_code: inviteCode },
            include: {
                participants: true,
                host: { select: { id: true, username: true } },
            },
        });

        if (!lobby) throw new Error('Lobby not found');
        if (lobby.status !== 'WAITING') throw new Error('Lobby is not accepting players');
        if (lobby.participants.length >= 6) throw new Error('Lobby is full (max 6 players)');

        const alreadyIn = lobby.participants.find((p) => p.user_id === userId);
        if (alreadyIn) throw new Error('Already in this lobby');

        await prisma.lobbyParticipant.create({
            data: {
                lobby_id: lobby.id,
                user_id: userId,
                remaining_budget: lobby.budget,
            },
        });

        return {
            ...lobby,
            budget: lobby.budget.toString(),
        };
    }

    static async getPublicLobbies() {
        const lobbies = await prisma.lobby.findMany({
            where: { is_public: true, status: 'WAITING' },
            include: {
                host: { select: { id: true, username: true } },
                participants: {
                    include: { user: { select: { username: true } } },
                },
            },
            orderBy: { created_at: 'desc' },
            take: 20,
        });

        return lobbies.map((l) => ({
            ...l,
            budget: l.budget.toString(),
            participantCount: l.participants.length,
        }));
    }

    static async getLobbyById(lobbyId: string) {
        const lobby = await prisma.lobby.findUnique({
            where: { id: lobbyId },
            include: {
                host: { select: { id: true, username: true } },
                participants: {
                    include: {
                        user: { select: { username: true } },
                    },
                },
            },
        });

        if (!lobby) throw new Error('Lobby not found');

        return {
            ...lobby,
            budget: lobby.budget.toString(),
            participants: lobby.participants.map((p) => ({
                ...p,
                remaining_budget: p.remaining_budget.toString(),
            })),
        };
    }

    static async getLobbyByCode(code: string) {
        const lobby = await prisma.lobby.findUnique({
            where: { invite_code: code },
            include: {
                host: { select: { id: true, username: true } },
                participants: {
                    include: { user: { select: { username: true } } },
                },
            },
        });

        if (!lobby) throw new Error('Lobby not found');

        return {
            ...lobby,
            budget: lobby.budget.toString(),
        };
    }

    // Check if user already has an active lobby as host
    static async hasActiveLobby(userId: string): Promise<boolean> {
        const existing = await prisma.lobby.findFirst({
            where: {
                host_id: userId,
                status: { in: ['WAITING', 'LIVE'] },
            },
        });
        return !!existing;
    }

    // End a lobby (host only)
    static async endLobby(lobbyId: string, userId: string) {
        const lobby = await prisma.lobby.findUnique({ where: { id: lobbyId } });

        if (!lobby) throw new Error('Lobby not found');
        if (lobby.host_id !== userId) throw new Error('Only the host can end the lobby');
        if (lobby.status === 'ENDED' || lobby.status === 'COMPLETED') {
            throw new Error('Lobby is already ended');
        }

        await prisma.lobby.update({
            where: { id: lobbyId },
            data: { status: 'ENDED' },
        });

        // Clean up Redis
        const { redis } = await import('../config/redis');
        const keys = await redis.keys(`auction:${lobbyId}:*`);
        if (keys.length > 0) await redis.del(...keys);

        return lobby;
    }

    static async cleanupExpiredLobbies() {
        const tenMinutesAgo = new Date(Date.now() - 10 * 1000 * 60);

        const expired = await prisma.lobby.findMany({
            where: {
                status: 'WAITING',
                created_at: { lt: tenMinutesAgo }
            }
        });

        if (expired.length > 0) {
            const ids = expired.map(l => l.id);
            await prisma.lobby.updateMany({
                where: { id: { in: ids } },
                data: { status: 'ENDED' }
            });
            
            // Clean up Redis state for each lobby
            const { redis } = await import('../config/redis');
            for (const id of ids) {
                const keys = await redis.keys(`auction:${id}:*`);
                if (keys.length > 0) await redis.del(...keys);
            }
            
            console.log(`🧹 Cleaned up ${expired.length} expired lobbies.`);
        }
        
        return expired;
    }
}
