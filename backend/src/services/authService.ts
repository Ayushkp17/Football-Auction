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
    static async guestLogin(username: string, age: number) {
        // Find existing user with this username or create a new one
        let user = await prisma.user.findUnique({
            where: { username },
            select: { id: true, username: true, email: true, created_at: true, age: true },
        });

        if (!user) {
            // Generate a dummy email
            const email = `guest_${Math.random().toString(36).substring(2, 9)}@arena.guest`;
            const dummy_password = Math.random().toString(36).substring(2, 12);
            const password_hash = await bcrypt.hash(dummy_password, SALT_ROUNDS);

            user = await prisma.user.create({
                data: { username, email, password_hash, age },
                select: { id: true, username: true, email: true, created_at: true, age: true },
            });
        } else {
            // If user exists, update age if provided
            user = await prisma.user.update({
                where: { id: user.id },
                data: { age },
                select: { id: true, username: true, email: true, created_at: true, age: true },
            });
        }

        const tokens = AuthService.generateTokens({ userId: user.id, username: user.username });
        return { user, ...tokens };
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
