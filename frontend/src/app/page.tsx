'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';

export default function LandingPage() {
    const { user, guestLogin } = useAuth();
    const router = useRouter();
    const [showGuestForm, setShowGuestForm] = useState(false);
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleEnterArena = () => {
        if (user) {
            router.push('/lobbies');
        } else {
            setShowGuestForm(true);
        }
    };

    const handleSubmitGuest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name || !age) return;
        
        setIsSubmitting(true);
        try {
            await guestLogin(name, Number(age));
            router.push('/lobbies');
        } catch (error) {
            console.error('Guest login failed:', error);
            alert('Something went wrong. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden stadium-bg font-display text-slate-100 selection:bg-primary/30 pt-20">
            <Navbar />

            {/* Hero Section */}
            <main className="flex-1 flex flex-col items-center justify-center pt-10 md:pt-20 pb-20 md:pb-32 px-6">
                <section className="max-w-4xl w-full text-center space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-1000">
                    <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] md:text-xs font-bold uppercase tracking-widest mb-4">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                        </span>
                        Live Season 4 Now Active
                    </div>

                    <h1 className="text-3xl sm:text-5xl md:text-8xl font-black leading-[0.9] tracking-tighter uppercase hero-gradient-text drop-shadow-2xl py-2">
                        Build The Ultimate Squad
                    </h1>

                    <p className="text-base md:text-xl text-slate-400 max-w-2xl mx-auto font-medium leading-relaxed">
                        The most immersive live football auction experience. Draft your stars, manage your finances, and dominate the global league.
                    </p>

                    <div className="pt-8">
                        <button 
                            onClick={handleEnterArena}
                            aria-label="Enter the Auction Arena"
                            title="Enter the Arena"
                            className="group relative inline-flex items-center justify-center px-8 md:px-10 py-4 md:py-5 font-black tracking-widest text-white uppercase transition-all duration-200 bg-primary rounded-xl pulse-glow hover:scale-105 active:scale-95 overflow-hidden"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-[#8c2bee] via-[#a855f7] to-[#8c2bee] bg-[length:200%_100%] animate-pulse"></div>
                            <span className="relative flex items-center gap-3 text-lg md:text-xl">
                                Enter the Arena
                                <span className="material-symbols-outlined font-bold">arrow_forward</span>
                            </span>
                        </button>
                        <p className="mt-4 text-[10px] md:text-xs text-slate-500 font-bold uppercase tracking-widest">Free to play • No download required</p>
                    </div>
                </section>

                {/* Features Grid */}
                <section className="max-w-7xl w-full mt-20 md:mt-32 grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="glass p-6 md:p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-12 md:size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-2xl md:text-3xl">schedule</span>
                        </div>
                        <h2 className="text-lg md:text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">Real-time Bidding</h2>
                        <p className="text-sm md:text-base text-slate-400 leading-relaxed">
                            Engage in high-stakes live auctions. Outsmart other managers in split-second bidding wars for the world's top talent.
                        </p>
                    </div>

                    <div className="glass p-6 md:p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-12 md:size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-2xl md:text-3xl">trophy</span>
                        </div>
                        <h2 className="text-lg md:text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">Global Leaderboards</h2>
                        <p className="text-sm md:text-base text-slate-400 leading-relaxed">
                            Climb the ranks from local leagues to the Champions Arena. Earn exclusive digital collectibles and seasonal rewards.
                        </p>
                    </div>

                    <div className="glass p-6 md:p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-12 md:size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-2xl md:text-3xl">memory</span>
                        </div>
                        <h2 className="text-lg md:text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">AI Simulations</h2>
                        <p className="text-sm md:text-base text-slate-400 leading-relaxed">
                            Advanced multi-agent simulations determine match outcomes based on your tactical depth and player chemistry.
                        </p>
                    </div>
                </section>
            </main>

            {/* Guest Modal */}
            {showGuestForm && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
                    <div className="glass w-full max-w-md p-8 rounded-3xl border border-white/10 shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-black italic uppercase tracking-tight hero-gradient-text">Manager Profile</h2>
                            <button onClick={() => setShowGuestForm(false)} className="text-slate-500 hover:text-white transition-colors">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        
                        <p className="text-sm text-slate-400 mb-8 font-medium">To enter the auction arena, we just need a few details about you. No registration required.</p>
                        
                        <form onSubmit={handleSubmitGuest} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 italic ml-1">Manager Name</label>
                                <input 
                                    type="text" 
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Enter your name..."
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-primary/50 transition-all font-bold text-white placeholder:text-slate-600"
                                    required
                                    minLength={3}
                                    maxLength={20}
                                />
                            </div>
                            
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 italic ml-1">Age</label>
                                <input 
                                    type="number" 
                                    value={age}
                                    onChange={(e) => setAge(e.target.value)}
                                    placeholder="Enter your age..."
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-5 py-4 focus:outline-none focus:border-primary/50 transition-all font-bold text-white placeholder:text-slate-600"
                                    required
                                    min={1}
                                    max={99}
                                />
                            </div>
                            
                            <button 
                                type="submit" 
                                disabled={isSubmitting}
                                className="w-full py-5 bg-primary rounded-xl font-black uppercase tracking-widest text-white shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
                            >
                                <span className="flex items-center justify-center gap-3">
                                    {isSubmitting ? 'Entering...' : 'Start Managing'}
                                    {!isSubmitting && <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">sports_soccer</span>}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Footer */}
            <footer className="mt-auto border-t border-primary/10 glass py-12">
                <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
                    <div className="flex flex-col items-center md:items-start gap-4">
                        <div className="flex items-center gap-2 opacity-80">
                            <span className="material-symbols-outlined text-primary">sports_soccer</span>
                            <span className="font-black uppercase tracking-tighter text-lg">Arena</span>
                        </div>
                        <p className="text-slate-500 text-sm">© 2024 Football Auction Arena. Powered by Next-Gen Simulations.</p>
                    </div>

                    <div className="flex gap-8">
                        <a className="text-slate-400 hover:text-primary transition-colors" href="#"><span className="material-symbols-outlined">brand_family</span></a>
                        <a className="text-slate-400 hover:text-primary transition-colors" href="#"><span className="material-symbols-outlined">hub</span></a>
                        <a className="text-slate-400 hover:text-primary transition-colors" href="#"><span className="material-symbols-outlined">alternate_email</span></a>
                    </div>

                    <div className="flex gap-6 text-xs font-bold uppercase tracking-widest text-slate-500">
                        <a className="hover:text-slate-300 transition-colors" href="#">Terms</a>
                        <a className="hover:text-slate-300 transition-colors" href="#">Privacy</a>
                        <a className="hover:text-slate-300 transition-colors" href="#">Contact</a>
                    </div>
                </div>
            </footer>
        </div>
    );
}
