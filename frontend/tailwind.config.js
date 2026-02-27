/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./src/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
        extend: {
            colors: {
                'primary': 'var(--accent-primary)',
                'secondary': 'var(--bg-secondary)',
                'background-dark': 'var(--bg-primary)',
                'accent-gold': 'var(--accent-gold)',
                'neon-green': '#39FF14',
                'deep-space': '#0a0e17',
                'electric-purple': '#8c2bee',
                'ghost-indigo': '#1e213a',
                'muted-steel': '#9ca3af',
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
            },
            backgroundImage: {
                'accent-gradient': 'var(--accent-gradient)',
                'gold-gradient': 'var(--accent-gold-gradient)',
            },
        },
    },
    plugins: [],
}
