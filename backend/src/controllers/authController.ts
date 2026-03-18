import { Router, Request, Response } from 'express';
import { AuthService } from '../services/authService';
import { authMiddleware, AuthRequest } from '../middlewares/authMiddleware';
import { prisma } from '../config/db';

// Username must be 3-20 chars, alphanumeric / underscore / hyphen / space only
// This prevents stored-XSS payloads from being saved into the database
const USERNAME_REGEX = /^[a-zA-Z0-9_\- ]{3,20}$/;

const router = Router();

// Guest Login
router.post('/guest-login', async (req: Request, res: Response): Promise<void> => {
    try {
        const { username, age } = req.body;

        if (!username || !age) {
            res.status(400).json({ error: 'Username and age are required' });
            return;
        }

        // Sanitize: strip leading/trailing whitespace
        const cleanUsername = (username as string).trim();

        // Validate username format — prevent stored XSS and injection
        if (!USERNAME_REGEX.test(cleanUsername)) {
            res.status(400).json({ error: 'Username must be 3-20 characters and contain only letters, numbers, spaces, hyphens, or underscores.' });
            return;
        }

        const ageNum = Number(age);
        if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 99) {
            res.status(400).json({ error: 'Age must be a whole number between 1 and 99.' });
            return;
        }

        const result = await AuthService.guestLogin(cleanUsername, ageNum);

        // Set refresh token as HTTP-only cookie
        res.cookie('refreshToken', result.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: '/api/auth',
        });

        res.status(200).json({
            user: result.user,
            accessToken: result.accessToken,
        });
    } catch (err: any) {
        res.status(400).json({ error: err.message });
    }
});

// Refresh token
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
    try {
        const token = req.cookies?.refreshToken;
        if (!token) {
            res.status(401).json({ error: 'Refresh token required' });
            return;
        }

        const tokens = await AuthService.refreshToken(token);

        res.cookie('refreshToken', tokens.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: '/api/auth',
        });

        res.json({ accessToken: tokens.accessToken });
    } catch (err: any) {
        res.status(401).json({ error: err.message });
    }
});

// Get current user
router.get('/me', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.userId },
            select: { id: true, username: true, email: true, created_at: true, age: true },
        });
        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }
        res.json({ user });
    } catch (err: any) {
        res.status(500).json({ error: 'Server error' });
    }
});

// Logout
router.post('/logout', (_req: Request, res: Response): void => {
    res.clearCookie('refreshToken', { path: '/api/auth' });
    res.json({ message: 'Logged out' });
});

export default router;
