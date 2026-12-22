// The games shown in the library
const GAMES_DATA = [
  { 
    id: 'firered', title: 'Pokemon FireRed', genre: 'RPG',
    file: 'gba games list/Pokemon - FireRed Version (USA, Europe) (Rev 1).gba',
    poster: 'posters/firered.png',
    desc: 'An enhanced remake of the original Pokémon Red where players capture and battle Pokémon in the iconic Kanto region.'
  },
  { 
    id: 'emerald', title: 'Pokemon Emerald', genre: 'RPG',
    file: 'gba games list/Pokemon - Emerald Version (USA, Europe).gba',
    poster: 'posters/emerald.png',
    desc: 'The definitive Hoenn journey where you navigate Team Magma and Team Aqua while perfecting your party for the Battle Frontier.'
  },
  { 
    id: 'zelda_minish', title: 'The Minish Cap', genre: 'Adventure',
    file: 'gba games list/Legend of Zelda, The - The Minish Cap (USA).gba',
    poster: 'posters/zelda_minish.png',
    desc: 'Link embarks on a whimsical journey with a resizing hat named Ezlo to shrink and save Hyrule from a tiny perspective.'
  },
  { 
    id: 'kirby', title: 'Nightmare in Dream Land', genre: 'Platformer',
    file: 'gba games list/Kirby - Nightmare in Dream Land (USA).gba',
    poster: 'posters/kirby.png',
    desc: 'Kirby traverses colorful worlds to retrieve pieces of the Star Rod and restore peaceful dreams to the Fountain of Dreams.'
  },
  { 
    id: 'metroid', title: 'Metroid Fusion', genre: 'Action',
    file: 'gba games list/Metroid Fusion (USA).gba',
    poster: 'posters/metroid.png',
    desc: 'Bounty hunter Samus Aran investigates a space station to eradicate the shape-shifting X parasite while avoiding her mechanical double.'
  },
  { 
    id: 'ff6', title: 'Final Fantasy VI', genre: 'RPG',
    file: 'gba games list/Final Fantasy 6 Advance # GBA.GBA',
    poster: 'posters/ff6.png',
    desc: 'A stunning RPG story of magic and rebellion against a ruthless Empire across a sprawling world of industrial fantasy.'
  },
  { 
    id: 'sonic3', title: 'Sonic Advance 3', genre: 'Platformer',
    file: 'gba games list/Sonic Advance 3 (USA) (En,Ja,Fr,De,Es,It).gba',
    poster: 'posters/sonic3.png',
    desc: 'Sonic and friends unite to save a world shattered into seven pieces by Dr. Eggman using unique team-based mechanics.'
  },
  { 
    id: 'fire_emblem', title: 'The Sacred Stones', genre: 'Strategy',
    file: 'gba games list/Fire Emblem - The Sacred Stones (USA, Australia).gba',
    poster: 'posters/fire_emblem.png',
    desc: 'Royal siblings Eirika and Ephraim lead an army across Magvel to reclaim their kingdom and halt a sudden imperial invasion.'
  },
  { 
    id: 'metal_slug', title: 'Metal Slug Advance', genre: 'Shooter',
    file: 'gba games list/1840 - Metal Slug Advance (E)(TRSI).gba',
    poster: 'posters/metal_slug.png',
    desc: 'Intense run-and-gun combat where recruits battle through challenging levels of high-speed explosive action.'
  },
  { 
    id: 'mario_bros', title: 'Super Mario Bros.', genre: 'Platformer',
    file: 'gba games list/Classic NES Series - Super Mario Bros. (USA, Europe).gba',
    poster: 'posters/mario_bros.png',
    desc: 'The original NES masterpiece that defined platforming, faithfully ported to follow Mario as he rescues Princess Peach.'
  },
  { 
    id: 'crash', title: 'Crash Bandicoot', genre: 'Platformer',
    file: 'gba games list/Crash Bandicoot - The Huge Adventure (USA).gba',
    poster: 'posters/crash.png',
    desc: 'Crash travels through warped dimensions to collect crystals and stop Dr. Neo Cortex from shrinking the Earth.'
  },
  { 
    id: 'dbz', title: 'Dragon Ball Adventure', genre: 'Action',
    file: 'gba games list/Dragon Ball - Advanced Adventure (USA).gba',
    poster: 'posters/dbz.png',
    desc: 'Follow young Goku’s earliest adventures as he fights enemies and searches for the legendary Dragon Balls in this action platformer.'
  },
  { 
    id: 'golden_sun', title: 'Golden Sun', genre: 'RPG',
    file: 'gba games list/Golden Sun (USA, Europe).gba',
    poster: 'posters/golden_sun.png',
    desc: 'A party of magically attuned Adepts sets out on an heroic epic to protect the world from the return of Alchemy.'
  },
  { 
    id: 'gta', title: 'GTA Advance', genre: 'Action',
    file: 'gba games list/Grand Theft Auto Advance (USA).gba',
    poster: 'posters/gta.png',
    desc: 'A top-down prequel to GTA III following criminal Mike seeking revenge through dangerous missions in Liberty City.'
  },
  { 
    id: 'zelda_lttp', title: 'Link to the Past', genre: 'Adventure',
    file: 'gba games list/Legend of Zelda, The - A Link to the Past & Four Swords (USA).gba',
    poster: 'posters/zelda a link to the past poster.jpg',
    desc: 'Includes a classic masterpiece to save Hyrule and a multiplayer journey to defeat the evil wind mage Vaati.'
  },
  { 
    id: 'marvel', title: 'Ultimate Alliance', genre: 'Action',
    file: 'gba games list/Marvel - Ultimate Alliance (USA).gba',
    poster: 'posters/marvel.png',
    desc: 'Assemble a customizable strike team of iconic Marvel superheroes to battle legendary villains in this action RPG.'
  },
  { 
    id: 'naruto', title: 'Ninja Council 2', genre: 'Action',
    file: 'gba games list/Naruto - Ninja Council 2 (USA).gba',
    poster: 'posters/naruto.png',
    desc: 'Take control of the Hidden Leaf Village ninja to battle through levels based on the intense Naruto anime.'
  },
  { 
    id: 'one_piece', title: 'One Piece', genre: 'Action',
    file: 'gba games list/One Piece (USA).gba',
    poster: 'posters/one_piece.png',
    desc: 'Luffy and his crew explore and battle across the high seas in this action-adventure based on the popular anime.'
  },
  { 
    id: 'pkm_mystery', title: 'Red Rescue Team', genre: 'RPG',
    file: 'gba games list/Pokemon Mystery Dungeon - Red Rescue Team (USA, Australia).gba',
    poster: 'posters/pkm_mystery.png',
    desc: 'Wake up as a Pokémon and join a rescue team to unravel your transformation through ever-changing dungeons.'
  },
  { 
    id: 'pkm_uv', title: 'Pokemon Ultra Violet', genre: 'RPG',
    file: 'gba games list/Pokemon Ultra Violet (1.22) LSA (Fire Red Hack).gba',
    poster: 'posters/firered.png',
    desc: 'A massive FireRed hack that lets you catch every Pokémon and explore a significantly expanded world.'
  },
  { 
    id: 'sf_alpha3', title: 'SF Alpha 3', genre: 'Fighting',
    file: 'gba games list/Street Fighter Alpha 3 (USA).gba',
    poster: 'posters/sf_alpha3.png',
    desc: 'A faithful conversion of the classic arcade fighter bringing massive rosters and high-speed competitive combat to handheld.'
  },
  { 
    id: 'mario_world', title: 'Super Mario World', genre: 'Platformer',
    file: 'gba games list/Super Mario Advance 2 - Super Mario World (USA, Australia).gba',
    poster: 'posters/mario_world.png',
    desc: 'Explore Dinosaur Land as Mario or Luigi to rescue Peach in this celebrated Super Nintendo platformer port.'
  },
  { 
    id: 'yugioh', title: 'Yu-Gi-Oh! 2004', genre: 'Strategy',
    file: 'gba games list/1435 - Yu-Gi-Oh! - World Championship Tournament 2004 (E)(GBA).gba',
    poster: 'posters/yugioh.png',
    desc: 'Bring intense competitive card dueling to your handheld, following the official rules and massive card pool.'
  }
];
