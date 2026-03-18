'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { api } from '@/lib/api';
import Navbar from '@/components/Navbar';

interface Player {
    id: string;
    name: string;
    position: string;
    rating: number;
    base_price: string;
    league: string;
}

interface BidEntry {
    userId: string;
    username: string;
    amount: number;
    time: string;
}

const positionEmoji: Record<string, string> = { GK: '🧤', DEF: '🛡️', MID: '🎯', FWD: '⚡' };
const positionColor: Record<string, string> = {
    GK: '#f59e0b',
    DEF: '#10b981',
    MID: '#6366f1',
    FWD: '#ef4444',
};

const leagueColors: Record<string, string> = {
    'Premier League': '#3d195b',
    'La Liga': '#ee8707',
    'Serie A': '#008fd7',
    'Bundesliga': '#d20515',
    'Ligue 1': '#091c3e',
};

function formatPrice(amount: number | string): string {
    const num = typeof amount === 'string' ? parseInt(amount) : amount;
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num.toString();
}

export default function AuctionPage() {
    const params = useParams();
    const lobbyId = params.lobbyId as string;
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const { connect } = useSocket();

    const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
    const [highestBid, setHighestBid] = useState(0);
    const [highestBidder, setHighestBidder] = useState('');
    const [highestBidderName, setHighestBidderName] = useState('');
    const [timeRemaining, setTimeRemaining] = useState(30);
    const [timerEnd, setTimerEnd] = useState(0);
    const [budget, setBudget] = useState(0);
    const [bidFeed, setBidFeed] = useState<BidEntry[]>([]);
    const [progress, setProgress] = useState({ current: 0, total: 0 });
    const [soldInfo, setSoldInfo] = useState<any>(null);
    const [auctionComplete, setAuctionComplete] = useState(false);
    const [budgets, setBudgets] = useState<Record<string, number>>({});
    const [initialBudget, setInitialBudget] = useState<number>(100000000);

    // End-auction voting state
    const [endVoteCount, setEndVoteCount] = useState(0);
    const [endVoteTotalNeeded, setEndVoteTotalNeeded] = useState(0);
    const [hasVotedToEnd, setHasVotedToEnd] = useState(false);
    const [endVoters, setEndVoters] = useState<string[]>([]);

    // Skip player voting state
    const [skipVoteCount, setSkipVoteCount] = useState(0);
    const [skipVoteTotalNeeded, setSkipVoteTotalNeeded] = useState(0);
    const [hasVotedToSkip, setHasVotedToSkip] = useState(false);
    const [skipVoters, setSkipVoters] = useState<string[]>([]);

    // Waiting for players state
    const [waitingPlayers, setWaitingPlayers] = useState({ connected: 0, total: 0 });

    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const socketRef = useRef<any>(null);
    const lastResultProcessedRef = useRef<number>(0); // Store timestamp of last processed result

    const audioCtxRef = useRef<AudioContext | null>(null);
    const playSound = useCallback((type: string) => {
        try {
            if (!audioCtxRef.current) {
                audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            }
            const ctx = audioCtxRef.current;
            if (ctx.state === 'suspended') ctx.resume();

            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();
            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);
            gainNode.gain.value = 0.1;

            if (type === 'bid') {
                oscillator.frequency.value = 800;
                oscillator.type = 'sine';
                gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
                oscillator.start(); oscillator.stop(ctx.currentTime + 0.1);
            } else if (type === 'warning') {
                oscillator.frequency.value = 400;
                oscillator.type = 'square';
                gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
                oscillator.start(); oscillator.stop(ctx.currentTime + 0.2);
            } else if (type === 'sold') {
                oscillator.frequency.value = 600;
                oscillator.type = 'sine';
                gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
                oscillator.start(); oscillator.stop(ctx.currentTime + 0.4);
            }
        } catch (e) { console.warn('Audio play failed', e); }
    }, []);

    // Timer logic
    useEffect(() => {
        if (timerEnd <= 0) return;

        if (timerRef.current) clearInterval(timerRef.current);

        timerRef.current = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
            setTimeRemaining(remaining);

            if (remaining <= 5 && remaining > 0) {
                playSound('warning');
            }

            if (remaining <= 0) {
                if (timerRef.current) clearInterval(timerRef.current);
            }
        }, 200);

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [timerEnd]);

    // Socket setup
    useEffect(() => {
        if (!user || authLoading) return;

        const socket = connect();
        if (!socket) return;
        socketRef.current = socket;

        socket.emit('join-lobby', lobbyId);

        let stateReceived = false;

        // Auction state (reconnection)
        socket.on('auction-state', (data: any) => {
            stateReceived = true;
            if (data.initialBudget) setInitialBudget(parseInt(data.initialBudget, 10));
            if (data.currentPlayer) setCurrentPlayer(data.currentPlayer);
            if (data.highestBid) setHighestBid(data.highestBid);
            if (data.highestBidder) setHighestBidder(data.highestBidder);
            if (data.timerEnd) setTimerEnd(data.timerEnd);
            if (data.remainingBudget !== undefined) setBudget(data.remainingBudget);
        });

        // Frequent polling fallback for ngrok/remote users who might have socket issues
        const pollAuctionState = async () => {
            if (auctionComplete) return;
            try {
                const res = await fetch(`/api/auction/${lobbyId}/state`);
                const data = await res.json();

                if (data.active) {
                    // Update connection counts/waiting state
                    if (data.status === 'waiting_for_players') {
                        setWaitingPlayers({ connected: data.connectedCount || 0, total: data.totalExpected || 0 });
                    }

                    // Critical: if we are supposed to be redirected to results, do it
                    if (data.status === 'completed') {
                        setAuctionComplete(true);
                        setTimeout(() => router.push(`/results/${lobbyId}`), 3000);
                        return;
                    }

                    if (data.initialBudget) setInitialBudget(parseInt(data.initialBudget, 10));
                    if (data.currentPlayer) {
                        // Clear sold info if we've moved to a new player
                        if (currentPlayer && data.currentPlayer.id !== currentPlayer.id) {
                            setSoldInfo(null);
                        }

                        setCurrentPlayer(data.currentPlayer);
                        setHighestBid(data.highestBid || 0);
                        setHighestBidder(data.highestBidder || '');
                        setHighestBidderName(data.highestBidderName || '');
                        setTimerEnd(data.timerEnd || 0);
                        if (data.budgets && user) {
                            setBudgets(data.budgets);
                            setBudget(data.budgets[user.id] || 0);
                        }
                        if (data.currentIndex !== undefined) {
                            setProgress({ current: data.currentIndex, total: data.totalPlayers });
                        }
                    }

                    // Update bid feed if it looks empty or stalled
                    if (data.recentBids && data.recentBids.length > 0) {
                        setBidFeed(data.recentBids);
                    }

                    // Update end-vote state from REST
                    if (data.endVoteState) {
                        setEndVoteCount(data.endVoteState.count);
                        setEndVoteTotalNeeded(data.endVoteState.needed);
                        setEndVoters(data.endVoteState.voters || []);
                        if (user && !(data.endVoteState.voters || []).includes(user.id)) {
                            setHasVotedToEnd(false);
                        } else if (user && (data.endVoteState.voters || []).includes(user.id)) {
                            setHasVotedToEnd(true);
                        }
                    }

                    // Update skip-vote state from REST
                    if (data.skipVoteState) {
                        setSkipVoteCount(data.skipVoteState.count);
                        setSkipVoteTotalNeeded(data.skipVoteState.needed);
                        setSkipVoters(data.skipVoteState.voters || []);
                        if (user && !(data.skipVoteState.voters || []).includes(user.id)) {
                            setHasVotedToSkip(false);
                        } else if (user && (data.skipVoteState.voters || []).includes(user.id)) {
                            setHasVotedToSkip(true);
                        }
                    }

                    // Persistent results fallback for ngrok (banners)
                    if (data.lastResult && data.lastResult.timestamp > lastResultProcessedRef.current) {
                        lastResultProcessedRef.current = data.lastResult.timestamp;
                        if (data.lastResult.type === 'sold') {
                            setSoldInfo(data.lastResult);
                            playSound('sold');
                        } else if (data.lastResult.type === 'skipped') {
                            setSoldInfo({ skipped: true });
                        }
                    }
                }
            } catch {
                // silently retry
            }
        };

        const fallbackInterval = setInterval(pollAuctionState, 2000); // 2s polling for remote sync
        pollAuctionState(); // Run immediately

        // New player up for auction
        socket.on('player-up', (data: any) => {
            if (data.initialBudget) setInitialBudget(parseInt(data.initialBudget, 10));
            setWaitingPlayers({ connected: 0, total: 0 }); // Clear waiting state
            setCurrentPlayer(data.player);
            setHighestBid(parseInt(data.player.base_price));
            setHighestBidder('');
            setHighestBidderName('');
            setTimerEnd(data.timerEnd);
            setBidFeed([]);
            setSoldInfo(null);
            setProgress({ current: data.currentIndex, total: data.totalPlayers });
            if (data.budgets && user) {
                setBudgets(data.budgets);
                setBudget(data.budgets[user.id] || 0);
            }
        });

        // New bid
        socket.on('new-bid', (data: any) => {
            setHighestBid(data.amount);
            setHighestBidder(data.userId);
            setHighestBidderName(data.username);
            setTimerEnd(data.timerEnd);
            setBidFeed((prev) => [
                { userId: data.userId, username: data.username, amount: data.amount, time: new Date().toLocaleTimeString() },
                ...prev.slice(0, 20),
            ]);
            playSound('bid');
        });

        // Timer update from server
        socket.on('timer-update', (data: any) => {
            setTimerEnd(data.timerEnd);
        });

        // Player sold
        socket.on('player-sold', (data: any) => {
            playSound('sold');
            setSoldInfo(data);
            if (data.buyer.userId === user?.id) {
                setBudget(data.remainingBudget);
            }
        });

        // Player skipped
        socket.on('player-skipped', () => {
            setSoldInfo({ skipped: true });
        });

        // Skip vote updates
        socket.on('skip-vote-update', (data: any) => {
            setSkipVoteCount(data.count);
            setSkipVoteTotalNeeded(data.needed);
            setSkipVoters(data.voters || []);
            if (user && !(data.voters || []).includes(user.id)) {
                setHasVotedToSkip(false);
            }
        });

        // Bid rejected
        socket.on('bid-rejected', (data: any) => {
            console.warn('Bid rejected:', data.error);
        });

        // Auction complete
        socket.on('auction-complete', (data: any) => {
            setAuctionComplete(true);
            // Navigate to results
            setTimeout(() => router.push(`/results/${lobbyId}`), 3000);
        });

        // End-auction vote updates
        socket.on('end-vote-update', (data: any) => {
            setEndVoteCount(data.voteCount);
            setEndVoteTotalNeeded(data.totalNeeded);
            setEndVoters(data.voters || []);
            // Check if current user's vote was cleared (e.g. on reconnect)
            if (user && !(data.voters || []).includes(user.id)) {
                setHasVotedToEnd(false);
            }
        });

        socket.on('error', (data: any) => {
            console.error('Socket error:', data.message);
        });

        // Waiting for players progress
        socket.on('waiting-for-players', (data: any) => {
            setWaitingPlayers({ connected: data.connected, total: data.total });
        });

        return () => {
            clearInterval(fallbackInterval);
            socket.off('auction-state');
            socket.off('player-up');
            socket.off('new-bid');
            socket.off('timer-update');
            socket.off('player-sold');
            socket.off('player-skipped');
            socket.off('bid-rejected');
            socket.off('auction-complete');
            socket.off('end-vote-update');
            socket.off('waiting-for-players');
            socket.off('error');
        };
    }, [user, authLoading, lobbyId, connect, router]);

    const placeBid = useCallback(async (increment: number) => {
        if (timeRemaining <= 0) return;
        const amount = highestBid + increment;
        if (amount > budget) return;

        try {
            // Use REST API (works through ngrok)
            await api.placeBid(lobbyId, amount);
        } catch {
            // Fallback to socket if REST fails
            if (socketRef.current) {
                socketRef.current.emit('place-bid', { lobbyId, amount });
            }
        }
    }, [highestBid, budget, lobbyId, timeRemaining]);

    const handleVoteEnd = useCallback(async () => {
        try {
            if (hasVotedToEnd) {
                await api.cancelVote(lobbyId);
                setHasVotedToEnd(false);
            } else {
                await api.voteEndAuction(lobbyId);
                setHasVotedToEnd(true);
            }
        } catch (err: any) {
            console.error('Vote action failed:', err.message);
        }
    }, [lobbyId, hasVotedToEnd]);

    const handleVoteSkip = useCallback(async () => {
        try {
            if (hasVotedToSkip) {
                await api.cancelSkipPlayer(lobbyId);
                setHasVotedToSkip(false);
            } else {
                await api.voteSkipPlayer(lobbyId);
                setHasVotedToSkip(true);
            }
        } catch (err: any) {
            console.error('Skip vote failed:', err.message);
        }
    }, [lobbyId, hasVotedToSkip]);

    if (authLoading) return <div className="loading-page"><div className="spinner"></div></div>;

    if (auctionComplete) {
        return (
            <>
                <Navbar />
                <div className="page-center">
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>🏆</div>
                        <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Auction Complete!</h1>
                        <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>Loading results...</p>
                        <div className="spinner" style={{ margin: '24px auto' }}></div>
                    </div>
                </div>
            </>
        );
    }

    if (!currentPlayer) {
        return (
            <>
                <Navbar />
                <div className="page-center">
                    <div style={{ textAlign: 'center' }}>
                        <div className="spinner" style={{ margin: '0 auto 16px' }}></div>
                        {waitingPlayers.total > 0 ? (
                            <>
                                <p style={{ color: 'var(--text-primary)', fontSize: '1.2rem', fontWeight: 700, marginBottom: '8px' }}>
                                    Waiting for all players...
                                </p>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '1rem' }}>
                                    ⚡ {waitingPlayers.connected}/{waitingPlayers.total} players connected
                                </p>
                                <div style={{ width: '200px', height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.06)', margin: '16px auto', overflow: 'hidden' }}>
                                    <div style={{
                                        height: '100%', borderRadius: '3px',
                                        width: `${waitingPlayers.total > 0 ? (waitingPlayers.connected / waitingPlayers.total) * 100 : 0}%`,
                                        background: 'var(--accent-gradient)', transition: 'width 0.3s ease',
                                    }} />
                                </div>
                            </>
                        ) : (
                            <p style={{ color: 'var(--text-secondary)' }}>Waiting for auction to begin...</p>
                        )}
                    </div>
                </div>
            </>
        );
    }

    const timerClass = timeRemaining <= 3 ? 'danger' : timeRemaining <= 10 ? 'warning' : '';
    const budgetPercent = budget > 0 ? (budget / 100000000) * 100 : 0;
    const budgetClass = budgetPercent < 15 ? 'critical' : budgetPercent < 35 ? 'low' : '';

    return (
        <div className="bg-background min-h-screen text-slate-100 selection:bg-primary/30 font-sans stadium-bg overflow-x-hidden flex flex-col">
            <Navbar />

            <main className="flex-1 flex flex-col lg:grid lg:grid-cols-12 gap-4 md:gap-6 p-4 md:p-6 max-w-[1600px] mx-auto w-full overflow-hidden pt-24 md:pt-28">
                {/* Left Column: Player Card & Progress */}
                <div className="lg:col-span-4 flex flex-col gap-6 overflow-y-auto pr-2 pb-6 custom-scrollbar">
                    <div className="glass rounded-[32px] p-6 relative overflow-hidden border-white/5">
                        <div className="flex items-center justify-between mb-8">
                            <span className="text-[10px] font-black tracking-[0.2em] text-slate-500 uppercase italic">Active Draft Pool</span>
                            <span className="text-xs font-black text-primary italic">
                                {progress.current} <span className="text-slate-600">/</span> {progress.total}
                            </span>
                        </div>

                        {/* Player Card (Redesigned) */}
                        <div className="relative group perspective-1000">
                            <div
                                className="w-full aspect-[3/4] rounded-[24px] bg-gradient-to-br from-slate-900 to-black border-2 border-white/5 relative overflow-hidden transition-all duration-500 group-hover:scale-[1.02] group-hover:border-primary/40"
                                style={{ boxShadow: `0 0 40px ${positionColor[currentPlayer.position]}15` }}
                            >
                                {/* Glow Effect Behind */}
                                <div
                                    className="absolute -top-1/4 -right-1/4 w-full h-full rounded-full blur-[80px] opacity-20 pointer-events-none transition-all duration-700"
                                    style={{ background: positionColor[currentPlayer.position] }}
                                ></div>

                                {/* Top Badge & Position */}
                                <div className="absolute top-4 left-4 right-4 flex justify-between items-start z-10">
                                    <div className="w-14 h-14 bg-accent-gold rounded-xl flex items-center justify-center text-2xl font-black text-black shadow-lg shadow-accent-gold/20 italic">
                                        {currentPlayer.rating}
                                    </div>
                                    <div
                                        className="px-4 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-widest italic"
                                        style={{ borderColor: `${positionColor[currentPlayer.position]}40`, background: `${positionColor[currentPlayer.position]}10`, color: positionColor[currentPlayer.position] }}
                                    >
                                        {currentPlayer.position}
                                    </div>
                                </div>

                                {/* Player Image/Icon Placeholder */}
                                <div className="absolute inset-0 flex items-center justify-center opacity-40 group-hover:opacity-60 transition-opacity">
                                    <span className="material-symbols-outlined text-[160px] text-white/10 group-hover:scale-110 transition-transform duration-700">
                                        {currentPlayer.position === 'GK' ? 'sports_soccer' : 'person'}
                                    </span>
                                </div>

                                {/* Player Info Footer */}
                                <div className="absolute bottom-0 left-0 right-0 p-8 glass border-t border-white/10 space-y-4">
                                    <div className="space-y-1">
                                        <h2 className="text-3xl font-black italic tracking-tighter text-white uppercase leading-none hero-gradient-text">
                                            {currentPlayer.name}
                                        </h2>
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">{currentPlayer.league}</p>
                                    </div>
                                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Base Value</span>
                                        <span className="text-xl font-black text-accent-gold italic">{formatPrice(currentPlayer.base_price)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Skip Vote Overlay (Mini) */}
                        <div className="mt-8 pt-6 border-t border-white/5 flex items-center justify-between">
                            <div className="space-y-1">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none">Skip Consent</p>
                                <p className="text-sm font-black text-white italic">{skipVoteCount} / {skipVoteTotalNeeded || '?'}</p>
                            </div>
                            <button
                                onClick={handleVoteSkip}
                                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest italic transition-all ${hasVotedToSkip
                                        ? 'bg-orange-500/20 text-orange-500 border border-orange-500/30 ring-2 ring-orange-500/20'
                                        : 'bg-white/5 text-slate-400 border border-white/5 hover:bg-white/10'
                                    }`}
                            >
                                {hasVotedToSkip ? 'VOTED SKIP' : 'VOTE SKIP'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Middle Column: Timer & Bidding */}
                <div className="lg:col-span-5 flex flex-col gap-6 overflow-hidden">
                    {/* Timer Section */}
                    <div className="glass rounded-[32px] p-8 flex flex-col items-center justify-center text-center relative overflow-hidden border-white/5 bg-gradient-to-b from-primary/5 to-transparent">
                        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/40 to-transparent"></div>

                        <div className="relative">
                            <svg className="w-48 h-48 transform -rotate-90">
                                <circle
                                    cx="96"
                                    cy="96"
                                    r="88"
                                    stroke="currentColor"
                                    strokeWidth="8"
                                    fill="transparent"
                                    className="text-white/5"
                                />
                                <circle
                                    cx="96"
                                    cy="96"
                                    r="88"
                                    stroke="currentColor"
                                    strokeWidth="8"
                                    fill="transparent"
                                    strokeDasharray={552.92}
                                    strokeDashoffset={552.92 - (552.92 * timeRemaining) / 30}
                                    className={`transition-all duration-1000 ${timeRemaining <= 3 ? 'text-red-500' : timeRemaining <= 10 ? 'text-orange-500' : 'text-primary'
                                        }`}
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className={`text-6xl font-black italic tracking-tighter leading-none ${timeRemaining <= 3 ? 'text-red-500 animate-pulse' : timeRemaining <= 10 ? 'text-orange-500' : 'text-white'
                                    }`}>
                                    {timeRemaining}
                                </span>
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em] mt-2">Seconds</span>
                            </div>
                        </div>

                        <div className="mt-8 space-y-1">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Highest Offer</p>
                            <h3 className="text-5xl font-black italic text-white tracking-widest uppercase italic">
                                {formatPrice(highestBid)}
                            </h3>
                            {highestBidderName && (
                                <p className="text-sm font-bold text-primary italic">
                                    {highestBidder === user?.id ? 'YOU ARE IN THE LEAD' : `LEADING: ${highestBidderName.toUpperCase()}`}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Bidding Controls */}
                    <div className="glass rounded-[32px] p-4 md:p-8 space-y-6 border-white/5">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:gap-3">
                            {[500000, 1000000, 2000000, 5000000, 10000000, 20000000]
                                .map((inc) => Math.round(inc * (initialBudget / 100000000)))
                                .map((inc) => (
                                <button
                                    key={inc}
                                    onClick={() => placeBid(inc)}
                                    disabled={highestBid + inc > budget || timeRemaining <= 0}
                                    className="group relative h-20 bg-white/5 hover:bg-white/10 border border-white/5 rounded-2xl flex flex-col items-center justify-center transition-all active:scale-[0.98] disabled:opacity-30 disabled:hover:bg-white/5"
                                >
                                    <span className="text-xs font-black text-primary group-hover:scale-110 transition-transform">+{formatPrice(inc)}</span>
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1 italic">Increase</span>
                                </button>
                            ))}
                        </div>
                        <p className="text-center text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] italic">Click amount to instantly place your bid</p>
                    </div>
                </div>

                {/* Right Column: Live Feed & Budget */}
                <div className="lg:col-span-3 flex flex-col gap-6 overflow-hidden">
                    {/* Your Budget */}
                    <div className="glass rounded-[32px] p-6 border-white/5 bg-gradient-to-br from-primary/10 to-transparent">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
                                <span className="material-symbols-outlined">account_balance_wallet</span>
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none">War Chest</p>
                                <p className="text-xl font-black text-white italic">{formatPrice(budget)}</p>
                            </div>
                        </div>
                        {/* Progress Bar */}
                        <div className="space-y-2">
                            <div className="flex justify-between text-[8px] font-black text-slate-500 uppercase tracking-widest">
                                <span>Budget Consumption</span>
                                <span className={budgetPercent < 20 ? 'text-red-500' : 'text-primary'}>{Math.round(100 - budgetPercent)}% Used</span>
                            </div>
                            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden border border-white/5">
                                <div
                                    className={`h-full transition-all duration-1000 ${budgetPercent < 20 ? 'bg-red-500' : 'bg-primary'}`}
                                    style={{ width: `${budgetPercent}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>

                    {/* Live Bid Feed */}
                    <div className="glass rounded-[32px] p-6 flex-1 flex flex-col overflow-hidden border-white/5 relative">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 italic">Live Feed</h3>
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                            </span>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                            {bidFeed.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center opacity-30 gap-4">
                                    <span className="material-symbols-outlined text-4xl italic">history</span>
                                    <p className="text-[10px] font-black uppercase tracking-widest">Awaiting first offer...</p>
                                </div>
                            ) : (
                                bidFeed.map((bid, i) => (
                                    <div
                                        key={i}
                                        className={`p-3 rounded-xl border flex items-center justify-between transition-all animate-slide-in ${bid.userId === user?.id
                                                ? 'bg-primary/10 border-primary/20'
                                                : 'bg-white/5 border-white/5'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs ${bid.userId === user?.id ? 'bg-primary text-white' : 'bg-slate-800 text-slate-400'
                                                }`}>
                                                {bid.username[0].toUpperCase()}
                                            </div>
                                            <div className="space-y-0.5">
                                                <p className="text-[10px] font-black text-white uppercase tracking-tight">{bid.username}</p>
                                                <p className="text-[8px] font-bold text-slate-500 uppercase">{bid.time}</p>
                                            </div>
                                        </div>
                                        <span className={`font-black italic text-sm ${bid.userId === user?.id ? 'text-primary' : 'text-slate-300'}`}>
                                            {formatPrice(bid.amount)}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* End Vote Section */}
                        <div className="mt-4 pt-4 border-t border-white/5">
                            <button
                                onClick={handleVoteEnd}
                                className={`w-full py-4 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] italic transition-all flex items-center justify-center gap-3 ${hasVotedToEnd
                                        ? 'bg-red-500/10 text-red-500 border border-red-500/20 shadow-lg shadow-red-500/10'
                                        : 'bg-white/5 text-slate-600 border border-white/5 hover:bg-white/10 hover:text-slate-400'
                                    }`}
                            >
                                <span className="material-symbols-outlined text-sm font-bold">cancel</span>
                                {hasVotedToEnd ? 'CANCEL EXIT VOTE' : 'VOTE TO END SESSION'}
                                <span className="ml-auto opacity-60">({endVoteCount}/{endVoteTotalNeeded || '?'})</span>
                            </button>
                        </div>
                    </div>
                </div>
            </main>

            {/* Overlays (Sold/Skipped) */}
            {(soldInfo || soldInfo?.skipped) && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 glass backdrop-blur-md animate-fade-in">
                    <div className="max-w-md w-full glass rounded-[40px] p-12 text-center border-white/10 shadow-[0_0_100px_rgba(140,43,238,0.2)] animate-scale-in">
                        {soldInfo.skipped ? (
                            <>
                                <div className="w-24 h-24 rounded-full bg-slate-800 flex items-center justify-center mx-auto mb-8 border border-white/10">
                                    <span className="material-symbols-outlined text-5xl text-slate-500 italic">block</span>
                                </div>
                                <h2 className="text-4xl font-black text-white italic tracking-tighter uppercase mb-2">UNSOLD</h2>
                                <p className="text-slate-400 font-medium">No suitable offers were received for this star.</p>
                            </>
                        ) : (
                            <>
                                <div className="w-24 h-24 rounded-full bg-accent-gold/20 flex items-center justify-center mx-auto mb-8 border-2 border-accent-gold/40 pulse-glow">
                                    <span className="material-symbols-outlined text-5xl text-accent-gold italic">gavel</span>
                                </div>
                                <div className="space-y-1 mb-8">
                                    <h2 className="text-sm font-black text-accent-gold uppercase tracking-[0.4em] italic leading-none">DEAL CLOSED</h2>
                                    <h3 className="text-4xl font-black text-white italic tracking-tighter uppercase leading-none hero-gradient-text py-2">
                                        {soldInfo.player?.name} SOLD
                                    </h3>
                                </div>
                                <div className="glass rounded-2xl p-6 border-white/5 space-y-4 mb-8">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Final Price</span>
                                        <span className="text-3xl font-black text-white italic font-display">{formatPrice(soldInfo.price)}</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-4 border-t border-white/5">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">New Manager</span>
                                        <span className="text-lg font-black text-primary italic uppercase tracking-tighter">
                                            {soldInfo.buyer?.username === user?.username ? 'YOU 🎉' : soldInfo.buyer?.username}
                                        </span>
                                    </div>
                                </div>
                            </>
                        )}
                        <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] animate-pulse italic">Preparing next star...</p>
                    </div>
                </div>
            )}
        </div>
    );
}
