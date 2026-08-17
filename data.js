// Sample data for Sim Racing Kuwait Bot
const races = [
  {
    id: 1,
    date: "Sep 21, 2025",
    name: "SRK Kuwait Series SPRINT - Round 10",
    track: "Nordschleife",
    time: "20:00 GMT+1",
    series: "Sprint",
    status: "upcoming"
  },
  {
    id: 2,
    date: "Sep 7, 2025",
    name: "SRK Kuwait Series GP - Final Round",
    track: "Monza",
    time: "20:00 GMT+1",
    series: "GP",
    status: "upcoming"
  },
  {
    id: 3,
    date: "Jul 27, 2025",
    name: "SRK Kuwait Series GP - Round 7",
    track: "Spa Francorchamps",
    time: "20:00 GMT+1",
    series: "GP",
    status: "completed"
  },
  {
    id: 4,
    date: "Jul 19, 2025",
    name: "SRK Kuwait Series GP - Round 9",
    track: "COTA",
    time: "20:00 GMT+1",
    series: "GP",
    status: "completed"
  },
  {
    id: 5,
    date: "Jul 12, 2025",
    name: "SRK Kuwait Series GP - Round 8",
    track: "Interlagos",
    time: "20:00 GMT+1",
    series: "GP",
    status: "completed"
  }
];

const champions = {
  "PORSCHE CUP II - 2025": [
    { rank: 1, name: "Zakaria Bouder", points: 123, wins: 1, podiums: 5 },
    { rank: 2, name: "Amine Chafaai", points: 122, wins: 2, podiums: 4 },
    { rank: 3, name: "Sofiane Rakhad", points: 110, wins: 0, podiums: 3 }
  ]
};

module.exports = { races, champions };
