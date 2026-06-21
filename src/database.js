const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'hms.sqlite');

let db = null;

const SCHEMA = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    full_name     TEXT    NOT NULL,
    role          TEXT    NOT NULL CHECK (role IN ('admin','receptionist','housekeeper')),
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    room_number     TEXT    NOT NULL UNIQUE,
    room_type       TEXT    NOT NULL CHECK (room_type IN ('Standard','Deluxe','Suite','Family')),
    price_per_night REAL    NOT NULL CHECK (price_per_night >= 0),
    capacity        INTEGER NOT NULL CHECK (capacity > 0),
    status          TEXT    NOT NULL DEFAULT 'Available'
                            CHECK (status IN ('Available','Occupied','Cleaning','Maintenance')),
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS guests (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name      TEXT    NOT NULL,
    last_name       TEXT    NOT NULL,
    email           TEXT,
    phone           TEXT    NOT NULL,
    passport_number TEXT    NOT NULL UNIQUE,
    address         TEXT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    guest_id       INTEGER NOT NULL,
    room_id        INTEGER NOT NULL,
    check_in_date  TEXT    NOT NULL,
    check_out_date TEXT    NOT NULL,
    payment_status TEXT    NOT NULL DEFAULT 'Pending'
                           CHECK (payment_status IN ('Pending','Paid','Refunded')),
    booking_status TEXT    NOT NULL DEFAULT 'Reserved'
                           CHECK (booking_status IN ('Reserved','Checked-In','Checked-Out','Cancelled')),
    total_amount   REAL    NOT NULL DEFAULT 0,
    created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE CASCADE,
    FOREIGN KEY (room_id)  REFERENCES rooms  (id) ON DELETE RESTRICT
  );
`;

async function initDatabase() {
  const SQL = await initSqlJs();

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(SCHEMA);
  db.run('PRAGMA foreign_keys = ON;');
  persist();
  return db;
}

function persist() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function get(sql, params = []) {
  return all(sql, params)[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  const meta = get('SELECT last_insert_rowid() AS lastID, changes() AS changes');
  persist();
  return meta;
}

module.exports = { initDatabase, all, get, run, persist, DB_PATH };
