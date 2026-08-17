// Sim Racing Kuwait brand colors
const COLORS = {
  RED: 0xe8222f,      // Primary red
  GREEN: 0x238c5b,    // Kuwait green accent
  DISCORD: 0x5865F2,  // Discord blue
  GOLD: 0xffd700,     // Podium gold
  SILVER: 0xc0c0c0,   // Podium silver
  BRONZE: 0xcd7f32,   // Podium bronze
  DARK: 0x0a0a0a,     // Dark background
  LIGHT: 0xffffff     // White text
};

// Embed template
function createEmbed(title, description, color = COLORS.RED) {
  return {
    color: color,
    title: title,
    description: description,
    footer: {
      text: "🏁 Sim Racing Kuwait",
    },
    timestamp: new Date()
  };
}

// Create race embed
function createRaceEmbed(race) {
  return {
    color: COLORS.RED,
    title: `🏎️ ${race.name}`,
    fields: [
      { name: "📅 Date", value: race.date, inline: true },
      { name: "⏰ Time", value: race.time, inline: true },
      { name: "🏁 Track", value: race.track, inline: true },
      { name: "🎯 Series", value: race.series, inline: true },
      { name: "📊 Status", value: race.status.toUpperCase(), inline: true }
    ],
    footer: {
      text: "🏁 Sim Racing Kuwait",
    },
    timestamp: new Date()
  };
}

// Create standings embed
function createStandingsEmbed(standings) {
  let description = "**🏆 Current Standings**\n\n";
  
  standings.slice(0, 10).forEach((driver, idx) => {
    const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}.`;
    description += `${medal} **${driver.driverName}** - ${driver.totalPoints} pts (${driver.wins}W, ${driver.podiums}P)\n`;
  });

  return {
    color: COLORS.GREEN,
    title: "📊 Championship Standings",
    description: description,
    footer: {
      text: "🏁 Sim Racing Kuwait",
    },
    timestamp: new Date()
  };
}

module.exports = { COLORS, createEmbed, createRaceEmbed, createStandingsEmbed };
