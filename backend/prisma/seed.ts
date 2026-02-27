import { PrismaClient, SportType, Position } from '@prisma/client';

const prisma = new PrismaClient();

const footballPlayers = [
    // Premier League
    { name: 'Erling Haaland', position: Position.FWD, rating: 91, base_price: 15000000, league: 'Premier League' },
    { name: 'Mohamed Salah', position: Position.FWD, rating: 89, base_price: 12000000, league: 'Premier League' },
    { name: 'Kevin De Bruyne', position: Position.MID, rating: 91, base_price: 14000000, league: 'Premier League' },
    { name: 'Bruno Fernandes', position: Position.MID, rating: 88, base_price: 10000000, league: 'Premier League' },
    { name: 'Bukayo Saka', position: Position.FWD, rating: 87, base_price: 9000000, league: 'Premier League' },
    { name: 'Martin Odegaard', position: Position.MID, rating: 88, base_price: 10000000, league: 'Premier League' },
    { name: 'Virgil van Dijk', position: Position.DEF, rating: 89, base_price: 11000000, league: 'Premier League' },
    { name: 'William Saliba', position: Position.DEF, rating: 86, base_price: 8000000, league: 'Premier League' },
    { name: 'Alisson Becker', position: Position.GK, rating: 89, base_price: 10000000, league: 'Premier League' },
    { name: 'Cole Palmer', position: Position.MID, rating: 86, base_price: 9000000, league: 'Premier League' },
    { name: 'Declan Rice', position: Position.MID, rating: 87, base_price: 9000000, league: 'Premier League' },
    { name: 'Alexander Isak', position: Position.FWD, rating: 86, base_price: 8000000, league: 'Premier League' },
    { name: 'Son Heung-min', position: Position.FWD, rating: 87, base_price: 9000000, league: 'Premier League' },
    { name: 'Ederson Moraes', position: Position.GK, rating: 87, base_price: 8000000, league: 'Premier League' },
    { name: 'Ruben Dias', position: Position.DEF, rating: 87, base_price: 9000000, league: 'Premier League' },

    // La Liga
    { name: 'Jude Bellingham', position: Position.MID, rating: 89, base_price: 13000000, league: 'La Liga' },
    { name: 'Vinicius Junior', position: Position.FWD, rating: 92, base_price: 16000000, league: 'La Liga' },
    { name: 'Robert Lewandowski', position: Position.FWD, rating: 89, base_price: 11000000, league: 'La Liga' },
    { name: 'Lamine Yamal', position: Position.FWD, rating: 85, base_price: 10000000, league: 'La Liga' },
    { name: 'Pedri', position: Position.MID, rating: 87, base_price: 9000000, league: 'La Liga' },
    { name: 'Rodri Hernandez', position: Position.MID, rating: 90, base_price: 12000000, league: 'La Liga' },
    { name: 'Antonio Rudiger', position: Position.DEF, rating: 86, base_price: 7000000, league: 'La Liga' },
    { name: 'Thibaut Courtois', position: Position.GK, rating: 89, base_price: 9000000, league: 'La Liga' },
    { name: 'Federico Valverde', position: Position.MID, rating: 88, base_price: 10000000, league: 'La Liga' },
    { name: 'Antoine Griezmann', position: Position.FWD, rating: 86, base_price: 7000000, league: 'La Liga' },
    { name: 'Marc-Andre ter Stegen', position: Position.GK, rating: 88, base_price: 8000000, league: 'La Liga' },
    { name: 'Gavi', position: Position.MID, rating: 83, base_price: 6000000, league: 'La Liga' },
    { name: 'Jules Kounde', position: Position.DEF, rating: 86, base_price: 8000000, league: 'La Liga' },
    { name: 'Dani Carvajal', position: Position.DEF, rating: 87, base_price: 7000000, league: 'La Liga' },
    { name: 'Raphinha', position: Position.FWD, rating: 85, base_price: 7000000, league: 'La Liga' },

    // Serie A
    { name: 'Lautaro Martinez', position: Position.FWD, rating: 89, base_price: 12000000, league: 'Serie A' },
    { name: 'Rafael Leao', position: Position.FWD, rating: 86, base_price: 9000000, league: 'Serie A' },
    { name: 'Nicolo Barella', position: Position.MID, rating: 88, base_price: 10000000, league: 'Serie A' },
    { name: 'Dusan Vlahovic', position: Position.FWD, rating: 85, base_price: 8000000, league: 'Serie A' },
    { name: 'Khvicha Kvaratskhelia', position: Position.FWD, rating: 86, base_price: 9000000, league: 'Serie A' },
    { name: 'Alessandro Bastoni', position: Position.DEF, rating: 86, base_price: 8000000, league: 'Serie A' },
    { name: 'Theo Hernandez', position: Position.DEF, rating: 86, base_price: 8000000, league: 'Serie A' },
    { name: 'Mike Maignan', position: Position.GK, rating: 87, base_price: 8000000, league: 'Serie A' },
    { name: 'Federico Chiesa', position: Position.FWD, rating: 83, base_price: 6000000, league: 'Serie A' },
    { name: 'Hakan Calhanoglu', position: Position.MID, rating: 85, base_price: 7000000, league: 'Serie A' },
    { name: 'Gleison Bremer', position: Position.DEF, rating: 84, base_price: 6000000, league: 'Serie A' },
    { name: 'Ademola Lookman', position: Position.FWD, rating: 84, base_price: 6000000, league: 'Serie A' },
    { name: 'Marcus Thuram', position: Position.FWD, rating: 84, base_price: 7000000, league: 'Serie A' },
    { name: 'Yann Sommer', position: Position.GK, rating: 85, base_price: 5000000, league: 'Serie A' },
    { name: 'Kim Min-jae', position: Position.DEF, rating: 85, base_price: 7000000, league: 'Serie A' },

    // Bundesliga
    { name: 'Florian Wirtz', position: Position.MID, rating: 88, base_price: 11000000, league: 'Bundesliga' },
    { name: 'Jamal Musiala', position: Position.MID, rating: 87, base_price: 10000000, league: 'Bundesliga' },
    { name: 'Harry Kane', position: Position.FWD, rating: 90, base_price: 14000000, league: 'Bundesliga' },
    { name: 'Leroy Sane', position: Position.FWD, rating: 84, base_price: 7000000, league: 'Bundesliga' },
    { name: 'Joshua Kimmich', position: Position.MID, rating: 88, base_price: 9000000, league: 'Bundesliga' },
    { name: 'Serge Gnabry', position: Position.FWD, rating: 83, base_price: 6000000, league: 'Bundesliga' },
    { name: 'Dayot Upamecano', position: Position.DEF, rating: 84, base_price: 6000000, league: 'Bundesliga' },
    { name: 'Manuel Neuer', position: Position.GK, rating: 87, base_price: 7000000, league: 'Bundesliga' },
    { name: 'Xavi Simons', position: Position.MID, rating: 84, base_price: 7000000, league: 'Bundesliga' },
    { name: 'Loïs Openda', position: Position.FWD, rating: 84, base_price: 7000000, league: 'Bundesliga' },
    { name: 'Gregor Kobel', position: Position.GK, rating: 85, base_price: 6000000, league: 'Bundesliga' },
    { name: 'Nico Schlotterbeck', position: Position.DEF, rating: 83, base_price: 5000000, league: 'Bundesliga' },
    { name: 'Jonathan Tah', position: Position.DEF, rating: 85, base_price: 6000000, league: 'Bundesliga' },
    { name: 'Granit Xhaka', position: Position.MID, rating: 84, base_price: 5000000, league: 'Bundesliga' },
    { name: 'Dani Olmo', position: Position.MID, rating: 85, base_price: 7000000, league: 'Bundesliga' },

    // Ligue 1
    { name: 'Kylian Mbappe', position: Position.FWD, rating: 91, base_price: 15000000, league: 'Ligue 1' },
    { name: 'Ousmane Dembele', position: Position.FWD, rating: 85, base_price: 8000000, league: 'Ligue 1' },
    { name: 'Gianluigi Donnarumma', position: Position.GK, rating: 87, base_price: 8000000, league: 'Ligue 1' },
    { name: 'Achraf Hakimi', position: Position.DEF, rating: 86, base_price: 8000000, league: 'Ligue 1' },
    { name: 'Vitinha', position: Position.MID, rating: 85, base_price: 7000000, league: 'Ligue 1' },
    { name: 'Bradley Barcola', position: Position.FWD, rating: 82, base_price: 5000000, league: 'Ligue 1' },
    { name: 'Marquinhos', position: Position.DEF, rating: 87, base_price: 8000000, league: 'Ligue 1' },
    { name: 'Warren Zaire-Emery', position: Position.MID, rating: 81, base_price: 4000000, league: 'Ligue 1' },
    { name: 'Jonathan David', position: Position.FWD, rating: 84, base_price: 7000000, league: 'Ligue 1' },
    { name: 'Amine Gouiri', position: Position.FWD, rating: 80, base_price: 4000000, league: 'Ligue 1' },
    { name: 'Nuno Mendes', position: Position.DEF, rating: 83, base_price: 6000000, league: 'Ligue 1' },
    { name: 'Randal Kolo Muani', position: Position.FWD, rating: 82, base_price: 5000000, league: 'Ligue 1' },
    { name: 'Lucas Hernandez', position: Position.DEF, rating: 84, base_price: 6000000, league: 'Ligue 1' },
    { name: 'Mike Maignan', position: Position.GK, rating: 87, base_price: 8000000, league: 'Ligue 1' },
    { name: 'Youssouf Fofana', position: Position.MID, rating: 83, base_price: 5000000, league: 'Ligue 1' },
];

async function main() {
    console.log('🌱 Seeding database...');

    // Clear existing data
    await prisma.teamPlayer.deleteMany();
    await prisma.team.deleteMany();
    await prisma.bid.deleteMany();
    await prisma.lobbyParticipant.deleteMany();
    await prisma.lobby.deleteMany();
    await prisma.player.deleteMany();

    // Seed football players
    for (const player of footballPlayers) {
        await prisma.player.create({
            data: {
                name: player.name,
                sport: SportType.FOOTBALL,
                position: player.position,
                rating: player.rating,
                base_price: BigInt(player.base_price),
                league: player.league,
            },
        });
    }

    console.log(`✅ Seeded ${footballPlayers.length} football players`);
}

main()
    .catch((e) => {
        console.error('❌ Seed failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
