const bcrypt = require('bcryptjs');
const { initDatabase, all, get, run } = require('./database');

const USERS = [
  { username: 'admin',     password: 'admin123',     full_name: 'Aziza Karimova',   role: 'admin' },
  { username: 'reception', password: 'reception123', full_name: 'Bobur Tursunov',   role: 'receptionist' },
  { username: 'house',     password: 'house123',     full_name: 'Dilnoza Yusupova', role: 'housekeeper' },
];

const ROOMS = [
  { room_number: '101', room_type: 'Standard', price_per_night: 45,  capacity: 2, status: 'Available' },
  { room_number: '102', room_type: 'Standard', price_per_night: 45,  capacity: 2, status: 'Occupied' },
  { room_number: '103', room_type: 'Standard', price_per_night: 50,  capacity: 2, status: 'Cleaning' },
  { room_number: '104', room_type: 'Standard', price_per_night: 50,  capacity: 3, status: 'Available' },
  { room_number: '201', room_type: 'Deluxe',   price_per_night: 80,  capacity: 2, status: 'Available' },
  { room_number: '202', room_type: 'Deluxe',   price_per_night: 80,  capacity: 2, status: 'Occupied' },
  { room_number: '203', room_type: 'Deluxe',   price_per_night: 90,  capacity: 3, status: 'Maintenance' },
  { room_number: '301', room_type: 'Suite',    price_per_night: 150, capacity: 4, status: 'Available' },
  { room_number: '302', room_type: 'Suite',    price_per_night: 150, capacity: 4, status: 'Occupied' },
  { room_number: '401', room_type: 'Family',   price_per_night: 120, capacity: 5, status: 'Available' },
  { room_number: '402', room_type: 'Family',   price_per_night: 120, capacity: 5, status: 'Cleaning' },
  { room_number: '403', room_type: 'Family',   price_per_night: 130, capacity: 6, status: 'Available' },
];

const GUESTS = [
  { first_name: 'John',   last_name: 'Smith',      email: 'john.smith@example.com',   phone: '+44 7700 900123', passport_number: 'GB1234567', address: '14 Baker Street, London, UK' },
  { first_name: 'Maria',  last_name: 'Garcia',     email: 'maria.garcia@example.com', phone: '+34 612 345 678', passport_number: 'ES7654321', address: 'Calle Mayor 5, Madrid, Spain' },
  { first_name: 'Aziz',   last_name: 'Rakhimov',   email: 'aziz.r@example.com',       phone: '+998 90 123 4567', passport_number: 'UZ9988776', address: 'Amir Temur St 22, Tashkent, UZ' },
  { first_name: 'Chen',   last_name: 'Wei',        email: 'chen.wei@example.com',     phone: '+86 138 0013 8000', passport_number: 'CN5566778', address: 'Nanjing Road 88, Shanghai, China' },
  { first_name: 'Fatima', last_name: 'Al-Sayed',   email: 'fatima.s@example.com',     phone: '+971 50 123 4567', passport_number: 'AE3344556', address: 'Sheikh Zayed Rd, Dubai, UAE' },
  { first_name: 'Oliver', last_name: 'Johnson',    email: 'oliver.j@example.com',     phone: '+1 202 555 0147',  passport_number: 'US2233445', address: '742 Evergreen Terrace, Springfield, USA' },
  { first_name: 'Sophie', last_name: 'Dubois',     email: 'sophie.d@example.com',     phone: '+33 6 12 34 56 78', passport_number: 'FR6677889', address: '10 Rue de Rivoli, Paris, France' },
  { first_name: 'Hiroshi',last_name: 'Tanaka',     email: 'h.tanaka@example.com',     phone: '+81 90 1234 5678', passport_number: 'JP1122334', address: 'Shibuya 1-2-3, Tokyo, Japan' },
];

const BOOKINGS = [
  [0, 1, '2026-06-15', '2026-06-20', 'Paid',    'Checked-In'],
  [1, 5, '2026-06-18', '2026-06-22', 'Paid',    'Checked-In'],
  [2, 8, '2026-06-19', '2026-06-25', 'Pending', 'Checked-In'],
  [3, 0, '2026-07-01', '2026-07-05', 'Pending', 'Reserved'],
  [4, 7, '2026-07-03', '2026-07-10', 'Paid',    'Reserved'],
  [5, 4, '2026-06-10', '2026-06-14', 'Paid',    'Checked-Out'],
  [0, 9, '2026-08-12', '2026-08-15', 'Pending', 'Reserved'],
  [6, 3, '2026-06-20', '2026-06-23', 'Paid',    'Reserved'],
  [7, 11,'2026-07-15', '2026-07-20', 'Pending', 'Reserved'],
  [2, 4, '2026-05-01', '2026-05-04', 'Refunded','Cancelled'],
  [1, 0, '2026-09-01', '2026-09-06', 'Pending', 'Reserved'],
  [4, 9, '2026-06-25', '2026-06-28', 'Paid',    'Reserved'],
];

function daysBetween(a, b) {
  const ms = new Date(b) - new Date(a);
  return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
}

async function seed() {
  await initDatabase();

  const existing = get('SELECT COUNT(*) AS c FROM users');
  const force = process.argv.includes('--force');

  if (existing.c > 0 && !force) {
    console.log('Database already contains data - skipping seed. Use `npm run seed` to force a reset.');
    return;
  }

  if (force) {

    run('DELETE FROM bookings');
    run('DELETE FROM guests');
    run('DELETE FROM rooms');
    run('DELETE FROM users');
    run("DELETE FROM sqlite_sequence");
    console.log('Existing data cleared.');
  }

  for (const u of USERS) {
    const hash = bcrypt.hashSync(u.password, 10);
    run('INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)',
      [u.username, hash, u.full_name, u.role]);
  }

  for (const r of ROOMS) {
    run('INSERT INTO rooms (room_number, room_type, price_per_night, capacity, status) VALUES (?, ?, ?, ?, ?)',
      [r.room_number, r.room_type, r.price_per_night, r.capacity, r.status]);
  }

  for (const g of GUESTS) {
    run('INSERT INTO guests (first_name, last_name, email, phone, passport_number, address) VALUES (?, ?, ?, ?, ?, ?)',
      [g.first_name, g.last_name, g.email, g.phone, g.passport_number, g.address]);
  }

  const roomRows = all('SELECT id, price_per_night FROM rooms ORDER BY id');
  const guestRows = all('SELECT id FROM guests ORDER BY id');

  for (const [gi, ri, checkIn, checkOut, payment, status] of BOOKINGS) {
    const room = roomRows[ri];
    const guest = guestRows[gi];
    const nights = daysBetween(checkIn, checkOut);
    const total = nights * room.price_per_night;
    run(`INSERT INTO bookings
            (guest_id, room_id, check_in_date, check_out_date, payment_status, booking_status, total_amount)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [guest.id, room.id, checkIn, checkOut, payment, status, total]);
  }

  console.log('Seed complete:');
  console.log(`  Users:    ${get('SELECT COUNT(*) AS c FROM users').c}`);
  console.log(`  Rooms:    ${get('SELECT COUNT(*) AS c FROM rooms').c}`);
  console.log(`  Guests:   ${get('SELECT COUNT(*) AS c FROM guests').c}`);
  console.log(`  Bookings: ${get('SELECT COUNT(*) AS c FROM bookings').c}`);
}

if (require.main === module) {
  seed().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}

module.exports = { seed };
