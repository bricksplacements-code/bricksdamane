/* ============================================================
   BRICKS — demo data
   ============================================================ */

window.BRICKS_DATA = {
  genres: ["All", "Trap", "Drill", "R&B", "Hip-Hop", "Pop", "Afrobeats", "Lo-Fi"],

  licenseTiers: [
    {
      id: "basic",
      name: "Basic Lease",
      multiplier: 1,
      tagline: "Drop it on streaming and keep the momentum going.",
      features: [
        "MP3 + WAV untagged files",
        "10,000 streams / 1,000 sales",
        "Non-exclusive · credit required",
        "Use in one commercial release"
      ]
    },
    {
      id: "premium",
      name: "Premium Lease",
      multiplier: 3,
      tagline: "For records that are built to travel.",
      features: [
        "Trackout stems + WAV + MP3",
        "250,000 streams / 25,000 sales",
        "Non-exclusive · credit required",
        "Unlimited music videos"
      ]
    },
    {
      id: "exclusive",
      name: "Exclusive",
      multiplier: 15,
      tagline: "Own the beat outright — it leaves the store.",
      features: [
        "Full stems + master ownership",
        "Unlimited streams and sales",
        "Producer removes beat from catalog",
        "Signed split sheet included"
      ]
    }
  ],

  beats: [
    {
      id: 1,
      title: "Midnight Run",
      producer: "Kairo",
      verified: true,
      genre: "Trap",
      bpm: 142,
      key: "F# min",
      price: 29.99,
      duration: 84,
      theme: "violet",
      art: "assets/covers/midnight-run.jpg",
      audio: "assets/audio/midnight-run.mp3",
      badge: "New"
    },
    {
      id: 2,
      title: "Toxic Bloom",
      producer: "NOVA",
      verified: true,
      genre: "Drill",
      bpm: 140,
      key: "G min",
      price: 34.99,
      duration: 168,
      theme: "green",
      badge: "Top"
    },
    {
      id: 3,
      title: "Orbit",
      producer: "Sable",
      verified: true,
      genre: "R&B",
      bpm: 96,
      key: "C maj",
      price: 24.99,
      duration: 206,
      theme: "blue",
      badge: null
    },
    {
      id: 4,
      title: "Gold Rush",
      producer: "Dizzy",
      verified: true,
      genre: "Hip-Hop",
      bpm: 88,
      key: "A min",
      price: 39.99,
      duration: 149,
      theme: "yellow",
      badge: "Top"
    },
    {
      id: 5,
      title: "Afterhours",
      producer: "Kairo",
      verified: true,
      genre: "Afrobeats",
      bpm: 104,
      key: "E min",
      price: 27.99,
      duration: 191,
      theme: "red",
      badge: null
    },
    {
      id: 6,
      title: "Velvet Hour",
      producer: "MIRA",
      verified: true,
      genre: "R&B",
      bpm: 92,
      key: "D min",
      price: 0,
      duration: 214,
      theme: "pink",
      badge: "Free"
    },
    {
      id: 7,
      title: "Static",
      producer: "NOVA",
      verified: true,
      genre: "Lo-Fi",
      bpm: 78,
      key: "B maj",
      price: 14.99,
      duration: 158,
      theme: "gray",
      badge: null
    },
    {
      id: 8,
      title: "Sunset Drive",
      producer: "Sable",
      verified: true,
      genre: "Pop",
      bpm: 118,
      key: "G maj",
      price: 22.99,
      duration: 176,
      theme: "orange",
      badge: "New"
    },
    {
      id: 9,
      title: "Cold Sweat",
      producer: "Dizzy",
      verified: true,
      genre: "Drill",
      bpm: 144,
      key: "B min",
      price: 31.99,
      duration: 172,
      theme: "indigo",
      badge: null
    },
    {
      id: 10,
      title: "Paper Planes",
      producer: "MIRA",
      verified: true,
      genre: "Pop",
      bpm: 124,
      key: "A maj",
      price: 21.99,
      duration: 193,
      theme: "cyan",
      badge: null
    },
    {
      id: 11,
      title: "Lowkey",
      producer: "Kairo",
      verified: true,
      genre: "Lo-Fi",
      bpm: 82,
      key: "E maj",
      price: 17.99,
      duration: 147,
      theme: "lime",
      badge: null
    },
    {
      id: 12,
      title: "Riot",
      producer: "NOVA",
      verified: true,
      genre: "Hip-Hop",
      bpm: 92,
      key: "F min",
      price: 26.99,
      duration: 165,
      theme: "scarlet",
      badge: null
    },
    {
      id: 13,
      title: "Nightfall",
      producer: "Kairo",
      verified: true,
      genre: "Trap",
      bpm: 138,
      key: "D min",
      price: 32.99,
      duration: 169,
      theme: "cyan",
      badge: "Top"
    },
    {
      id: 14,
      title: "Baggage",
      producer: "Dizzy",
      verified: true,
      genre: "Drill",
      bpm: 146,
      key: "C# min",
      price: 28.99,
      duration: 158,
      theme: "sand",
      badge: null
    },
    {
      id: 15,
      title: "Undertow",
      producer: "Sable",
      verified: true,
      genre: "Afrobeats",
      bpm: 108,
      key: "A min",
      price: 30.99,
      duration: 199,
      theme: "ocean",
      badge: null
    },
    {
      id: 16,
      title: "Concrete",
      producer: "NOVA",
      verified: true,
      genre: "Hip-Hop",
      bpm: 90,
      key: "E min",
      price: 25.99,
      duration: 171,
      theme: "plum",
      badge: null
    }
  ],

  producers: [
    {
      name: "Kairo",
      slug: "kairo",
      initials: "KA",
      beats: 142,
      sales: "24.1K",
      a: "#A251FF",
      b: "#4600FF"
    },
    {
      name: "NOVA",
      slug: "nova",
      initials: "NV",
      beats: 98,
      sales: "18.7K",
      a: "#43A5FF",
      b: "#006AFF"
    },
    {
      name: "Sable",
      slug: "sable",
      initials: "SB",
      beats: 76,
      sales: "12.4K",
      a: "#FF7DAD",
      b: "#F00058"
    },
    {
      name: "Dizzy",
      slug: "dizzy",
      initials: "DZ",
      beats: 61,
      sales: "9.2K",
      a: "#FFB37D",
      b: "#F06400"
    }
  ]
};
