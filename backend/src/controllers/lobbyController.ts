import { Router, Response } from 'express';
import { authMiddleware, AuthRequest } from '../middlewares/authMiddleware';
import { LobbyService } from '../services/lobbyService';

const router = Router();

// Create lobby
router.post('/', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { sportType = 'FOOTBALL', budget = 100000000, squadSize = 15, isPublic = true } = req.body;

        // One lobby per player
        const hasActive = await LobbyService.hasActiveLobby(req.user!.userId);
        if (hasActive) {
            res.status(400).json({ error: 'You already have an active lobby. End it before creating a new one.' });
            return;
        }

        if (budget < 10000000 || budget > 500000000) {
            res.status(400).json({ error: 'Budget must be between 10M and 500M' });
            return;
        }
        if (squadSize < 5 || squadSize > 25) {
            res.status(400).json({ error: 'Squad size must be between 5 and 25' });
            return;
        }

        const lobby = await LobbyService.createLobby(
            req.user!.userId,
            sportType,
            budget,
            squadSize,
            isPublic
        );

        res.status(201).json({ lobby });
    } catch (err: any) {
        res.status(400).json({ error: err.message });
    }
});

// List public lobbies
router.get('/', authMiddleware, async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lobbies = await LobbyService.getPublicLobbies();
        res.json({ lobbies });
    } catch (err: any) {
        res.status(500).json({ error: 'Failed to fetch lobbies' });
    }
});

// Get lobby by ID
router.get('/:id', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lobby = await LobbyService.getLobbyById(req.params.id as string);
        res.json({ lobby });
    } catch (err: any) {
        res.status(404).json({ error: err.message });
    }
});

// Join lobby by invite code
router.post('/:code/join', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lobby = await LobbyService.joinLobby(req.params.code as string, req.user!.userId);

        // Emit socket event so existing lobby members see the new player in real-time
        const { io } = await import('../server');
        if (io) {
            const user = await (await import('../config/db')).prisma.user.findUnique({
                where: { id: req.user!.userId },
                select: { username: true },
            });
            io.to(lobby.id).emit('participant-joined', {
                userId: req.user!.userId,
                username: user?.username || 'Player',
            });
        }

        res.json({ lobby });
    } catch (err: any) {
        res.status(400).json({ error: err.message });
    }
});

// End lobby (host only)
router.post('/:id/end', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const lobby = await LobbyService.endLobby(req.params.id as string, req.user!.userId);

        // Emit socket event to redirect all participants
        const { io } = await import('../server');
        if (io) {
            io.to(lobby.id).emit('lobby-ended', { message: 'The host has ended this lobby.' });
        }

        res.json({ success: true });
    } catch (err: any) {
        res.status(400).json({ error: err.message });
    }
});

export default router;
