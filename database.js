const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// Store the DB inside a dedicated "data" folder so a Docker volume can be
// mounted on the folder (mounting a single file that doesn't exist yet
// causes Docker to create a directory in its place and crash the app).
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = process.env.DB_PATH || path.join(dataDir, 'srk.db');
const db = new sqlite3.Database(dbPath);

// Adds any column in `columns` that doesn't already exist on `table`.
// Lets us evolve the schema (new race-detail fields, new results columns)
// without wiping data an existing deployment already has.
function ensureColumns(table, columns) {
  return new Promise((resolve, reject) => {
    db.all(`PRAGMA table_info(${table})`, (err, rows) => {
      if (err) return reject(err);
      const existing = new Set(rows.map(r => r.name));
      const missing = columns.filter(c => !existing.has(c.name));
      if (missing.length === 0) return resolve();

      const runOne = (col) => new Promise((res, rej) => {
        db.run(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.def}`, (e) => {
          if (e) rej(e); else res();
        });
      });

      missing.reduce((chain, col) => chain.then(() => runOne(col)), Promise.resolve())
        .then(resolve)
        .catch(reject);
    });
  });
}

// Initialize database
function initializeDatabase() {
  db.serialize(() => {
    // Races table — base columns; round-detail columns are added below via
    // ensureColumns() so existing databases get migrated automatically.
    db.run(`
      CREATE TABLE IF NOT EXISTS races (
        id INTEGER PRIMARY KEY,
        date TEXT NOT NULL,
        name TEXT NOT NULL,
        track TEXT NOT NULL,
        time TEXT NOT NULL,
        series TEXT NOT NULL,
        status TEXT DEFAULT 'upcoming'
      )
    `);

    // Results table — one row per driver per session (qualifying or race)
    db.run(`
      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        raceId INTEGER NOT NULL,
        driverId TEXT NOT NULL,
        driverName TEXT NOT NULL,
        position INTEGER NOT NULL,
        points INTEGER NOT NULL,
        FOREIGN KEY(raceId) REFERENCES races(id)
      )
    `);

    // Drivers table (kept for backward compatibility — not the source of
    // truth for standings, which is computed live from `results`)
    db.run(`
      CREATE TABLE IF NOT EXISTS drivers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        totalPoints INTEGER DEFAULT 0,
        wins INTEGER DEFAULT 0,
        podiums INTEGER DEFAULT 0
      )
    `);

    // Registered users
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        discordId TEXT PRIMARY KEY,
        driverName TEXT NOT NULL,
        registeredAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
  });

  // Migrate: add the round-detail columns to races, and session/fastest
  // lap/incidents columns to results, if this is an existing database
  // created before these features existed.
  ensureColumns('races', [
    { name: 'laps', def: 'INTEGER' },
    { name: 'raceTime', def: 'TEXT' },
    { name: 'qualifyingTime', def: 'TEXT' },
    { name: 'practiceTime', def: 'TEXT' },
    { name: 'temperature', def: 'TEXT' },
    { name: 'humidity', def: 'TEXT' },
    { name: 'carModel', def: 'TEXT' },
    { name: 'fixedSetup', def: 'TEXT' },
    { name: 'rules', def: 'TEXT' }
  ]).catch(err => console.error('Error migrating races table:', err));

  ensureColumns('results', [
    { name: 'session', def: "TEXT DEFAULT 'race'" },
    { name: 'fastestLap', def: 'TEXT' },
    { name: 'incidents', def: 'INTEGER DEFAULT 0' }
  ]).catch(err => console.error('Error migrating results table:', err));
}

// ---------------------------------------------------------------
// Races
// ---------------------------------------------------------------

// Add race (seed data — explicit id)
function addRace(race) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO races (id, date, name, track, time, series, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [race.id, race.date, race.name, race.track, race.time, race.series, race.status],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

// Add race from a Discord command — no id given, SQLite assigns it
function addRaceFromCommand(race) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO races (date, name, track, time, series, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [race.date, race.name, race.track, race.time, race.series, race.status || 'upcoming'],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

// Set/update the extra round-detail fields on an existing race. `details`
// is a plain object using only known column names (built by commands.js
// from fixed option names — never raw user text), e.g.
// { laps: 20, temperature: '26°C' }. Only the keys present are updated.
const RACE_DETAIL_COLUMNS = new Set([
  'laps', 'raceTime', 'qualifyingTime', 'practiceTime',
  'temperature', 'humidity', 'carModel', 'fixedSetup', 'rules'
]);
function updateRaceDetails(raceId, details) {
  const fields = Object.keys(details).filter(
    k => RACE_DETAIL_COLUMNS.has(k) && details[k] !== undefined && details[k] !== null
  );
  if (fields.length === 0) return Promise.resolve(0);

  const setClause = fields.map(f => `${f} = ?`).join(', ');
  const values = fields.map(f => details[f]);

  return new Promise((resolve, reject) => {
    db.run(
      `UPDATE races SET ${setClause} WHERE id = ?`,
      [...values, raceId],
      function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      }
    );
  });
}

// Find a race by (case-insensitive) name — used by result-related commands
// so admins can reference a race by its name instead of an internal id
function getRaceByName(name) {
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT * FROM races WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [name],
      (err, row) => {
        if (err) reject(err);
        else resolve(row || null);
      }
    );
  });
}

// Get all races
function getAllRaces() {
  return new Promise((resolve, reject) => {
    db.all(`SELECT * FROM races ORDER BY date DESC`, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
}

// Get upcoming races
function getUpcomingRaces() {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM races WHERE status = 'upcoming' ORDER BY date ASC LIMIT 5`,
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      }
    );
  });
}

// ---------------------------------------------------------------
// Results (qualifying + race sessions)
// ---------------------------------------------------------------

// Add a single race result (used by /addresult)
function addRaceResult(raceId, driverId, driverName, position, points, session = 'race', fastestLap = null, incidents = 0) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO results (raceId, driverId, driverName, position, points, session, fastestLap, incidents) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [raceId, driverId, driverName, position, points, session, fastestLap, incidents],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

// Bulk-insert results (used by /uploadresults) — rows: [{ position, driver,
// points, fastestLap, incidents, driverId? }]
function addRaceResultsBulk(raceId, session, rows) {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      const stmt = db.prepare(
        `INSERT INTO results (raceId, driverId, driverName, position, points, session, fastestLap, incidents)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      let firstError = null;
      for (const r of rows) {
        stmt.run(
          raceId,
          r.driverId || `manual:${String(r.driver || '').toLowerCase()}`,
          r.driver,
          r.position,
          r.points || 0,
          session,
          r.fastestLap || null,
          r.incidents || 0,
          (err) => { if (err && !firstError) firstError = err; }
        );
      }
      stmt.finalize((err) => {
        if (err || firstError) reject(err || firstError);
        else resolve(rows.length);
      });
    });
  });
}

// Remove any existing results for a race+session — used before a bulk
// upload so re-uploading a corrected file replaces rather than duplicates
function clearResultsForRaceSession(raceId, session) {
  return new Promise((resolve, reject) => {
    db.run(
      `DELETE FROM results WHERE raceId = ? AND session = ?`,
      [raceId, session],
      function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      }
    );
  });
}

// Get the classification for one race + session, ordered by finishing position
function getResultsForRace(raceId, session) {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM results WHERE raceId = ? AND session = ? ORDER BY position ASC`,
      [raceId, session],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      }
    );
  });
}

// Championship standings — only race-session results count towards points
function getStandings() {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT driverId, driverName, SUM(points) as totalPoints, 
              COUNT(CASE WHEN position = 1 THEN 1 END) as wins,
              COUNT(CASE WHEN position <= 3 THEN 1 END) as podiums
       FROM results
       WHERE session = 'race'
       GROUP BY driverId
       ORDER BY totalPoints DESC`,
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      }
    );
  });
}

// ---------------------------------------------------------------
// Drivers / registration
// ---------------------------------------------------------------

// Register driver
function registerDriver(discordId, driverName) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR REPLACE INTO users (discordId, driverName) VALUES (?, ?)`,
      [discordId, driverName],
      function(err) {
        if (err) reject(err);
        else resolve(true);
      }
    );
  });
}

// Get registered drivers
function getRegisteredDrivers() {
  return new Promise((resolve, reject) => {
    db.all(`SELECT * FROM users`, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
}

function closeDatabase() {
  return new Promise((resolve) => {
    db.close((err) => {
      if (err) console.error('Error closing database:', err);
      resolve();
    });
  });
}

module.exports = {
  db,
  initializeDatabase,
  addRace,
  addRaceFromCommand,
  updateRaceDetails,
  getRaceByName,
  getAllRaces,
  getUpcomingRaces,
  addRaceResult,
  addRaceResultsBulk,
  clearResultsForRaceSession,
  getResultsForRace,
  getStandings,
  registerDriver,
  getRegisteredDrivers,
  closeDatabase
};
