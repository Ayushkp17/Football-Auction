'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function RegisterPage() {
    const { register } = useAuth();
    const router = useRouter();
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }
        if (password.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }
        if (username.length < 3) {
            setError('Username must be at least 3 characters');
            return;
        }

        setLoading(true);
        try {
            await register(username, email, password);
            router.push('/lobbies');
        } catch (err: any) {
            setError(err.message || 'Registration failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-background-dark text-slate-100 flex items-center justify-center min-h-screen p-4 stadium-bg font-display selection:bg-primary/30">
            {/* Top Navigation Overlay */}
            <header className="fixed top-0 left-0 right-0 z-50 px-10 py-6 flex justify-between items-center bg-transparent">
                <Link href="/" className="flex items-center gap-2">
                    <div className="bg-primary p-1.5 rounded-lg">
                        <span className="material-symbols-outlined text-white text-xl leading-none">sports_soccer</span>
                    </div>
                    <h1 className="text-xl font-extrabold tracking-tight text-white uppercase italic">Football <span className="text-primary">Auction</span></h1>
                </Link>
                <div className="hidden md:flex gap-6 text-sm font-medium text-slate-400">
                    <a className="hover:text-primary transition-colors" href="#">How it works</a>
                    <a className="hover:text-primary transition-colors" href="#">Marketplace</a>
                    <a className="hover:text-primary transition-colors" href="#">Leaderboard</a>
                </div>
            </header>

            {/* Main Auth Container */}
            <main className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 glass rounded-xl overflow-hidden shadow-2xl relative">
                {/* Left Column: Hero (Desktop Only) */}
                <div className="hidden lg:flex flex-col justify-center items-center p-12 relative border-r border-white/10 overflow-hidden bg-background-dark/40">
                    <div className="absolute inset-0 bg-primary/5 pointer-events-none"></div>
                    <div className="relative z-10 text-center">
                        <div className="mb-8 flex justify-center">
                            <div className="relative">
                                <div className="w-48 h-48 bg-gradient-to-tr from-primary/30 to-accent-gold/20 rounded-full blur-3xl absolute -inset-4"></div>
                                <span className="material-symbols-outlined text-[120px] text-accent-gold drop-shadow-[0_0_20px_rgba(242,208,13,0.4)] relative">emoji_events</span>
                                <div className="absolute -bottom-2 -right-2 bg-primary rounded-full p-3 shadow-lg pulse-glow">
                                    <span className="material-symbols-outlined text-white text-2xl">trending_up</span>
                                </div>
                            </div>
                        </div>
                        <h2 className="text-4xl font-black text-white mb-4 tracking-tight leading-tight uppercase">JOIN THE<br /><span className="text-primary italic">ELITE</span></h2>
                        <p className="text-slate-400 max-w-xs mx-auto text-lg">Start your journey as a world-class manager. Scout talent, build your squad, and claim your glory.</p>

                        <div className="mt-12 flex items-center gap-4 justify-center bg-white/5 py-3 px-6 rounded-full border border-white/10">
                            <div className="flex -space-x-2">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="w-8 h-8 rounded-full border-2 border-background-dark bg-slate-700 flex items-center justify-center text-[10px] font-bold">
                                        JD
                                    </div>
                                ))}
                            </div>
                            <p className="text-sm font-semibold text-slate-300">Join 12,000+ Managers</p>
                        </div>
                    </div>
                </div>

                {/* Right Column: Form */}
                <div className="p-8 lg:p-16 flex flex-col justify-center bg-background-dark/20">
                    <div className="w-full max-w-md mx-auto">
                        {/* Mobile Logo */}
                        <div className="lg:hidden flex justify-center mb-8">
                            <h1 className="text-2xl font-black text-white italic tracking-tight">FOOTBALL <span className="text-primary">AUCTION</span></h1>
                        </div>

                        {/* Tabs */}
                        <div className="flex bg-background-dark/50 p-1 rounded-lg border border-white/10 mb-8">
                            <Link href="/login" className="flex-1 py-2.5 text-center text-sm font-bold rounded-md text-slate-400 hover:text-slate-200 transition-all">LOGIN</Link>
                            <Link href="/register" className="flex-1 py-2.5 text-center text-sm font-bold rounded-md bg-primary text-white transition-all shadow-lg">SIGN UP</Link>
                        </div>

                        <div className="space-y-6">
                            <div>
                                <h3 className="text-2xl font-bold text-white mb-1">Create Account</h3>
                                <p className="text-slate-400 text-sm">Enter your details to join the arena.</p>
                            </div>

                            {error && (
                                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm font-medium">
                                    {error}
                                </div>
                            )}

                            <form className="space-y-4" onSubmit={handleSubmit}>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Username</label>
                                    <div className="relative">
                                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-xl">person</span>
                                        <input
                                            type="text"
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            className="w-full bg-background-dark border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary rounded-lg py-3.5 pl-12 text-slate-100 placeholder:text-slate-600 transition-all"
                                            placeholder="Choose a username"
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                                    <div className="relative">
                                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-xl">mail</span>
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="w-full bg-background-dark border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary rounded-lg py-3.5 pl-12 text-slate-100 placeholder:text-slate-600 transition-all"
                                            placeholder="manager@club.com"
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Password</label>
                                        <div className="relative">
                                            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-xl">lock</span>
                                            <input
                                                type="password"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                className="w-full bg-background-dark border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary rounded-lg py-3.5 pl-12 text-slate-100 placeholder:text-slate-600 transition-all text-sm"
                                                placeholder="••••••••"
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Confirm</label>
                                        <div className="relative">
                                            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-xl">verified_user</span>
                                            <input
                                                type="password"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                className="w-full bg-background-dark border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary rounded-lg py-3.5 pl-12 text-slate-100 placeholder:text-slate-600 transition-all text-sm"
                                                placeholder="••••••••"
                                                required
                                            />
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-gradient-to-r from-primary to-indigo-600 hover:from-primary/90 hover:to-indigo-500 text-white font-black py-4 rounded-lg shadow-xl shadow-primary/20 flex items-center justify-center gap-3 transition-all active:scale-[0.98] group disabled:opacity-50"
                                >
                                    {loading ? 'CREATING CONTRACT...' : 'JOIN THE ACADEMY'}
                                    <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">person_add</span>
                                </button>
                            </form>
                        </div>

                        {/* Footer Links */}
                        <footer className="mt-12 text-center text-xs font-medium text-slate-500 space-x-4">
                            <a href="#" className="hover:text-slate-300 transition-colors">Privacy Policy</a>
                            <span className="text-slate-700">•</span>
                            <a href="#" className="hover:text-slate-300 transition-colors">Terms of Service</a>
                            <span className="text-slate-700">•</span>
                            <a href="#" className="hover:text-slate-300 transition-colors">Support</a>
                        </footer>
                    </div>
                </div>
            </main>
        </div>
    );
}
