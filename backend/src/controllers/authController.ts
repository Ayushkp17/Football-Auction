import { Router, Request, Response } from 'express';
import { AuthService } from '../services/authService';
import { loginLimiter, registerLimiter } from '../middlewares/rateLimiter';
import { authMiddleware, AuthRequest } from '../middlewares/authMiddleware';
import { prisma } from '../config/db';

const router = Router();

// Register
router.post('/register', registerLimiter, async (req: Request, res: Response): Promise<void> => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            res.status(400).json({ error: 'Username, email, and password are required' });
            return;
        }
        if (password.length < 6) {
            res.status(400).json({ error: 'Password must be at least 6 characters' });
            return;
        }
        if (username.length < 3 || username.length > 20) {
            res.status(400).json({ error: 'Username must be 3-20 characters' });
            return;
        }

        const result = await AuthService.register(username, email, password);

        // Set refresh token as HTTP-only cookie
        res.cookie('refreshToken', result.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
            path: '/api/auth',
        });

        res.status(201).json({
            user: result.user,
            accessToken: result.accessToken,
        });
    } catch (err: any) {
        res.status(400).json({ error: err.message });
    }
});

// Login
router.post('/login', loginLimiter, async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            res.status(400).json({ error: 'Email and password are required' });
            return;
        }

        const result = await AuthService.login(email, password);

        res.cookie('refreshToken', result.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: '/api/auth',
        });

        res.json({
            user: result.user,
            accessToken: result.accessToken,
        });
    } catch (err: any) {
        res.status(401).json({ error: err.message });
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
            sameSite: 'lax',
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
            select: { id: true, username: true, email: true, created_at: true },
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
