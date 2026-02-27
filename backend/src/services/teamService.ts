import { prisma } from '../config/db';

// Position limits for a 15-player squad
const POSITION_LIMITS: Record<string, number> = {
    GK: 2,
    DEF: 5,
    MID: 5,
    FWD: 4,
};

export class TeamService {
    static async createTeam(lobbyId: string, userId: string) {
        return prisma.team.upsert({
            where: { lobby_id_user_id: { lobby_id: lobbyId, user_id: userId } },
            create: { lobby_id: lobbyId, user_id: userId },
            update: {},
        });
    }

    static async addPlayerToTeam(teamId: string, playerId: string, priceBought: number) {
        return prisma.teamPlayer.create({
            data: {
                team_id: teamId,
                player_id: playerId,
                price_bought: BigInt(priceBought),
            },
        });
    }

    static checkPositionLimit(position: string, currentPositions: Record<string, number>): boolean {
        const limit = POSITION_LIMITS[position] || 3;
        const current = currentPositions[position] || 0;
        return current < limit;
    }

    static getPositionLimits(): Record<string, number> {
        return { ...POSITION_LIMITS };
    }

    static async getTeamsForLobby(lobbyId: string) {
        return prisma.team.findMany({
            where: { lobby_id: lobbyId },
            include: {
                user: { select: { id: true, username: true } },
                players: {
                    include: {
                        player: true,
                    },
                },
            },
        });
    }

    static async getSquadRating(teamId: string): Promise<number> {
        const teamPlayers = await prisma.teamPlayer.findMany({
            where: { team_id: teamId },
            include: { player: true },
        });

        if (teamPlayers.length === 0) return 0;

        const totalRating = teamPlayers.reduce((sum: number, tp: { player: { rating: number } }) => sum + tp.player.rating, 0);
        return Math.round(totalRating / teamPlayers.length);
    }

    // Basic match simulation based on squad ratings
    static simulateMatch(teamARating: number, teamBRating: number): { goalsA: number; goalsB: number } {
        const ratingDiff = teamARating - teamBRating;
        const baseGoals = 1.5;

        const goalsA = Math.max(0, Math.round(baseGoals + ratingDiff / 30 + (Math.random() * 2 - 1)));
        const goalsB = Math.max(0, Math.round(baseGoals - ratingDiff / 30 + (Math.random() * 2 - 1)));

        return { goalsA, goalsB };
    }
}
