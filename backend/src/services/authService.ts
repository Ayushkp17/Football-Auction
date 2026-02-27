import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { env } from '../config/env';

const SALT_ROUNDS = 12;

export interface TokenPayload {
    userId: string;
    username: string;
}

export class AuthService {
    static async register(username: string, email: string, password: string) {
        const existing = await prisma.user.findFirst({
            where: { OR: [{ email }, { username }] },
        });
        if (existing) {
            throw new Error(existing.email === email ? 'Email already registered' : 'Username already taken');
        }

        const password_hash = await bcrypt.hash(password, SALT_ROUNDS);
        const user = await prisma.user.create({
            data: { username, email: email.toLowerCase(), password_hash },
            select: { id: true, username: true, email: true, created_at: true },
        });

        const tokens = AuthService.generateTokens({ userId: user.id, username: user.username });
        return { user, ...tokens };
    }

    static async login(email: string, password: string) {
        const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
        if (!user) throw new Error('Invalid credentials');

        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) throw new Error('Invalid credentials');

        const tokens = AuthService.generateTokens({ userId: user.id, username: user.username });
        return {
            user: { id: user.id, username: user.username, email: user.email, created_at: user.created_at },
            ...tokens,
        };
    }

    static async refreshToken(token: string) {
        try {
            const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
            const user = await prisma.user.findUnique({
                where: { id: payload.userId },
                select: { id: true, username: true, email: true },
            });
            if (!user) throw new Error('User not found');

            return AuthService.generateTokens({ userId: user.id, username: user.username });
        } catch {
            throw new Error('Invalid refresh token');
        }
    }

    static generateTokens(payload: TokenPayload) {
        const data = { userId: payload.userId, username: payload.username };
        const accessToken = jwt.sign(data, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRY } as jwt.SignOptions);
        const refreshToken = jwt.sign(data, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRY } as jwt.SignOptions);
        return { accessToken, refreshToken };
    }

    static verifyAccessToken(token: string): TokenPayload {
        return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    }
}
