# ⚽ Football Auction Arena

Real-time multiplayer football auction game. Build your dream squad by bidding against other players in a live, IPL-style auction!

## 🎮 Features

- **Real-time Auction** — Live bidding with Socket.io
- **Session-based Economy** — Budget per lobby, no persistent wallet
- **75+ Football Players** — From Premier League, La Liga, Serie A, Bundesliga, Ligue 1
- **Server-Authoritative** — All validation server-side, preventing cheating
- **Match Simulation** — Basic rating-based match outcome
- **100% Free** — No real money involved

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Real-time | Socket.io |
| Database | PostgreSQL + Prisma ORM |
| Cache | Redis (auction state) |
| Auth | JWT + bcrypt + HTTP-only cookies |

## 📋 Prerequisites

1. **Node.js** v18+ — [nodejs.org](https://nodejs.org)
2. **PostgreSQL** — [postgresql.org](https://postgresql.org/download/)
3. **Redis** — [Use Memurai for Windows](https://www.memurai.com/) or Redis via WSL/Docker

## 🚀 Setup

### 1. Clone & Configure

```bash
# Copy environment file
cp .env.example backend/.env

# Edit backend/.env with your database credentials
```

### 2. Backend Setup

```bash
cd backend
npm install

# Generate Prisma client
npx prisma generate

# Create database tables
npx prisma migrate dev --name init

# Seed player data
npm run seed

# Start backend
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

### 4. Open the Game

- Frontend: [http://localhost:3000](http://localhost:3000)
- Backend API: [http://localhost:4000](http://localhost:4000)
- Health check: [http://localhost:4000/api/health](http://localhost:4000/api/health)

## 🎯 How to Play

1. **Register** an account
2. **Create a lobby** or **join** with an invite code
3. **Wait** for other players (2-6 per lobby)
4. **Host starts** the auction
5. **Bid** on players within your budget
6. **Build** the best squad
7. **Win** by having the highest average squad rating

## 🔒 Security

- JWT with 15-minute expiry
- Refresh tokens in HTTP-only cookies
- bcrypt password hashing (12 rounds)
- Rate limiting on login/register/bids
- Server-authoritative bid validation
- One socket connection per user per lobby

## 📁 Project Structure

```
football_Auction/
├── backend/
│   ├── prisma/          # Schema + seed data
│   ├── src/
│   │   ├── config/      # env, redis, db
│   │   ├── controllers/ # auth, lobby routes
│   │   ├── middlewares/  # auth, rate limiting
│   │   ├── services/    # auth, lobby, auction, team
│   │   ├── sockets/     # Socket.io handlers
│   │   └── server.ts    # Entry point
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/         # Next.js pages
│   │   ├── components/  # UI components
│   │   ├── hooks/       # useAuth, useSocket
│   │   └── lib/         # API client
│   └── package.json
├── .env.example
└── README.md
```

## ⚖️ Legal

- Uses player **names only** — no official logos, photos, or branding
- All player ratings are **custom/fictional**
- No copyrighted assets
- No trademarked content
