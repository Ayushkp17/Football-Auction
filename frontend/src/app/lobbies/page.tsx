'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export default function LobbiesPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const [lobbies, setLobbies] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [joinCode, setJoinCode] = useState('');
    const [joinError, setJoinError] = useState('');
    const [joiningLobbyId, setJoiningLobbyId] = useState<string | null>(null);
    const [currentTime, setCurrentTime] = useState(Date.now());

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

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/');
            return;
        }
        if (user) {
            loadLobbies();
        }
    }, [user, authLoading]);

    const loadLobbies = async () => {
        try {
            const data = await api.getLobbies();
            setLobbies(data.lobbies);
        } catch (err) {
            console.error('Failed to load lobbies:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async (e: React.FormEvent) => {
        e.preventDefault();
        setJoinError('');
        try {
            const data = await api.joinLobby(joinCode.toUpperCase());
            router.push(`/lobby/${data.lobby.id}`);
        } catch (err: any) {
            setJoinError(err.message);
        }
    };

    const handleCardJoin = async (lobby: any) => {
        setJoinError('');
        setJoiningLobbyId(lobby.id);
        try {
            await api.joinLobby(lobby.invite_code);
        } catch (err: any) {
            if (!err.message?.includes('Already')) {
                setJoinError(err.message);
                setJoiningLobbyId(null);
                return;
            }
        }
        router.push(`/lobby/${lobby.id}`);
    };

    const formatBudget = (budget: string) => {
        const num = parseInt(budget);
        if (num >= 1000000) return `${(num / 1000000).toFixed(0)}M`;
        if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
        return num.toString();
    };

    if (authLoading || loading) {
        return (
            <div className="bg-background-dark min-h-screen flex items-center justify-center">
                <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="bg-background-dark text-slate-100 min-h-screen selection:bg-primary/30">
            <Navbar />

            <main className="max-w-[1400px] mx-auto px-4 md:px-6 py-6 md:py-10 pt-24 md:pt-32">
                <div className="flex flex-col lg:flex-row gap-8">
                    {/* Left Content Area */}
                    <div className="flex-1 space-y-6 md:y-8">
                        {/* Header Section */}
                        <div className="space-y-6">
                            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                                <div>
                                    <h2 className="text-3xl md:text-4xl font-black tracking-tighter text-white uppercase italic">Available Arenas</h2>
                                    <p className="text-xs md:text-sm text-slate-400 mt-1">Global real-time auction lobbies currently accepting bids.</p>
                                </div>
                                <div className="flex gap-2 w-full md:w-auto">
                                    <form onSubmit={handleJoin} className="flex gap-2 w-full">
                                        <input
                                            type="text"
                                            className="flex-1 md:flex-none bg-white/5 border border-white/10 rounded-full py-3 md:py-2 px-4 text-[10px] md:text-xs font-bold uppercase tracking-widest focus:ring-1 focus:ring-primary outline-none"
                                            placeholder="INVITE CODE"
                                            value={joinCode}
                                            onChange={(e) => setJoinCode(e.target.value)}
                                            maxLength={8}
                                        />
                                        <button
                                            type="submit"
                                            aria-label="Join lobby with code"
                                            className="px-6 md:px-4 py-3 md:py-2 bg-primary/20 border border-primary/30 rounded-full hover:bg-primary/30 transition-all text-[10px] md:text-xs font-bold uppercase tracking-wider text-primary"
                                        >
                                            Join
                                        </button>
                                    </form>
                                </div>
                            </div>

                            {/* Search & Filters */}
                            <div className="flex flex-col md:flex-row gap-4">
                                <div className="relative flex-1 group">
                                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">search</span>
                                    <input
                                        className="w-full bg-white/5 border border-white/10 rounded-full py-4 pl-12 pr-6 text-sm focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-slate-500 glass transition-all"
                                        placeholder="Search for lobbies, hosts, or tournaments..."
                                        type="text"
                                    />
                                </div>
                                <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide">
                                    <button className="whitespace-nowrap flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-white font-bold text-sm shadow-lg shadow-primary/20">
                                        <span className="material-symbols-outlined text-sm">sports_soccer</span>
                                        Football
                                    </button>
                                </div>
                            </div>
                        </div>

                        {joinError && (
                            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm font-medium">
                                {joinError}
                            </div>
                        )}

                        {/* Lobby Grid */}
                        {lobbies.length === 0 ? (
                            <div className="glass rounded-3xl p-12 text-center">
                                <span className="material-symbols-outlined text-6xl text-slate-600 mb-4 italic">stadium</span>
                                <h3 className="text-xl font-bold text-slate-400">No Active Arenas</h3>
                                <p className="text-sm text-slate-500 mt-2">The stadiums are empty. Be the first to host an auction!</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                                {lobbies.map((lobby) => {
                                    const { text: timeRemaining, isUrgent } = getTimeRemaining(lobby.created_at);

                                    return (
                                        <div
                                            key={lobby.id}
                                            onClick={() => handleCardJoin(lobby)}
                                            className="glass rounded-3xl p-6 flex flex-col gap-6 group hover:border-primary/40 transition-all duration-300 cursor-pointer relative overflow-hidden"
                                        >
                                            <div className="flex justify-between items-start">
                                                <div className="space-y-1">
                                                    <h3 className="text-xl font-black text-white italic group-hover:text-primary transition-colors uppercase tracking-tight">
                                                        {lobby.host?.username}&apos;s ARENA
                                                    </h3>
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[8px] font-bold">
                                                            {lobby.host?.username?.charAt(0)}
                                                        </div>
                                                        <span className="text-xs text-slate-400">Host: {lobby.host?.username}</span>
                                                    </div>
                                                </div>
                                                <div className="flex flex-col items-end gap-2 text-right">
                                                    <span className="px-3 py-1 bg-accent-teal/10 border border-accent-teal/20 text-accent-teal text-[10px] font-bold rounded-full uppercase tracking-widest italic">
                                                        {lobby.status === 'LIVE' ? 'Live Now' : 'In Lobby'}
                                                    </span>
                                                    {lobby.status === 'WAITING' && (
                                                        <div className={`flex flex-col items-end gap-1 ${isUrgent ? 'animate-pulse' : ''}`}>
                                                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest leading-none">Expires In</span>
                                                            <div className={`px-2 py-0.5 rounded-lg border text-[10px] font-black italic flex items-center gap-1 ${isUrgent ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-white/5 border-white/5 text-slate-400'}`}>
                                                                <span className="material-symbols-outlined text-[12px]">timer</span>
                                                                {timeRemaining}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex justify-between text-xs font-bold text-slate-300 uppercase tracking-wide">
                                                    <span>Participants</span>
                                                    <span className="text-primary">{lobby.participantCount || 0} / 6</span>
                                                </div>
                                                <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                                                    <div
                                                        className="bg-primary h-full transition-all duration-500"
                                                        style={{ width: `${Math.min(100, ((lobby.participantCount || 0) / 6) * 100)}%` }}
                                                    ></div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between mt-2">
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Entry Budget</span>
                                                    <span className="text-lg font-black text-white">{formatBudget(lobby.budget)}</span>
                                                </div>
                                                <button
                                                    aria-label={`Join ${lobby.host?.username}'s arena`}
                                                    className={`px-6 md:px-8 py-3 bg-primary rounded-full text-[10px] md:text-xs font-black uppercase tracking-widest text-white transition-all duration-300 ${joiningLobbyId === lobby.id ? 'opacity-50' : 'hover:scale-105 active:scale-95'}`}
                                                >
                                                    {joiningLobbyId === lobby.id ? 'Joining...' : 'Join Arena'}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right Sidebar */}
                    <aside className="w-full lg:w-80 space-y-6 lg:sticky lg:top-32 h-fit">
                        {/* Quick Create Card */}
                        <div className="bg-gradient-to-br from-primary to-accent-teal rounded-3xl p-[1px] shadow-2xl shadow-primary/20">
                            <div className="bg-background-dark/90 rounded-[calc(1.5rem-2px)] p-6 flex flex-col items-center text-center gap-6">
                                <div
                                    onClick={() => router.push('/lobby/create')}
                                    className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center border-2 border-primary/50 group cursor-pointer hover:bg-primary/40 transition-all pulse-glow"
                                >
                                    <span className="material-symbols-outlined text-primary text-4xl group-hover:scale-110 transition-transform">add_circle</span>
                                </div>
                                <div className="space-y-2">
                                    <h4 className="text-xl font-extrabold text-white uppercase italic">Host Your Own</h4>
                                    <p className="text-xs text-slate-400 leading-relaxed px-4">Create a custom lobby, set rules, and invite pro managers.</p>
                                </div>
                                <button
                                    onClick={() => router.push('/lobby/create')}
                                    aria-label="Create a new lobby"
                                    className="w-full py-4 bg-primary text-white rounded-full font-black uppercase tracking-widest text-xs hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
                                >
                                    Create Lobby
                                </button>
                            </div>
                        </div>

                        {/* Recent Stats Widget */}
                        <div className="glass rounded-3xl p-6 bg-gradient-to-t from-primary/5 to-transparent border-white/5">
                            <h4 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 mb-4">Your Recent Stats</h4>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 bg-background-dark">
                                    <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Win Rate</p>
                                    <p className="text-xl font-black text-white">--%</p>
                                </div>
                                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 bg-background-dark">
                                    <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Drafts</p>
                                    <p className="text-xl font-black text-white">0</p>
                                </div>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>

            {/* Footer */}
            <footer className="mt-20 border-t border-white/5 py-10 bg-background-dark/50">
                <div className="max-w-[1400px] mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-4">
                    <p className="text-slate-500 text-xs">© 2024 ARENA.HQ Football Auction Platform.</p>
                    <div className="flex gap-6">
                        <a className="text-xs text-slate-500 hover:text-slate-300 uppercase font-bold tracking-widest" href="#">Terms</a>
                        <a className="text-xs text-slate-500 hover:text-slate-300 uppercase font-bold tracking-widest" href="#">Privacy</a>
                    </div>
                </div>
            </footer>
        </div>
    );
}
