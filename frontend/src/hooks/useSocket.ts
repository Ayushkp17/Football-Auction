'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { api } from '@/lib/api';

export function useSocket() {
    const socketRef = useRef<Socket | null>(null);

    const connect = useCallback(() => {
        // Reuse existing socket if it exists (even if still connecting)
        if (socketRef.current) {
            if (socketRef.current.connected || socketRef.current.active) {
                return socketRef.current;
            }
            // Socket exists but is dead, clean it up
            socketRef.current.disconnect();
            socketRef.current = null;
        }

        const token = api.getToken();
        if (!token) return null;

        // If we're on localhost, connect directly to backend
        // If we're on a remote host (ngrok), use polling through the Next.js proxy
        const isLocalhost = typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

        const socket = isLocalhost
            ? io('http://localhost:4000', {
                auth: { token },
                transports: ['websocket', 'polling'],
                reconnection: true,
                reconnectionAttempts: 10,
                reconnectionDelay: 1000,
            })
            : io(window.location.origin, {
                auth: { token },
                transports: ['polling'],  // polling only — Next.js rewrites can't proxy WebSocket upgrades
                reconnection: true,
                reconnectionAttempts: 10,
                reconnectionDelay: 1000,
            });

        socket.on('connect', () => {
            console.log('🔌 Socket connected successfully via', socket.io.engine.transport.name);
        });

        socket.on('disconnect', (reason: string) => {
            console.log('🔌 Socket disconnected:', reason);
            if (reason === 'io server disconnect') {
                // the disconnection was initiated by the server, you need to reconnect manually
                socket.connect();
            }
        });

        socket.on('connect_error', (err: Error) => {
            console.error('🔌 Socket connection error:', err.message);
            console.log('🔌 Current transport attempt:', socket.io.engine.transport?.name || 'unknown');
            console.log('🔌 Socket auth token present:', !!token);
        });

        socketRef.current = socket;
        return socket;
    }, []);

    const disconnect = useCallback(() => {
        if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            disconnect();
        };
    }, [disconnect]);

    return {
        socket: socketRef.current,
        connect,
        disconnect,
    };
}
