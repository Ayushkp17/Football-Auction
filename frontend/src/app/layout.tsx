import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/hooks/useAuth';

const inter = Inter({ 
    subsets: ['latin'],
    display: 'swap',
    variable: '--font-inter',
});

export const viewport: Viewport = {
    themeColor: '#0a0e17',
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
    userScalable: true,
};

export const metadata: Metadata = {
    title: 'Arena.HQ | The Ultimate Football Auction Experience',
    description: 'Immersive real-time football auction game. Draft your stars, manage your finances, and dominate the global league in high-stakes simulations.',
    keywords: ['football auction', 'fantasy football', 'live draft', 'soccer manager', 'multiplayer game'],
    authors: [{ name: 'Arena.HQ Team' }],
    openGraph: {
        title: 'Arena.HQ | Build Your Dream Squad',
        description: 'Join the most immersive live football auction experience. Real-time bidding, tactical managing, and global glory.',
        siteName: 'Arena.HQ',
        type: 'website',
        locale: 'en_US',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Arena.HQ | Live Football Auction Arena',
        description: 'Outsmart other managers in live bidding wars. Build your ultimate squad today.',
    },
    robots: {
        index: true,
        follow: true,
    },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className={`${inter.variable}`}>
            <head>
                <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" />
            </head>
            <body className="antialiased">
                <AuthProvider>
                    {children}
                </AuthProvider>
            </body>
        </html>
    );
}
