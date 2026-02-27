'use client';

import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';

export default function Navbar() {
    const { user, logout } = useAuth();
    const router = useRouter();

    const handleLogout = () => {
        logout();
        router.push('/');
    };

    return (
        <nav className="fixed top-0 left-0 w-full z-[100] h-20 glass backdrop-blur-xl border-b border-white/5 flex items-center px-12 justify-between">
            <Link href="/" className="flex items-center gap-3 group">
                <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
                    <span className="material-symbols-outlined font-black">stadium</span>
                </div>
                <span className="text-xl font-black italic tracking-tighter text-white uppercase group-hover:hero-gradient-text transition-all">
                    Football Arena
                </span>
            </Link>

            <div className="flex items-center gap-8">
                {user ? (
                    <>
                        <div className="hidden md:flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/5">
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Manager: </span>
                            <span className="text-xs font-black text-white italic uppercase tracking-tight">{user.username}</span>
                        </div>
                        <div className="flex items-center gap-4">
                            <Link
                                href="/lobby/create"
                                className="px-6 py-2.5 bg-primary/10 border border-primary/20 rounded-xl text-[10px] font-black uppercase tracking-widest text-primary hover:bg-primary hover:text-white transition-all italic"
                            >
                                Create Lobby
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="px-6 py-2.5 bg-white/5 border border-white/5 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-500 hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/20 transition-all italic"
                            >
                                Sign Out
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="flex items-center gap-4">
                        <Link
                            href="/login"
                            className="px-8 py-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 hover:text-white transition-all italic"
                        >
                            Log In
                        </Link>
                        <Link
                            href="/register"
                            className={`px-8 py-3 bg-primary rounded-xl text-[10px] font-black uppercase tracking-[0.2em] text-white shadow-lg shadow-primary/20 hover:scale-[1.05] active:scale-[0.95] transition-all italic`}
                        >
                            Get Started
                        </Link>
                    </div>
                )}
            </div>
        </nav>
    );
}
