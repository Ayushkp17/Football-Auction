'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { api } from '@/lib/api';
import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function LobbyPage() {
    const params = useParams();
    const lobbyId = params.id as string;
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const { connect } = useSocket();
    const [lobby, setLobby] = useState<any>(null);
    const [participants, setParticipants] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState('');
    const [startingAuction, setStartingAuction] = useState(false);
    const [showEndConfirm, setShowEndConfirm] = useState(false);
    const [lobbyEndedMsg, setLobbyEndedMsg] = useState('');
    const [isEnding, setIsEnding] = useState(false);
    const [currentTime, setCurrentTime] = useState(Date.now());
    const pollRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const getTimeRemaining = (createdAt: string) => {
        const start = new Date(createdAt).getTime();
        const limit = 10 * 60 * 1000; // 10 minutes
        const remaining = Math.max(0, limit - (currentTime - start));
        
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        
        return { 
            text: `${minutes}:${seconds.toString().padStart(2, '0')}`,
            isExpired: remaining <= 0,
            isUrgent: remaining < 2 * 60 * 1000 // Under 2 mins
        };
    };

    const loadLobby = useCallback(async () => {
        try {
            const data = await api.getLobby(lobbyId);
            setLobby(data.lobby);
            setParticipants(data.lobby.participants || []);
            return data.lobby;
        } catch (err: any) {
            setError(err.message);
            return null;
        } finally {
            setLoading(false);
        }
    }, [lobbyId]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/');
            return;
        }
        if (user) {
            loadLobby();
        }
    }, [user, authLoading, loadLobby, router]);

    // Poll lobby status frequently as a reliable fallback for ngrok/remote users
    useEffect(() => {
        if (!lobby || !user) return;

        console.log(`📡 Lobby status monitor active for ${lobbyId}. Current status: ${lobby.status}`);

        // Redirect immediately if status changed
        const checkStatus = async () => {
            try {
                const data = await api.getLobby(lobbyId);
                const currentStatus = data.lobby.status;

                if (currentStatus === 'LIVE') {
                    console.log('🚀 Auction is LIVE! Redirecting...');
                    if (pollRef.current) clearInterval(pollRef.current);
                    router.push(`/auction/${lobbyId}`);
                } else if (currentStatus === 'COMPLETED' || currentStatus === 'ENDED') {
                    console.log(`🏁 Lobby ${currentStatus}. Redirecting...`);
                    if (pollRef.current) clearInterval(pollRef.current);
                    router.push(currentStatus === 'COMPLETED' ? `/results/${lobbyId}` : '/lobbies');
                }

                setParticipants(data.lobby.participants || []);
            } catch (err) {
                console.error('❌ Lobby poll error:', err);
            }
        };

        // Check immediately
        checkStatus();

        // Then poll every 2 seconds
        pollRef.current = setInterval(checkStatus, 2000);

        return () => {
            if (pollRef.current) clearInterval(pollRef.current);
        };
    }, [lobby?.status, user, lobbyId, router]);

    useEffect(() => {
        if (!lobby || !user) return;

        const socket = connect();
        if (!socket) return;

        socket.emit('join-lobby', lobbyId);

        socket.on('user-joined', (data: any) => {
            setParticipants((prev) => {
                const exists = prev.some((p: any) => p.user_id === data.userId);
                if (exists) return prev;
                return [...prev, { user_id: data.userId, user: { username: data.username } }];
            });
        });

        // Listen for REST API joins (player joined from lobbies list page)
        socket.on('participant-joined', (data: any) => {
            setParticipants((prev) => {
                const exists = prev.some((p: any) => p.user_id === data.userId);
                if (exists) return prev;
                return [...prev, { user_id: data.userId, user: { username: data.username } }];
            });
        });

        socket.on('user-left', (data: any) => {
            setParticipants((prev) => prev.filter((p: any) => p.user_id !== data.userId));
        });

        socket.on('auction-started', () => {
            router.push(`/auction/${lobbyId}`);
        });

        socket.on('lobby-ended', (data: any) => {
            setLobbyEndedMsg(data?.reason === 'Timed out' 
                ? 'This lobby has expired due to inactivity.' 
                : 'The host has ended this lobby.');
            // Don't redirect immediately, let user see the message
        });

        socket.on('error', (data: any) => {
            setError(data.message);
        });

        return () => {
            socket.off('user-joined');
            socket.off('participant-joined');
            socket.off('user-left');
            socket.off('auction-started');
            socket.off('lobby-ended');
            socket.off('error');
        };
    }, [lobby, user, lobbyId, connect, router]);

    const handleCopy = () => {
        navigator.clipboard.writeText(lobby.invite_code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleStartAuction = async () => {
        setStartingAuction(true);
        setError('');
        try {
            await api.startAuction(lobbyId);
            // The socket 'auction-started' event will redirect all players.
            // Fallback: if socket event doesn't arrive in 3s, redirect directly.
            setTimeout(() => {
                router.push(`/auction/${lobbyId}`);
            }, 3000);
        } catch (err: any) {
            setError(err.message || 'Failed to start auction');
            setStartingAuction(false);
        }
    };

    const handleEndLobby = async () => {
        setShowEndConfirm(true);
    };

    const confirmEndLobby = async () => {
        setIsEnding(true);
        try {
            await api.endLobby(lobbyId);
            setShowEndConfirm(false);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsEnding(false);
        }
    };

    const formatBudget = (budget: string) => {
        const num = parseInt(budget);
        return `${(num / 1000000).toFixed(0)}M`;
    };

    if (authLoading || loading) {
        return <div className="loading-page"><div className="spinner"></div></div>;
    }

    if (error && !lobby) {
        return (
            <>
                <Navbar />
                <div className="page-center">
                    <div className="error-msg" style={{ maxWidth: '400px' }}>{error}</div>
                </div>
            </>
        );
    }

    const isHost = user?.id === lobby?.host_id;

    return (
        <div className="bg-background min-h-screen text-slate-100 selection:bg-primary/30 font-sans premium-bg overflow-x-hidden">
            <Navbar />

            <main className="max-w-[1400px] mx-auto px-6 py-12 relative">
                {/* Back Link */}
                <div className="flex items-center gap-4 mb-10 relative z-20">
                    <Link 
                        href="/lobbies" 
                        className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-500 hover:text-primary transition-all group"
                    >
                        <span className="material-symbols-outlined text-[16px] group-hover:-translate-x-1 transition-transform">arrow_back</span>
                        Back to Arenas
                    </Link>
                </div>

                {/* Background Glows */}
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[120px] pointer-events-none"></div>
                <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-accent-gold/5 rounded-full blur-[120px] pointer-events-none"></div>

                <div className="flex flex-col lg:grid lg:grid-cols-12 gap-8 relative z-10">
                    {/* Left Column: Lobby Info & Actions */}
                    <div className="lg:col-span-8 space-y-8">
                        <div className="glass rounded-[32px] p-8 md:p-12 relative overflow-hidden border-white/5">
                            <div className="absolute top-0 right-0 p-8">
                                <div className="flex flex-col items-end gap-3">
                                    <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] italic border ${lobby.status === 'WAITING'
                                            ? 'bg-primary/10 border-primary/20 text-primary animate-pulse'
                                            : 'bg-accent-gold/10 border-accent-gold/20 text-accent-gold'
                                        }`}>
                                        {lobby.status === 'WAITING' ? 'Ready to Draft' : lobby.status}
                                    </span>
                                    
                                    {lobby.status === 'WAITING' && (
                                        <div className={`flex flex-col items-end gap-1 ${getTimeRemaining(lobby.created_at).isUrgent ? 'animate-pulse' : ''}`}>
                                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest leading-none">Lobby Expires In</span>
                                            <div className={`px-3 py-1.5 rounded-xl border text-xs font-black italic flex items-center gap-2 ${getTimeRemaining(lobby.created_at).isUrgent ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-white/5 border-white/5 text-slate-400'}`}>
                                                <span className="material-symbols-outlined text-[14px]">timer</span>
                                                {getTimeRemaining(lobby.created_at).text}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <h1 className="text-5xl md:text-7xl font-black tracking-tighter text-white uppercase italic leading-none hero-gradient-text">
                                        Arena Lobby
                                    </h1>
                                    <p className="text-slate-400 text-lg font-medium max-w-xl leading-relaxed">
                                        Gather your rival managers. The high-stakes draft is about to begin.
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-8 border-y border-white/5">
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Initial Budget</p>
                                        <p className="text-2xl font-black text-white">{formatBudget(lobby.budget)}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Squad Size</p>
                                        <p className="text-2xl font-black text-white">{lobby.squad_size} Stars</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Auction Speed</p>
                                        <p className="text-2xl font-black text-white italic">High</p>
                                    </div>
                                    <div className="space-y-1 text-right">
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Entry Code</p>
                                        <button
                                            onClick={handleCopy}
                                            className="text-2xl font-black text-primary hover:text-primary-hover transition-colors flex items-center justify-end gap-2 ml-auto group"
                                        >
                                            {lobby.invite_code}
                                            <span className="material-symbols-outlined text-sm group-hover:scale-110 transition-transform">
                                                {copied ? 'check_circle' : 'content_copy'}
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                {isHost && lobby.status === 'WAITING' && (
                                    <div className="pt-4 flex flex-col md:flex-row gap-4 items-center">
                                        <button
                                            onClick={handleStartAuction}
                                            disabled={participants.length < 2 || startingAuction}
                                            className="group relative px-12 py-5 bg-primary rounded-2xl font-black uppercase tracking-widest text-white transition-all overflow-hidden hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100 flex items-center gap-3 shadow-2xl shadow-primary/40"
                                        >
                                            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
                                            {startingAuction ? (
                                                <>
                                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                    Igniting Pitch...
                                                </>
                                            ) : (
                                                <>
                                                    <span className="material-symbols-outlined font-black">rocket_launch</span>
                                                    Start Draft
                                                </>
                                            )}
                                        </button>
                                        {participants.length < 2 && (
                                            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                                                Waiting for at least 2 managers to connect
                                            </p>
                                        )}
                                        <button
                                            onClick={handleEndLobby}
                                            className="px-6 py-5 text-red-500/60 hover:text-red-500 text-xs font-black uppercase tracking-widest transition-colors flex items-center gap-2"
                                        >
                                            <span className="material-symbols-outlined text-sm">cancel</span>
                                            Dissolve Arena
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Managers List */}
                        <div className="space-y-6">
                            <div className="flex items-center justify-between px-2">
                                <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 italic">Connected Managers</h3>
                                <span className="text-xs font-black text-primary">{participants.length} / 6</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {participants.map((p: any, i: number) => (
                                    <div
                                        key={p.user_id || i}
                                        className="glass rounded-2xl p-4 flex items-center gap-4 border-white/5 group hover:border-primary/30 transition-all duration-300"
                                    >
                                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 flex items-center justify-center font-black text-lg text-white group-hover:border-primary/50 transition-colors">
                                            {(p.user?.username || 'U')[0].toUpperCase()}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2">
                                                <p className="font-bold text-white uppercase tracking-tight leading-none">
                                                    {p.user?.username || 'Player'}
                                                </p>
                                                {p.user_id === lobby.host_id && (
                                                    <span className="text-[8px] font-black uppercase tracking-widest bg-accent-gold/20 text-accent-gold px-2 py-0.5 rounded border border-accent-gold/20 italic">HOST</span>
                                                )}
                                            </div>
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Ready to Draft</p>
                                        </div>
                                        <div className="w-2 h-2 rounded-full bg-primary shadow-[0_0_8px_rgba(140,43,238,0.6)]"></div>
                                    </div>
                                ))}
                                {/* Empty Slots */}
                                {Array.from({ length: Math.max(0, 6 - participants.length) }).map((_, i) => (
                                    <div key={`empty-${i}`} className="border-2 border-dashed border-white/5 rounded-2xl p-4 flex items-center gap-4 opacity-40">
                                        <div className="w-12 h-12 rounded-xl border border-white/10 bg-white/5 flex items-center justify-center">
                                            <span className="material-symbols-outlined text-slate-600">person_add</span>
                                        </div>
                                        <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] italic">Awaiting Manager...</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Chat/Sidebar */}
                    <div className="lg:col-span-4 space-y-8">
                        {/* Arena Settings Summary */}
                        <div className="glass rounded-[32px] p-8 border-white/5 bg-gradient-to-b from-primary/5 to-transparent">
                            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 mb-8 italic">Arena Settings</h3>
                            <div className="space-y-6">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-primary">
                                        <span className="material-symbols-outlined">payments</span>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest">Auction Style</p>
                                        <p className="font-bold text-white">Classic English Bid</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-primary">
                                        <span className="material-symbols-outlined">timer</span>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest">Bidding Window</p>
                                        <p className="font-bold text-white">15 Seconds / Player</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-primary">
                                        <span className="material-symbols-outlined">groups</span>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest">Draft Pool</p>
                                        <p className="font-bold text-white">Top 5 European Leagues</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Recent Activity */}
                        <div className="glass rounded-[32px] p-8 border-white/5">
                            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 mb-6 italic">Activity Log</h3>
                            <div className="space-y-4">
                                {participants.slice(-4).map((p: any, i: number) => (
                                    <div key={`log-${i}`} className="flex items-start gap-3 text-[11px]">
                                        <span className="text-primary font-black uppercase">SYSTEM</span>
                                        <p className="text-slate-400 font-medium">
                                            Manager <span className="text-white font-bold tracking-tight">{p.user?.username}</span> entered the arena.
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Confirmation Modal */}
            {showEndConfirm && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
                    <div className="glass w-full max-w-md p-8 rounded-[40px] border border-white/10 shadow-2xl animate-in fade-in zoom-in duration-300 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-500/50 to-transparent"></div>
                        
                        <div className="size-16 rounded-2xl bg-red-500/10 flex items-center justify-center mb-6 mx-auto group">
                            <span className="material-symbols-outlined text-red-500 text-3xl group-hover:scale-110 transition-transform">warning</span>
                        </div>
                        
                        <h2 className="text-2xl font-black italic uppercase tracking-tight text-white mb-2 text-center">Dissolve Arena?</h2>
                        <p className="text-sm text-slate-400 mb-8 font-medium text-center leading-relaxed">
                            Are you sure you want to end this session? All connected managers will be removed and current draft progress will be lost.
                        </p>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <button 
                                onClick={() => setShowEndConfirm(false)}
                                disabled={isEnding}
                                className="h-16 rounded-2xl bg-white/5 border border-white/5 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:bg-white/10 hover:text-white transition-all disabled:opacity-50"
                            >
                                Negative
                            </button>
                            <button 
                                onClick={confirmEndLobby}
                                disabled={isEnding}
                                className="h-16 rounded-2xl bg-red-500 text-white text-[10px] font-black uppercase tracking-widest hover:bg-red-600 shadow-lg shadow-red-500/20 transition-all disabled:opacity-50 group flex items-center justify-center gap-2"
                            >
                                {isEnding ? (
                                    <span className="animate-spin material-symbols-outlined text-sm">sync</span>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-sm group-hover:scale-110 transition-transform">delete_forever</span>
                                        Confirm
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Session Ended Modal */}
            {lobbyEndedMsg && (
                <div className="fixed inset-0 z-[210] flex items-center justify-center p-6 bg-black/80 backdrop-blur-xl">
                    <div className="glass w-full max-w-sm p-8 rounded-[40px] border border-white/10 shadow-2xl animate-in fade-in zoom-in duration-500 text-center relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/50 to-transparent"></div>
                        
                        <div className="size-20 rounded-[28px] bg-primary/10 flex items-center justify-center mb-8 mx-auto relative">
                            <div className="absolute inset-0 bg-primary/20 rounded-[28px] animate-ping opacity-20"></div>
                            <span className="material-symbols-outlined text-primary text-4xl relative z-10">stadium</span>
                        </div>
                        
                        <h2 className="text-3xl font-black italic uppercase tracking-tight text-white mb-4 leading-none">Session Closed</h2>
                        <p className="text-slate-400 font-medium leading-relaxed mb-10">
                            {lobbyEndedMsg}
                        </p>
                        
                        <button 
                            onClick={() => router.push('/lobbies')}
                            className="w-full h-16 bg-white text-black rounded-2xl font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl flex items-center justify-center gap-3"
                        >
                            <span className="material-symbols-outlined font-black">arrow_back</span>
                            Return to HQ
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
