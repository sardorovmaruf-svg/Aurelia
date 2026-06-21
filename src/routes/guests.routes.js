const express = require('express');
const { all, get, run } = require('../database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.use(authorize('admin', 'receptionist'));

router.get('/', (req, res) => {
  const { search = '' } = req.query;
  let sql = `SELECT g.*, COUNT(b.id) AS booking_count
               FROM guests g
               LEFT JOIN bookings b ON b.guest_id = g.id`;
  const params = [];

  if (search) {
    sql += ` WHERE g.first_name LIKE ? OR g.last_name LIKE ?
                OR g.passport_number LIKE ? OR g.phone LIKE ? OR g.email LIKE ?`;
    const term = `%${search}%`;
    params.push(term, term, term, term, term);
  }

  sql += ' GROUP BY g.id ORDER BY g.last_name ASC, g.first_name ASC';
  res.json(all(sql, params));
});

router.get('/:id', (req, res) => {
  const guest = get('SELECT * FROM guests WHERE id = ?', [req.params.id]);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  guest.bookings = all(
    `SELECT b.*, r.room_number, r.room_type, r.price_per_night
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
      WHERE b.guest_id = ?
      ORDER BY b.check_in_date DESC`, [req.params.id]
  );
  res.json(guest);
});

router.post('/', (req, res) => {
  const data = req.body || {};
  const error = validateGuest(data);
  if (error) return res.status(400).json({ error });

  const duplicate = get('SELECT id FROM guests WHERE passport_number = ?', [data.passport_number.trim()]);
  if (duplicate) return res.status(409).json({ error: 'A guest with this passport number already exists.' });

  const { lastID } = run(
    `INSERT INTO guests (first_name, last_name, email, phone, passport_number, address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.first_name.trim(), data.last_name.trim(), (data.email || '').trim(),
     data.phone.trim(), data.passport_number.trim(), (data.address || '').trim()]
  );
  res.status(201).json(get('SELECT * FROM guests WHERE id = ?', [lastID]));
});

router.put('/:id', (req, res) => {
  const guest = get('SELECT * FROM guests WHERE id = ?', [req.params.id]);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  const data = req.body || {};
  const error = validateGuest(data);
  if (error) return res.status(400).json({ error });

  const duplicate = get('SELECT id FROM guests WHERE passport_number = ? AND id != ?',
    [data.passport_number.trim(), req.params.id]);
  if (duplicate) return res.status(409).json({ error: 'A guest with this passport number already exists.' });

  run(
    `UPDATE guests
        SET first_name = ?, last_name = ?, email = ?, phone = ?, passport_number = ?, address = ?
      WHERE id = ?`,
    [data.first_name.trim(), data.last_name.trim(), (data.email || '').trim(),
     data.phone.trim(), data.passport_number.trim(), (data.address || '').trim(), req.params.id]
  );
  res.json(get('SELECT * FROM guests WHERE id = ?', [req.params.id]));
});

router.delete('/:id', authorize('admin'), (req, res) => {
  const guest = get('SELECT * FROM guests WHERE id = ?', [req.params.id]);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  run('DELETE FROM guests WHERE id = ?', [req.params.id]);
  res.json({ message: 'Guest and their bookings deleted.' });
});

function validateGuest(data) {
  if (!data.first_name || !String(data.first_name).trim()) return 'First name is required.';
  if (!data.last_name || !String(data.last_name).trim()) return 'Last name is required.';
  if (!data.phone || !String(data.phone).trim()) return 'Phone number is required.';
  if (!data.passport_number || !String(data.passport_number).trim()) return 'Passport number is required.';
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    return 'Email address is not valid.';
  }
  return null;
}

module.exports = router;
