'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import Navbar from '@/components/Navbar';

function formatPrice(amount: number | string): string {
    const num = typeof amount === 'string' ? parseInt(amount) : amount;
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num.toString();
}

export default function ResultsPage() {
    const params = useParams();
    const lobbyId = params.lobbyId as string;
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
    const [matchResult, setMatchResult] = useState<any>(null);
    const [matchTeamA, setMatchTeamA] = useState<any>(null);
    const [matchTeamB, setMatchTeamB] = useState<any>(null);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/');
            return;
        }
        if (user) {
            loadResults();
        }
    }, [user, authLoading]);

    const loadResults = async () => {
        try {
            const data = await api.getResults(lobbyId);
            setResults(data.results);
            if (data.matchResults) {
                setMatchResult({
                    goalsA: data.matchResults.goalsA,
                    goalsB: data.matchResults.goalsB
                });
                setMatchTeamA(data.results[0]);
                setMatchTeamB(data.results[1]);
            }
        } catch (err) {
            console.error('Failed to load results:', err);
        } finally {
            setLoading(false);
        }
    };

    if (authLoading || loading) {
        return <div className="loading-page"><div className="spinner"></div></div>;
    }

    const getRankClass = (index: number) => {
        if (index === 0) return 'rank-1';
        if (index === 1) return 'rank-2';
        if (index === 2) return 'rank-3';
        return 'rank-default';
    };

    return (
        <div className="bg-background min-h-screen text-slate-100 selection:bg-primary/30 font-sans premium-bg overflow-x-hidden pb-12">
            <Navbar />

            <main className="max-w-[1400px] mx-auto px-6 py-12 relative z-10">
                {/* Header / Celebration */}
                <div className="text-center space-y-4 mb-12 md:mb-20">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent-gold/10 border border-accent-gold/20 text-accent-gold text-[8px] md:text-[10px] font-black uppercase tracking-[0.3em] mb-4 italic">
                        <span className="material-symbols-outlined text-sm">military_tech</span>
                        Season Finale
                    </div>
                    <h1 className="text-4xl md:text-8xl font-black tracking-tighter text-white uppercase italic leading-none hero-gradient-text drop-shadow-2xl">
                        Arena Results
                    </h1>
                    <p className="text-xs md:text-lg text-slate-400 font-medium max-w-xl mx-auto italic px-4">
                        The hammer has fallen. Behold the supreme managers of the draft.
                    </p>
                </div>

                {/* Podium Section */}
                {results.length >= 3 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-20 items-end">
                        {/* 2nd Place */}
                        <div className="order-2 md:order-1 glass rounded-[32px] p-8 border-white/5 bg-gradient-to-t from-slate-400/5 to-transparent flex flex-col items-center gap-6 group hover:translate-y-[-8px] transition-all duration-500">
                            <div className="w-16 h-16 rounded-2xl bg-slate-400/20 border-2 border-slate-400/40 flex items-center justify-center text-slate-400 text-3xl font-black italic">2</div>
                            <div className="text-center space-y-1">
                                <h3 className="text-xl font-black text-white uppercase italic tracking-tighter">{results[1].username}</h3>
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest text-slate-400">Vice Champion</p>
                            </div>
                            <div className="text-3xl font-black text-white italic">{results[1].squadRating}</div>
                        </div>

                        {/* 1st Place */}
                        <div className="order-1 md:order-2 glass rounded-[40px] p-12 border-primary/20 bg-gradient-to-t from-primary/10 to-transparent flex flex-col items-center gap-8 group hover:translate-y-[-12px] transition-all duration-500 relative overflow-hidden -mt-8">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-accent-gold animate-pulse"></div>
                            <div className="w-24 h-24 rounded-[32px] bg-accent-gold/20 border-2 border-accent-gold/50 flex items-center justify-center text-accent-gold text-5xl font-black italic pulse-glow">1</div>
                            <div className="text-center space-y-2">
                                <h2 className="text-3xl font-black text-white uppercase italic tracking-tighter hero-gradient-text">{results[0].username}</h2>
                                <p className="text-xs font-black text-accent-gold uppercase tracking-[0.4em] italic leading-none">Grand Master</p>
                            </div>
                            <div className="text-5xl font-black text-white italic tracking-widest">{results[0].squadRating}</div>
                        </div>

                        {/* 3rd Place */}
                        <div className="order-3 md:order-3 glass rounded-[32px] p-6 md:p-8 border-white/5 bg-gradient-to-t from-orange-500/5 to-transparent flex flex-col items-center gap-4 md:gap-6 group hover:translate-y-[-8px] transition-all duration-500">
                            <div className="w-12 h-12 md:w-16 md:h-16 rounded-2xl bg-orange-500/20 border-2 border-orange-500/40 flex items-center justify-center text-orange-500 text-2xl md:text-3xl font-black italic">3</div>
                            <div className="text-center space-y-1">
                                <h3 className="text-lg md:text-xl font-black text-white uppercase italic tracking-tighter">{results[2].username}</h3>
                                <p className="text-[8px] md:text-[10px] font-black text-slate-500 uppercase tracking-widest text-orange-400">Bronze Elite</p>
                            </div>
                            <div className="text-2xl md:text-3xl font-black text-white italic">{results[2].squadRating}</div>
                        </div>
                    </div>
                )}

                <div className="grid lg:grid-cols-12 gap-12">
                    {/* Leaderboard List */}
                    <div className="lg:col-span-12 space-y-4">
                        <div className="flex items-center justify-between px-6">
                            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 italic">Full Standings</h3>
                        </div>
                        <div className="space-y-3">
                            {results.map((team, index) => (
                                <div key={team.userId} className="group">
                                    <div
                                        className={`glass rounded-2xl p-6 flex items-center gap-6 border-white/5 cursor-pointer transition-all duration-300 ${expandedTeam === team.userId ? 'border-primary/40 bg-primary/5' : 'hover:border-primary/20 hover:bg-white/5'
                                            }`}
                                        onClick={() => setExpandedTeam(expandedTeam === team.userId ? null : team.userId)}
                                    >
                                        <div className="w-12 h-12 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center font-black text-lg text-white">
                                            {index + 1}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3">
                                                <h4 className="text-lg font-black text-white uppercase italic tracking-tight">{team.username}</h4>
                                                {team.userId === user?.id && (
                                                    <span className="text-[8px] font-black uppercase tracking-widest bg-primary/20 text-primary px-2 py-0.5 rounded border border-primary/20 italic">YOU</span>
                                                )}
                                            </div>
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">
                                                {team.playerCount} Players Recruited • Click to inspect squad
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest leading-none">Rating</p>
                                            <p className="text-2xl font-black text-white italic">{team.squadRating}</p>
                                        </div>
                                        <span className={`material-symbols-outlined text-slate-600 transition-transform duration-300 ${expandedTeam === team.userId ? 'rotate-180' : ''}`}>
                                            expand_more
                                        </span>
                                    </div>

                                    {/* Expanded Squad View */}
                                    {expandedTeam === team.userId && (
                                        <div className="mt-2 glass rounded-2xl p-6 border-white/5 bg-black/40 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 animate-slide-in">
                                            {team.players.map((player: any, i: number) => (
                                                <div key={i} className="p-4 bg-white/5 rounded-xl border border-white/5 flex flex-col gap-3">
                                                    <div className="flex justify-between items-start">
                                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest italic">{player.position}</span>
                                                        <span className="text-lg font-black text-white italic">{player.rating}</span>
                                                    </div>
                                                    <h5 className="font-black text-white uppercase tracking-tight leading-none truncate">{player.name}</h5>
                                                    <div className="pt-2 border-t border-white/5 flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                                                        <span>Cost</span>
                                                        <span className="text-accent-gold">{formatPrice(player.priceBought)}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Match Simulation (Stadium Scoreboard) */}
                {matchResult && matchTeamA && matchTeamB && (
                    <div className="mt-20">
                        <div className="glass rounded-[40px] p-12 border-white/5 relative overflow-hidden bg-gradient-to-b from-slate-900 to-black">
                            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent"></div>

                            <div className="flex flex-col items-center gap-12 relative z-10">
                                <h2 className="text-xs font-black uppercase tracking-[0.5em] text-slate-500 italic">EXHIBITION MATCH ENGINE</h2>

                                <div className="w-full flex flex-col md:flex-row items-center justify-center gap-8 md:gap-24">
                                    <div className="text-center md:text-right space-y-2 md:space-y-4 flex-1">
                                        <p className="text-[8px] md:text-[10px] font-black text-primary uppercase tracking-widest">Home Team</p>
                                        <h3 className="text-2xl md:text-5xl font-black text-white uppercase italic tracking-tighter">{matchTeamA.username}</h3>
                                        <div className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-[0.2em] italic">Rating: {matchTeamA.squadRating}</div>
                                    </div>

                                    <div className="flex items-center gap-4 md:gap-8">
                                        <div className="text-5xl md:text-9xl font-black italic text-white leading-none tracking-tighter drop-shadow-2xl">
                                            {matchResult.goalsA}
                                        </div>
                                        <div className="text-lg md:text-2xl font-black text-primary italic px-4 py-1.5 md:px-6 md:py-2 bg-primary/10 border border-primary/20 rounded-full">VS</div>
                                        <div className="text-5xl md:text-9xl font-black italic text-white leading-none tracking-tighter drop-shadow-2xl">
                                            {matchResult.goalsB}
                                        </div>
                                    </div>

                                    <div className="text-center md:text-left space-y-2 md:space-y-4 flex-1">
                                        <p className="text-[8px] md:text-[10px] font-black text-primary uppercase tracking-widest">Away Team</p>
                                        <h3 className="text-2xl md:text-5xl font-black text-white uppercase italic tracking-tighter">{matchTeamB.username}</h3>
                                        <div className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-[0.2em] italic">Rating: {matchTeamB.squadRating}</div>
                                    </div>
                                </div>

                                <div className="px-8 py-3 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-slate-500 uppercase tracking-[0.3em] inline-flex items-center gap-3 italic">
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                                    Simulation Finalized • Full-Time
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Final Actions */}
                <div className="mt-20 flex flex-col sm:flex-row items-center justify-center gap-6">
                    <button
                        onClick={() => router.push('/lobby/create')}
                        className="group relative px-12 py-5 bg-primary rounded-2xl font-black uppercase tracking-widest text-white transition-all overflow-hidden hover:scale-[1.05] active:scale-[0.95] flex items-center gap-3 shadow-2x shadow-primary/40"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
                        <span className="material-symbols-outlined font-black">add_circle</span>
                        NEW AUCTION
                    </button>
                    <button
                        onClick={() => router.push('/lobbies')}
                        className="px-10 py-5 bg-white/5 border border-white/10 rounded-2xl font-black uppercase tracking-widest text-slate-300 hover:bg-white/10 hover:text-white transition-all flex items-center gap-3 italic"
                    >
                        <span className="material-symbols-outlined font-black">stadium</span>
                        BROWSE ARENAS
                    </button>
                </div>
            </main>
        </div>
    );
}
