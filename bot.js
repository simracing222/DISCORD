require('dotenv').config();
const { Client, GatewayIntentBits, Collection, ChannelType } = require('discord.js');
const schedule = require('node-schedule');
const db = require('./database');
const { races, champions } = require('./data');
const { COLORS } = require('./colors');
const {
  calendarCommand, handleCalendar,
  nextRaceCommand, handleNextRace,
  standingsCommand, handleStandings,
  resultsCommand, handleResults,
  registerCommand, handleRegister,
  driversCommand, handleDrivers,
  addRaceCommand, handleAddRace,
  raceInfoCommand, handleRaceInfo,
  addResultCommand, handleAddResult,
  uploadResultsCommand, handleUploadResults,
  helpCommand, handleHelp
} = require('./commands');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ]
});

// Initialize database
db.initializeDatabase();

// Load initial race data
async function loadInitialData() {
  try {
    const existingRaces = await db.getAllRaces();
    if (existingRaces.length === 0) {
      for (const race of races) {
        await db.addRace(race);
      }
      console.log('✅ Initial race data loaded');
    }
  } catch (error) {
    console.error('Error loading initial data:', error);
  }
}

client.once('ready', async () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
  
  // Load initial data
  await loadInitialData();
  
  // Register slash commands
  const commandList = [
    calendarCommand,
    nextRaceCommand,
    standingsCommand,
    resultsCommand,
    registerCommand,
    driversCommand,
    addRaceCommand,
    raceInfoCommand,
    addResultCommand,
    uploadResultsCommand,
    helpCommand
  ];
  const guildId = process.env.GUILD_ID;
  try {
    if (guildId) {
      const guild = client.guilds.cache.get(guildId);
      if (guild) {
        await guild.commands.set(commandList);
        console.log(`✅ Slash commands registered to guild ${guildId}`);
      } else {
        console.warn(`⚠️ GUILD_ID (${guildId}) not found among bot's guilds — check the ID or that the bot was invited to that server. Falling back to global registration (can take up to 1 hour to appear).`);
        await client.application.commands.set(commandList);
      }
    } else {
      console.warn('⚠️ No GUILD_ID set — registering commands globally (can take up to 1 hour to appear everywhere).');
      await client.application.commands.set(commandList);
    }
  } catch (error) {
    console.error('Error registering commands:', error);
  }

  // Set bot status
  client.user.setActivity('🏁 Sim Racing Kuwait', { type: 'WATCHING' });

  // Schedule daily race reminders (8 hours before race)
  schedule.scheduleJob('0 12 * * *', async () => {
    await sendRaceReminders();
  });

  console.log('🤖 Sim Racing Kuwait Bot is ready!');
});

// Handle slash commands
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isCommand()) return;

  const { commandName } = interaction;

  try {
    switch (commandName) {
      case 'calendar':
        await handleCalendar(interaction);
        break;
      case 'nextrace':
        await handleNextRace(interaction);
        break;
      case 'standings':
        await handleStandings(interaction);
        break;
      case 'results':
        await handleResults(interaction);
        break;
      case 'register':
        await handleRegister(interaction);
        break;
      case 'drivers':
        await handleDrivers(interaction);
        break;
      case 'addrace':
        await handleAddRace(interaction);
        break;
      case 'raceinfo':
        await handleRaceInfo(interaction);
        break;
      case 'addresult':
        await handleAddResult(interaction);
        break;
      case 'uploadresults':
        await handleUploadResults(interaction);
        break;
      case 'help':
        await handleHelp(interaction);
        break;
      default:
        await interaction.reply({ content: '❌ Unknown command', ephemeral: true });
    }
  } catch (error) {
    console.error('Command error:', error);
    if (interaction.deferred) {
      await interaction.editReply({ content: '❌ An error occurred' }).catch(() => {});
    } else if (!interaction.replied) {
      await interaction.reply({ content: '❌ An error occurred', ephemeral: true }).catch(() => {});
    }
  }
});

// Send race reminders
async function sendRaceReminders() {
  try {
    const races = await db.getUpcomingRaces();
    if (races.length === 0) return;

    const guildId = process.env.GUILD_ID;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;

    // Find announcements channel
    const channel = guild.channels.cache.find(
      ch => ch.type === ChannelType.GuildText && 
            (ch.name.includes('announcements') || ch.name.includes('races'))
    );

    if (!channel) return;

    const upcomingRace = races[0];
    const embed = {
      color: COLORS.RED,
      author: { name: 'SIM RACING KUWAIT', icon_url: client.user.displayAvatarURL() },
      title: `🚨  RACE REMINDER`,
      description: `**${upcomingRace.name}**\nStarting in 8 hours!`,
      fields: [
        { name: "📅 Date", value: upcomingRace.date, inline: true },
        { name: "⏰ Time", value: upcomingRace.time, inline: true },
        { name: "🏁 Track", value: upcomingRace.track, inline: true },
        { name: "🎯 Series", value: upcomingRace.series, inline: true }
      ],
      footer: { text: "Sim Racing Kuwait" },
      timestamp: new Date()
    };

    await channel.send({ embeds: [embed] });
  } catch (error) {
    console.error('Error sending race reminders:', error);
  }
}

// Handle messages (for prefix commands if needed)
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Respond to mentions
  if (message.mentions.has(client.user)) {
    const embed = {
      color: COLORS.RED,
      title: "🏁 Sim Racing Kuwait Bot",
      description: "Use slash commands to interact with me!\n\nType `/` to see all available commands.",
      footer: { text: "🏁 Sim Racing Kuwait" }
    };
    await message.reply({ embeds: [embed] });
  }
});

// Error handling
client.on('error', error => {
  console.error('Discord client error:', error);
});

process.on('unhandledRejection', error => {
  console.error('Unhandled promise rejection:', error);
});

// Graceful shutdown (important for Docker / PM2 restarts, avoids a
// corrupted/locked sqlite file on stop)
async function shutdown(signal) {
  console.log(`\n${signal} received, shutting down gracefully...`);
  try {
    await db.closeDatabase();
  } catch (e) {
    console.error('Error closing database:', e);
  }
  client.destroy();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Login
if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is missing. Copy config.template to .env and fill it in (or set it in your hosting platform\'s environment variables).');
  process.exit(1);
}
client.login(process.env.DISCORD_TOKEN);

module.exports = client;
