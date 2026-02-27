'use client';

import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import Navbar from '@/components/Navbar';

export default function LandingPage() {
    const { user } = useAuth();

    return (
        <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden stadium-bg font-display text-slate-100 selection:bg-primary/30 pt-20">
            <Navbar />

            {/* Hero Section */}
            <main className="flex-1 flex flex-col items-center justify-center pt-20 pb-32 px-6">
                <div className="max-w-4xl w-full text-center space-y-8">
                    <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase tracking-widest mb-4">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                        </span>
                        Live Season 4 Now Active
                    </div>

                    <h1 className="text-6xl md:text-8xl font-black leading-[0.9] tracking-tighter uppercase hero-gradient-text drop-shadow-2xl">
                        Build The Ultimate Squad
                    </h1>

                    <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto font-medium leading-relaxed">
                        The most immersive live football auction experience. Draft your stars, manage your finances, and dominate the global league.
                    </p>

                    <div className="pt-8">
                        <Link href={user ? "/lobbies" : "/register"} className="group relative inline-flex items-center justify-center px-10 py-5 font-black tracking-widest text-white uppercase transition-all duration-200 bg-primary rounded-xl pulse-glow hover:scale-105 active:scale-95 overflow-hidden">
                            <div className="absolute inset-0 bg-gradient-to-r from-[#8c2bee] via-[#a855f7] to-[#8c2bee] bg-[length:200%_100%] animate-pulse"></div>
                            <span className="relative flex items-center gap-3 text-xl">
                                Enter the Arena
                                <span className="material-symbols-outlined font-bold">arrow_forward</span>
                            </span>
                        </Link>
                        <p className="mt-4 text-xs text-slate-500 font-bold uppercase tracking-widest">Free to play • No download required</p>
                    </div>
                </div>

                {/* Features Grid */}
                <div className="max-w-7xl w-full mt-32 grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="glass p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-3xl">schedule</span>
                        </div>
                        <h3 className="text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">Real-time Bidding</h3>
                        <p className="text-slate-400 leading-relaxed">
                            Engage in high-stakes live auctions. Outsmart other managers in split-second bidding wars for the world's top talent.
                        </p>
                    </div>

                    <div className="glass p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-3xl">trophy</span>
                        </div>
                        <h3 className="text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">Global Leaderboards</h3>
                        <p className="text-slate-400 leading-relaxed">
                            Climb the ranks from local leagues to the Champions Arena. Earn exclusive digital collectibles and seasonal rewards.
                        </p>
                    </div>

                    <div className="glass p-8 rounded-2xl group hover:border-primary/50 transition-all duration-300">
                        <div className="size-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-primary text-3xl">memory</span>
                        </div>
                        <h3 className="text-xl font-bold mb-3 text-accent-gold uppercase tracking-tight">AI Simulations</h3>
                        <p className="text-slate-400 leading-relaxed">
                            Advanced multi-agent simulations determine match outcomes based on your tactical depth and player chemistry.
                        </p>
                    </div>
                </div>
            </main>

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
