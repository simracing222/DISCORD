const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('./database');
const { COLORS } = require('./colors');

const BRAND = 'SIM RACING KUWAIT';
const FOOTER_TEXT = 'Sim Racing Kuwait';
const DIVIDER = '─'.repeat(40);
const MAX_UPLOAD_BYTES = 512 * 1024; // 512 KB

function brandIcon(interaction) {
  try {
    return interaction.client.user.displayAvatarURL();
  } catch (e) {
    return undefined;
  }
}

// Small helper: fixed-width progress bar for the standings table
function progressBar(value, max, width = 10) {
  if (!max || max <= 0) return '░'.repeat(width);
  const filled = Math.max(0, Math.min(width, Math.round((value / max) * width)));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

// Pads a string to a fixed visual width (simple ASCII padding — keeps the
// monospace code-block tables aligned in Discord's client font)
function pad(str, len) {
  str = String(str);
  return str.length >= len ? str.slice(0, len) : str + ' '.repeat(len - str.length);
}

function dashboardBlock(headerLine, bodyLines) {
  return '```\n' + headerLine + '\n' + DIVIDER + '\n' + bodyLines + '\n```';
}

function medal(idx) {
  return idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : pad(`${idx + 1}.`, 3);
}

// ============================================================
// Tiny dependency-free CSV parser (handles quoted fields with commas)
// ============================================================
function splitCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else { inQuotes = false; }
      } else { cur += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { result.push(cur); cur = ''; }
      else { cur += ch; }
    }
  }
  result.push(cur);
  return result;
}

function parseCsv(text) {
  const lines = text.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map(h => h.trim().toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = (cells[idx] || '').trim(); });
    rows.push(obj);
  }
  return rows;
}

// Accepts either our own documented header names, or the common ones
// found in iRacing / community results exports.
const HEADER_ALIASES = {
  position: ['position', 'pos', 'finpos', 'finish', 'finishposition'],
  driver: ['driver', 'name', 'drivername'],
  points: ['points', 'pts', 'clubpts'],
  fastestlap: ['fastest_lap', 'fastestlap', 'fastestlaptime', 'fastesttime', 'best_lap'],
  incidents: ['incidents', 'inc']
};
function normalizeRow(row) {
  const out = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      if (row[alias] !== undefined && row[alias] !== '') { out[key] = row[alias]; break; }
    }
  }
  return out;
}

// ============================================================
// /calendar
// ============================================================
const calendarCommand = new SlashCommandBuilder()
  .setName('calendar')
  .setDescription('📅 Show upcoming Sim Racing Kuwait races')
  .addIntegerOption(option =>
    option.setName('limit').setDescription('Number of races to show (1-10)').setMinValue(1).setMaxValue(10)
  );

async function handleCalendar(interaction) {
  try {
    const limit = interaction.options.getInteger('limit') || 5;
    const races = await db.getUpcomingRaces();

    if (races.length === 0) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.RED)
            .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
            .setTitle('📅  RACE CALENDAR')
            .setDescription(dashboardBlock('UPCOMING RACES', 'No upcoming races scheduled'))
            .setFooter({ text: FOOTER_TEXT })
        ],
        ephemeral: true
      });
    }

    const shown = races.slice(0, limit);
    const rows = shown.map((race, i) => {
      const marker = i === 0 ? '▶' : ' ';
      const idx = String(i + 1).padStart(2, '0');
      return (
        `${marker} ${idx}  ${race.name}\n` +
        `      🗓 ${pad(race.date, 14)} ⏰ ${race.time}\n` +
        `      🏁 ${pad(race.track, 16)} 🎯 ${race.series}`
      );
    });

    const embed = new EmbedBuilder()
      .setColor(COLORS.RED)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('📅  RACE CALENDAR')
      .setDescription(dashboardBlock('UPCOMING RACES', rows.join('\n\n')))
      .setFooter({ text: `${shown.length} of ${races.length} upcoming • ${FOOTER_TEXT}` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('Calendar command error:', error);
    interaction.reply({ content: '❌ Error fetching calendar', ephemeral: true });
  }
}

// ============================================================
// /nextrace — full round detail card
// ============================================================
const nextRaceCommand = new SlashCommandBuilder()
  .setName('nextrace')
  .setDescription('🏎️ Full details for the next upcoming race');

async function handleNextRace(interaction) {
  try {
    const races = await db.getUpcomingRaces();
    if (races.length === 0) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.RED)
            .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
            .setTitle('🏎️  NEXT RACE')
            .setDescription(dashboardBlock('ROUND DETAILS', 'No upcoming races scheduled'))
            .setFooter({ text: FOOTER_TEXT })
        ],
        ephemeral: true
      });
    }

    const race = races[0];
    const lines = [];
    lines.push(race.name);
    lines.push(`🗓 ${pad(race.date, 14)} ⏰ ${race.time}`);
    lines.push(`🏁 ${pad(race.track, 16)} 🎯 ${race.series}`);
    if (race.carModel)        lines.push(`🚗 Car:          ${race.carModel}`);
    if (race.laps)             lines.push(`🔁 Laps:         ${race.laps}`);
    if (race.practiceTime)    lines.push(`🔧 Practice:     ${race.practiceTime}`);
    if (race.qualifyingTime)  lines.push(`⏱ Qualifying:   ${race.qualifyingTime}`);
    if (race.raceTime)        lines.push(`🏆 Race Time:    ${race.raceTime}`);
    if (race.temperature)     lines.push(`🌡 Temperature:  ${race.temperature}`);
    if (race.humidity)        lines.push(`💧 Humidity:     ${race.humidity}`);
    if (race.fixedSetup)      lines.push(`⚙️ Fixed Setup:  ${race.fixedSetup}`);

    const embed = new EmbedBuilder()
      .setColor(COLORS.RED)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('🏎️  NEXT RACE')
      .setDescription(dashboardBlock('ROUND DETAILS', lines.join('\n')));

    if (race.rules) {
      embed.addFields({ name: '📜 Rules & Notes', value: race.rules.slice(0, 1000) });
    }
    embed.setFooter({ text: FOOTER_TEXT }).setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('NextRace command error:', error);
    interaction.reply({ content: '❌ Error fetching next race', ephemeral: true });
  }
}

// ============================================================
// /standings
// ============================================================
const standingsCommand = new SlashCommandBuilder()
  .setName('standings')
  .setDescription('🏆 Show championship standings')
  .addStringOption(option =>
    option
      .setName('series')
      .setDescription('Filter by series (GP, Sprint, or all)')
      .addChoices(
        { name: 'All Series', value: 'all' },
        { name: 'GP Series', value: 'GP' },
        { name: 'Sprint Series', value: 'Sprint' }
      )
  );

async function handleStandings(interaction) {
  try {
    const standings = await db.getStandings();

    if (standings.length === 0) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.GREEN)
            .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
            .setTitle('🏆  CHAMPIONSHIP STANDINGS')
            .setDescription(dashboardBlock('POS · DRIVER · POINTS', 'No race results yet — use /addresult or /uploadresults'))
            .setFooter({ text: FOOTER_TEXT })
        ],
        ephemeral: true
      });
    }

    const top = standings.slice(0, 15);
    const maxPoints = top[0].totalPoints || 1;

    const rows = top.map((driver, idx) => {
      const rank = medal(idx);
      const name = pad(driver.driverName, 16);
      const bar = progressBar(driver.totalPoints, maxPoints, 10);
      const pts = String(driver.totalPoints).padStart(4);
      return `${rank} ${name} ${bar} ${pts} pts  (${driver.wins}W · ${driver.podiums}P)`;
    });

    const embed = new EmbedBuilder()
      .setColor(COLORS.GREEN)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('🏆  CHAMPIONSHIP STANDINGS')
      .setDescription(dashboardBlock('POS · DRIVER · POINTS', rows.join('\n')))
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('Standings command error:', error);
    interaction.reply({ content: '❌ Error fetching standings', ephemeral: true });
  }
}

// ============================================================
// /results — qualifying or race classification for one round
// ============================================================
const resultsCommand = new SlashCommandBuilder()
  .setName('results')
  .setDescription('📋 Show Qualifying or Race results for a round')
  .addStringOption(o => o.setName('race').setDescription('Exact race name (see /calendar)').setRequired(true).setMaxLength(80))
  .addStringOption(o =>
    o.setName('session')
      .setDescription('Session')
      .setRequired(true)
      .addChoices(
        { name: 'Race', value: 'race' },
        { name: 'Qualifying', value: 'qualifying' }
      )
  );

async function handleResults(interaction) {
  try {
    const raceName = interaction.options.getString('race');
    const session = interaction.options.getString('session');

    const race = await db.getRaceByName(raceName);
    if (!race) {
      return interaction.reply({
        content: `❌ No race found named **${raceName}**. Check the exact name with \`/calendar\`.`,
        ephemeral: true
      });
    }

    const results = await db.getResultsForRace(race.id, session);
    const sessionLabel = session === 'race' ? 'RACE RESULTS' : 'QUALIFYING RESULTS';

    if (results.length === 0) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(session === 'race' ? COLORS.RED : COLORS.DISCORD)
            .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
            .setTitle(`${session === 'race' ? '🏁' : '⏱'}  ${sessionLabel} — ${race.name}`)
            .setDescription(dashboardBlock('POS · DRIVER', `No ${session} results logged yet`))
            .setFooter({ text: FOOTER_TEXT })
        ],
        ephemeral: true
      });
    }

    const rows = results.map((r, idx) => {
      const rank = medal(idx);
      const name = pad(r.driverName, 18);
      const main = session === 'race'
        ? `${String(r.points).padStart(3)} pts`
        : (r.fastestLap || '—');
      const inc = r.incidents ? `  ${r.incidents}inc` : '';
      return `${rank} ${name} ${main}${inc}`;
    });

    const embed = new EmbedBuilder()
      .setColor(session === 'race' ? COLORS.RED : COLORS.DISCORD)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle(`${session === 'race' ? '🏁' : '⏱'}  ${sessionLabel} — ${race.name}`)
      .setDescription(dashboardBlock(session === 'race' ? 'POS · DRIVER · POINTS' : 'POS · DRIVER · TIME', rows.join('\n')))
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('Results command error:', error);
    interaction.reply({ content: '❌ Error fetching results', ephemeral: true });
  }
}

// ============================================================
// /register
// ============================================================
const registerCommand = new SlashCommandBuilder()
  .setName('register')
  .setDescription('✍️ Register as a driver')
  .addStringOption(option =>
    option.setName('name').setDescription('Your driver name').setRequired(true).setMinLength(2).setMaxLength(50)
  );

async function handleRegister(interaction) {
  try {
    const driverName = interaction.options.getString('name');
    const discordId = interaction.user.id;

    await db.registerDriver(discordId, driverName);

    const embed = new EmbedBuilder()
      .setColor(COLORS.RED)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('✅  DRIVER REGISTERED')
      .setThumbnail(interaction.user.displayAvatarURL())
      .setDescription(`**${driverName}** is now on the grid 🏁`)
      .addFields({ name: '🎯 Next Step', value: 'Watch #announcements for the next race.' })
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('Register command error:', error);
    interaction.reply({ content: '❌ Error registering driver', ephemeral: true });
  }
}

// ============================================================
// /drivers
// ============================================================
const driversCommand = new SlashCommandBuilder()
  .setName('drivers')
  .setDescription('👥 Show registered drivers');

async function handleDrivers(interaction) {
  try {
    const drivers = await db.getRegisteredDrivers();

    if (drivers.length === 0) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.DISCORD)
            .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
            .setTitle('👥  REGISTERED DRIVERS')
            .setDescription(dashboardBlock('GRID', 'No drivers registered yet — use /register to join!'))
            .setFooter({ text: FOOTER_TEXT })
        ],
        ephemeral: true
      });
    }

    const MAX_FIELDS = 24;
    const shown = drivers.slice(0, MAX_FIELDS);
    const fields = shown.map(driver => ({
      name: `👤 ${driver.driverName}`,
      value: `Joined ${new Date(driver.registeredAt).toLocaleDateString()}`,
      inline: true
    }));
    if (drivers.length > MAX_FIELDS) {
      fields.push({ name: '➕ More', value: `+${drivers.length - MAX_FIELDS} more driver(s)`, inline: true });
    }

    const embed = new EmbedBuilder()
      .setColor(COLORS.DISCORD)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('👥  REGISTERED DRIVERS')
      .addFields(fields)
      .setFooter({ text: `Total: ${drivers.length} drivers • ${FOOTER_TEXT}` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('Drivers command error:', error);
    interaction.reply({ content: '❌ Error fetching drivers', ephemeral: true });
  }
}

// ============================================================
// /addrace (admin)
// ============================================================
const addRaceCommand = new SlashCommandBuilder()
  .setName('addrace')
  .setDescription('🛠️ Add a race to the calendar (admin)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(o => o.setName('name').setDescription('Race name').setRequired(true).setMaxLength(80))
  .addStringOption(o => o.setName('date').setDescription('Date, e.g. Sep 21, 2025').setRequired(true).setMaxLength(30))
  .addStringOption(o => o.setName('time').setDescription('Time, e.g. 20:00 GMT+1').setRequired(true).setMaxLength(20))
  .addStringOption(o => o.setName('track').setDescription('Track name').setRequired(true).setMaxLength(40))
  .addStringOption(o =>
    o.setName('series').setDescription('Series').setRequired(true)
      .addChoices({ name: 'GP', value: 'GP' }, { name: 'Sprint', value: 'Sprint' })
  );

async function handleAddRace(interaction) {
  try {
    const name = interaction.options.getString('name');
    const date = interaction.options.getString('date');
    const time = interaction.options.getString('time');
    const track = interaction.options.getString('track');
    const series = interaction.options.getString('series');

    await db.addRaceFromCommand({ name, date, time, track, series, status: 'upcoming' });

    const card = `${name}\n🗓 ${pad(date, 14)} ⏰ ${time}\n🏁 ${pad(track, 16)} 🎯 ${series}`;

    const embed = new EmbedBuilder()
      .setColor(COLORS.RED)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('🏁  RACE ADDED TO CALENDAR')
      .setDescription(dashboardBlock('NEW ENTRY', card))
      .addFields({ name: '💡 Tip', value: 'Use `/raceinfo` to add laps, weather, car, setup and rules for this round.' })
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('AddRace command error:', error);
    interaction.reply({ content: '❌ Error adding race', ephemeral: true });
  }
}

// ============================================================
// /raceinfo (admin) — sets the round-detail fields on an existing race
// ============================================================
const raceInfoCommand = new SlashCommandBuilder()
  .setName('raceinfo')
  .setDescription('🛠️ Set round details: laps, weather, car, setup, rules (admin)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(o => o.setName('race').setDescription('Exact race name (see /calendar)').setRequired(true).setMaxLength(80))
  .addIntegerOption(o => o.setName('laps').setDescription('Number of laps').setMinValue(1).setMaxValue(999))
  .addStringOption(o => o.setName('race_time').setDescription('Race duration, e.g. 45 min').setMaxLength(30))
  .addStringOption(o => o.setName('qualifying_time').setDescription('Qualifying duration, e.g. 15 min').setMaxLength(30))
  .addStringOption(o => o.setName('practice_time').setDescription('Practice duration, e.g. 20 min').setMaxLength(30))
  .addStringOption(o => o.setName('temperature').setDescription('Track/air temperature, e.g. 26°C').setMaxLength(20))
  .addStringOption(o => o.setName('humidity').setDescription('Humidity, e.g. 55%').setMaxLength(20))
  .addStringOption(o => o.setName('car').setDescription('Car model').setMaxLength(60))
  .addStringOption(o =>
    o.setName('fixed_setup').setDescription('Fixed setup?')
      .addChoices({ name: 'Yes', value: 'Yes' }, { name: 'No', value: 'No' })
  )
  .addStringOption(o => o.setName('rules').setDescription('Rules / notes').setMaxLength(500));

async function handleRaceInfo(interaction) {
  try {
    const raceName = interaction.options.getString('race');
    const race = await db.getRaceByName(raceName);
    if (!race) {
      return interaction.reply({
        content: `❌ No race found named **${raceName}**. Check the exact name with \`/calendar\` or add it first with \`/addrace\`.`,
        ephemeral: true
      });
    }

    const details = {
      laps: interaction.options.getInteger('laps'),
      raceTime: interaction.options.getString('race_time'),
      qualifyingTime: interaction.options.getString('qualifying_time'),
      practiceTime: interaction.options.getString('practice_time'),
      temperature: interaction.options.getString('temperature'),
      humidity: interaction.options.getString('humidity'),
      carModel: interaction.options.getString('car'),
      fixedSetup: interaction.options.getString('fixed_setup'),
      rules: interaction.options.getString('rules')
    };
    const provided = Object.fromEntries(Object.entries(details).filter(([, v]) => v !== null && v !== undefined));

    if (Object.keys(provided).length === 0) {
      return interaction.reply({ content: '⚠️ Provide at least one field to update.', ephemeral: true });
    }

    await db.updateRaceDetails(race.id, provided);
    const updated = { ...race, ...provided };

    const lines = [];
    lines.push(updated.name);
    lines.push(`🗓 ${pad(updated.date, 14)} ⏰ ${updated.time}`);
    lines.push(`🏁 ${pad(updated.track, 16)} 🎯 ${updated.series}`);
    if (updated.carModel)       lines.push(`🚗 Car:          ${updated.carModel}`);
    if (updated.laps)           lines.push(`🔁 Laps:         ${updated.laps}`);
    if (updated.practiceTime)   lines.push(`🔧 Practice:     ${updated.practiceTime}`);
    if (updated.qualifyingTime) lines.push(`⏱ Qualifying:   ${updated.qualifyingTime}`);
    if (updated.raceTime)       lines.push(`🏆 Race Time:    ${updated.raceTime}`);
    if (updated.temperature)    lines.push(`🌡 Temperature:  ${updated.temperature}`);
    if (updated.humidity)       lines.push(`💧 Humidity:     ${updated.humidity}`);
    if (updated.fixedSetup)     lines.push(`⚙️ Fixed Setup:  ${updated.fixedSetup}`);

    const embed = new EmbedBuilder()
      .setColor(COLORS.RED)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('🛠️  ROUND DETAILS UPDATED')
      .setDescription(dashboardBlock('ROUND DETAILS', lines.join('\n')));

    if (updated.rules) embed.addFields({ name: '📜 Rules & Notes', value: String(updated.rules).slice(0, 1000) });
    embed.setFooter({ text: FOOTER_TEXT }).setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('RaceInfo command error:', error);
    interaction.reply({ content: '❌ Error updating race info', ephemeral: true });
  }
}

// ============================================================
// /addresult (admin) — single manual result entry
// ============================================================
const addResultCommand = new SlashCommandBuilder()
  .setName('addresult')
  .setDescription('🛠️ Log a single result: qualifying or race (admin)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(o => o.setName('race').setDescription('Exact race name (see /calendar)').setRequired(true).setMaxLength(80))
  .addStringOption(o =>
    o.setName('session').setDescription('Session').setRequired(true)
      .addChoices({ name: 'Race', value: 'race' }, { name: 'Qualifying', value: 'qualifying' })
  )
  .addStringOption(o => o.setName('driver').setDescription('Driver name').setRequired(true).setMaxLength(50))
  .addIntegerOption(o => o.setName('position').setDescription('Finishing position').setRequired(true).setMinValue(1).setMaxValue(50))
  .addIntegerOption(o => o.setName('points').setDescription('Points awarded (race session)').setMinValue(0).setMaxValue(100))
  .addStringOption(o => o.setName('fastest_lap').setDescription('Fastest lap time, e.g. 1:42.311').setMaxLength(20))
  .addIntegerOption(o => o.setName('incidents').setDescription('Incident points').setMinValue(0).setMaxValue(99));

async function handleAddResult(interaction) {
  try {
    const raceName = interaction.options.getString('race');
    const session = interaction.options.getString('session');
    const driverName = interaction.options.getString('driver');
    const position = interaction.options.getInteger('position');
    const points = interaction.options.getInteger('points') || 0;
    const fastestLap = interaction.options.getString('fastest_lap');
    const incidents = interaction.options.getInteger('incidents') || 0;

    const race = await db.getRaceByName(raceName);
    if (!race) {
      return interaction.reply({
        content: `❌ No race found named **${raceName}**. Check the exact name with \`/calendar\` (or add it first with \`/addrace\`).`,
        ephemeral: true
      });
    }

    const drivers = await db.getRegisteredDrivers();
    const match = drivers.find(d => d.driverName.toLowerCase() === driverName.toLowerCase());
    const driverId = match ? match.discordId : `manual:${driverName.toLowerCase()}`;

    await db.addRaceResult(race.id, driverId, driverName, position, points, session, fastestLap, incidents);

    const rankLabel = position === 1 ? '🥇' : position === 2 ? '🥈' : position === 3 ? '🥉' : `P${position}`;
    const parts = [`${race.name} — ${session === 'race' ? 'Race' : 'Qualifying'}`, `${rankLabel}  ${driverName}`];
    if (session === 'race') parts.push(`+${points} pts`);
    if (fastestLap) parts.push(`⏱ ${fastestLap}`);
    if (incidents) parts.push(`⚠️ ${incidents} inc`);

    const embed = new EmbedBuilder()
      .setColor(session === 'race' ? COLORS.GREEN : COLORS.DISCORD)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle('📝  RESULT LOGGED')
      .setDescription(dashboardBlock('RACE RESULT', parts.join('\n')))
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  } catch (error) {
    console.error('AddResult command error:', error);
    interaction.reply({ content: '❌ Error logging result', ephemeral: true });
  }
}

// ============================================================
// /uploadresults (admin) — bulk-load a whole session from a CSV file
// ============================================================
const uploadResultsCommand = new SlashCommandBuilder()
  .setName('uploadresults')
  .setDescription('🛠️ Upload a CSV of results for a whole session (admin)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(o => o.setName('race').setDescription('Exact race name (see /calendar)').setRequired(true).setMaxLength(80))
  .addStringOption(o =>
    o.setName('session').setDescription('Session').setRequired(true)
      .addChoices({ name: 'Race', value: 'race' }, { name: 'Qualifying', value: 'qualifying' })
  )
  .addAttachmentOption(o =>
    o.setName('file').setDescription('CSV: position,driver,points,fastest_lap,incidents (or iRacing export columns)').setRequired(true)
  );

async function handleUploadResults(interaction) {
  await interaction.deferReply();
  try {
    const raceName = interaction.options.getString('race');
    const session = interaction.options.getString('session');
    const attachment = interaction.options.getAttachment('file');

    const race = await db.getRaceByName(raceName);
    if (!race) {
      return interaction.editReply({
        content: `❌ No race found named **${raceName}**. Check \`/calendar\` or add it with \`/addrace\` first.`
      });
    }

    const fileName = (attachment.name || '').toLowerCase();
    if (!fileName.endsWith('.csv') && !fileName.endsWith('.txt')) {
      return interaction.editReply({ content: '❌ Please upload a .csv file.' });
    }
    if (attachment.size > MAX_UPLOAD_BYTES) {
      return interaction.editReply({ content: '❌ File is too large (max 512 KB).' });
    }

    if (typeof fetch !== 'function') {
      return interaction.editReply({ content: '❌ This bot instance can\'t download attachments (Node 18+ is required). Ask the host to update Node.' });
    }

    const res = await fetch(attachment.url);
    if (!res.ok) throw new Error(`Failed to download attachment (HTTP ${res.status})`);
    const text = await res.text();

    const rawRows = parseCsv(text);
    const parsed = rawRows.map(normalizeRow).filter(r => r.position && r.driver);

    if (parsed.length === 0) {
      return interaction.editReply({
        content:
          '❌ Could not read any rows from that file.\n' +
          'Expected header row: `position,driver,points,fastest_lap,incidents`\n' +
          '(common iRacing export column names like `FinPos`/`DriverName`/`Pts`/`FastestTime`/`Inc` also work).'
      });
    }

    const finalRows = parsed
      .map(r => ({
        position: parseInt(r.position, 10),
        driver: r.driver,
        points: parseInt(r.points, 10) || 0,
        fastestLap: r.fastestlap || null,
        incidents: parseInt(r.incidents, 10) || 0
      }))
      .filter(r => !isNaN(r.position) && r.driver)
      .sort((a, b) => a.position - b.position);

    if (finalRows.length === 0) {
      return interaction.editReply({ content: '❌ No valid rows found (need at least a position and a driver name per row).' });
    }

    await db.clearResultsForRaceSession(race.id, session);
    await db.addRaceResultsBulk(race.id, session, finalRows);

    const top = finalRows.slice(0, 10);
    const rows = top.map((r, idx) => {
      const rank = medal(idx);
      const name = pad(r.driver, 18);
      const main = session === 'race' ? `${String(r.points).padStart(3)} pts` : (r.fastestLap || '—');
      return `${rank} ${name} ${main}`;
    });
    const moreLine = finalRows.length > 10 ? `\n… +${finalRows.length - 10} more — see /results` : '';

    const embed = new EmbedBuilder()
      .setColor(session === 'race' ? COLORS.RED : COLORS.DISCORD)
      .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
      .setTitle(`📤  RESULTS UPLOADED — ${race.name}`)
      .setDescription(dashboardBlock(`${session.toUpperCase()} · ${finalRows.length} DRIVERS`, rows.join('\n') + moreLine))
      .setFooter({ text: FOOTER_TEXT })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    console.error('UploadResults command error:', error);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content: '❌ Error processing the file.' });
    }
  }
}

// ============================================================
// /help
// ============================================================
const helpCommand = new SlashCommandBuilder()
  .setName('help')
  .setDescription('❓ Show available commands');

async function handleHelp(interaction) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.RED)
    .setAuthor({ name: BRAND, iconURL: brandIcon(interaction) })
    .setTitle('❓  BOT COMMANDS')
    .setThumbnail(brandIcon(interaction))
    .addFields(
      { name: '📅 /calendar', value: 'Upcoming races', inline: true },
      { name: '🏎️ /nextrace', value: 'Full round details', inline: true },
      { name: '🏆 /standings', value: 'Championship table', inline: true },
      { name: '📋 /results', value: 'Round classification', inline: true },
      { name: '✍️ /register', value: 'Join the grid', inline: true },
      { name: '👥 /drivers', value: 'Registered drivers', inline: true },
      { name: '\u200b', value: '**Admin** *(Manage Server)*', inline: false },
      { name: '🛠️ /addrace', value: 'Add a race', inline: true },
      { name: '🛠️ /raceinfo', value: 'Set laps/weather/car/rules', inline: true },
      { name: '🛠️ /addresult', value: 'Log one result', inline: true },
      { name: '🛠️ /uploadresults', value: 'Upload a CSV of results', inline: true }
    )
    .setFooter({ text: "Kuwait's competitive sim racing community" })
    .setTimestamp();

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

module.exports = {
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
};
