'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Navbar from '@/components/Navbar';

export default function CreateLobbyPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const [budget, setBudget] = useState(100);
    const [squadSize, setSquadSize] = useState(15);
    const [isPublic, setIsPublic] = useState(true);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    if (authLoading) return <div className="loading-page"><div className="spinner"></div></div>;
    if (!user) { router.push('/'); return null; }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const data = await api.createLobby({
                sportType: 'FOOTBALL',
                budget: budget * 1000000,
                squadSize,
                isPublic,
            });
            router.replace(`/lobby/${data.lobby.id}`);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-background min-h-screen text-slate-100 selection:bg-primary/30 font-sans premium-bg flex flex-col pt-20">
            <Navbar />

            <main className="flex-1 flex items-center justify-center p-4 md:p-6 relative z-10">
                <div className="max-w-2xl w-full glass rounded-[32px] md:rounded-[48px] p-6 md:p-12 border-white/5 relative overflow-hidden shadow-[0_0_80px_rgba(140,43,238,0.1)]">
                    <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/50 to-transparent"></div>

                    <div className="space-y-2 mb-8 md:mb-12 text-center">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[8px] md:text-[10px] font-black uppercase tracking-[0.3em] italic mb-4">
                            <span className="material-symbols-outlined text-xs">room_preferences</span>
                            Draft Configuration
                        </div>
                        <h1 className="text-3xl md:text-5xl font-black text-white italic tracking-tighter uppercase leading-none hero-gradient-text drop-shadow-xl py-2">
                            Deploy Arena
                        </h1>
                        <p className="text-xs md:text-sm text-slate-500 font-medium italic">Architect your custom auction environment.</p>
                        <p className="text-[8px] md:text-[10px] text-primary/60 font-black uppercase tracking-[0.2em] mt-2 italic flex items-center justify-center gap-1">
                            <span className="material-symbols-outlined text-[10px] md:text-[12px]">info</span>
                            Lobby expires if not started within 10 minutes
                        </p>
                    </div>

                    {error && (
                        <div className="mb-8 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-bold flex items-center gap-3 animate-shake">
                            <span className="material-symbols-outlined">error</span>
                            {error}
                        </div>
                    )}

                    <form className="space-y-8" onSubmit={handleSubmit}>
                        <div className="grid md:grid-cols-2 gap-8">
                            <div className="space-y-6">
                                {/* Sport Selector (Disabled for now) */}
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em] flex items-center gap-2 italic">
                                        <span className="material-symbols-outlined text-xs">sports_soccer</span>
                                        Discipline
                                    </label>
                                    <div className="w-full h-16 glass bg-white/5 rounded-2xl border border-white/5 px-6 flex items-center font-black text-white italic">
                                        ⚽ FOOTBALL
                                    </div>
                                </div>

                                {/* Squad Size */}
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em] flex items-center gap-2 italic">
                                        <span className="material-symbols-outlined text-xs">groups</span>
                                        Force Multiplier
                                    </label>
                                    <div className="relative group">
                                        <input
                                            type="number"
                                            className="w-full h-16 glass bg-white/5 rounded-2xl border border-white/5 px-6 font-black text-xl text-white italic focus:bg-white/10 focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all outline-none"
                                            value={squadSize}
                                            onChange={(e) => setSquadSize(Number(e.target.value))}
                                            min={5}
                                            max={25}
                                        />
                                        <span className="absolute right-6 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-600 uppercase tracking-widest italic">PLAYERS</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-6">
                                {/* Lobby Privacy */}
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em] flex items-center gap-2 italic">
                                        <span className="material-symbols-outlined text-xs">security</span>
                                        Visibility Status
                                    </label>
                                    <div className="grid grid-cols-2 gap-3 p-1 glass bg-white/5 rounded-2xl border border-white/5">
                                        <button
                                            type="button"
                                            className={`h-14 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest italic transition-all ${isPublic ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-500 hover:text-slate-300'}`}
                                            onClick={() => setIsPublic(true)}
                                        >
                                            <span className="material-symbols-outlined text-sm">public</span>
                                            Public
                                        </button>
                                        <button
                                            type="button"
                                            className={`h-14 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest italic transition-all ${!isPublic ? 'bg-slate-700 text-white shadow-lg shadow-slate-900/40' : 'text-slate-500 hover:text-slate-300'}`}
                                            onClick={() => setIsPublic(false)}
                                        >
                                            <span className="material-symbols-outlined text-sm">lock</span>
                                            Private
                                        </button>
                                    </div>
                                </div>

                                {/* Budget Logic */}
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em] flex items-center gap-2 italic">
                                        <span className="material-symbols-outlined text-xs">payments</span>
                                        Total Liquidity
                                    </label>
                                    <div className="space-y-4 pt-2">
                                        <input
                                            type="range"
                                            min={10}
                                            max={500}
                                            step={10}
                                            value={budget}
                                            onChange={(e) => setBudget(Number(e.target.value))}
                                            className="w-full h-2 bg-white/5 rounded-lg appearance-none cursor-pointer accent-primary"
                                        />
                                        <div className="flex justify-between items-end">
                                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">MIN 10M</span>
                                            <div className="text-3xl font-black text-accent-gold italic tracking-tighter drop-shadow-sm font-display leading-none">
                                                {budget}M
                                            </div>
                                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">MAX 500M</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            aria-label="Deploy Auction Session"
                            className="group relative w-full h-16 md:h-20 bg-primary rounded-[16px] md:rounded-[24px] font-black uppercase tracking-[0.2em] md:tracking-[0.3em] text-[10px] md:text-base text-white transition-all overflow-hidden hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-4 shadow-2xl shadow-primary/40 mt-8 md:mt-12 disabled:opacity-50 disabled:hover:scale-100 italic"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 pointer-events-none"></div>
                            {loading ? (
                                <span className="animate-spin material-symbols-outlined">sync</span>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined font-black">token</span>
                                    DEPLOY AUCTION SESSION
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </main>
        </div>
    );
}
