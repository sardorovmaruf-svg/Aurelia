const express = require('express');
const { all, get, run } = require('../database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

const ROOM_TYPES = ['Standard', 'Deluxe', 'Suite', 'Family'];
const ROOM_STATUSES = ['Available', 'Occupied', 'Cleaning', 'Maintenance'];

router.use(authenticate);

router.get('/', (req, res) => {
  const { search = '', status = '', type = '' } = req.query;
  const where = [];
  const params = [];

  if (search) {
    where.push('room_number LIKE ?');
    params.push(`%${search}%`);
  }
  if (status && ROOM_STATUSES.includes(status)) {
    where.push('status = ?');
    params.push(status);
  }
  if (type && ROOM_TYPES.includes(type)) {
    where.push('room_type = ?');
    params.push(type);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rooms = all(
    `SELECT * FROM rooms ${clause} ORDER BY room_number ASC`, params
  );
  res.json(rooms);
});

router.get('/:id', (req, res) => {
  const room = get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  room.bookings = all(
    `SELECT b.*, g.first_name, g.last_name
       FROM bookings b
       JOIN guests g ON g.id = b.guest_id
      WHERE b.room_id = ?
      ORDER BY b.check_in_date DESC`, [req.params.id]
  );
  res.json(room);
});

router.post('/', authorize('admin'), (req, res) => {
  const { room_number, room_type, price_per_night, capacity, status } = req.body || {};

  const error = validateRoom({ room_number, room_type, price_per_night, capacity, status });
  if (error) return res.status(400).json({ error });

  const duplicate = get('SELECT id FROM rooms WHERE room_number = ?', [room_number.trim()]);
  if (duplicate) return res.status(409).json({ error: `Room number ${room_number} already exists.` });

  const { lastID } = run(
    `INSERT INTO rooms (room_number, room_type, price_per_night, capacity, status)
     VALUES (?, ?, ?, ?, ?)`,
    [room_number.trim(), room_type, Number(price_per_night), Number(capacity), status || 'Available']
  );
  res.status(201).json(get('SELECT * FROM rooms WHERE id = ?', [lastID]));
});

router.put('/:id', authorize('admin'), (req, res) => {
  const room = get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const { room_number, room_type, price_per_night, capacity, status } = req.body || {};
  const error = validateRoom({ room_number, room_type, price_per_night, capacity, status });
  if (error) return res.status(400).json({ error });

  const duplicate = get('SELECT id FROM rooms WHERE room_number = ? AND id != ?',
    [room_number.trim(), req.params.id]);
  if (duplicate) return res.status(409).json({ error: `Room number ${room_number} already exists.` });

  run(
    `UPDATE rooms
        SET room_number = ?, room_type = ?, price_per_night = ?, capacity = ?, status = ?
      WHERE id = ?`,
    [room_number.trim(), room_type, Number(price_per_night), Number(capacity), status, req.params.id]
  );
  res.json(get('SELECT * FROM rooms WHERE id = ?', [req.params.id]));
});

router.patch('/:id/status', authorize('admin', 'housekeeper'), (req, res) => {
  const room = get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const { status } = req.body || {};
  if (!ROOM_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${ROOM_STATUSES.join(', ')}.` });
  }

  run('UPDATE rooms SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json(get('SELECT * FROM rooms WHERE id = ?', [req.params.id]));
});

router.delete('/:id', authorize('admin'), (req, res) => {
  const room = get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });

  const linked = get('SELECT COUNT(*) AS c FROM bookings WHERE room_id = ?', [req.params.id]);
  if (linked.c > 0) {
    return res.status(409).json({
      error: `Cannot delete room ${room.room_number}: it has ${linked.c} linked booking(s). Remove those bookings first.`,
    });
  }

  run('DELETE FROM rooms WHERE id = ?', [req.params.id]);
  res.json({ message: 'Room deleted.' });
});

function validateRoom({ room_number, room_type, price_per_night, capacity, status }) {
  if (!room_number || !String(room_number).trim()) return 'Room number is required.';
  if (!ROOM_TYPES.includes(room_type)) return `Room type must be one of: ${ROOM_TYPES.join(', ')}.`;
  if (price_per_night === undefined || isNaN(Number(price_per_night)) || Number(price_per_night) < 0) {
    return 'Price per night must be a positive number.';
  }
  if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1) {
    return 'Capacity must be a whole number of at least 1.';
  }
  if (status && !ROOM_STATUSES.includes(status)) {
    return `Status must be one of: ${ROOM_STATUSES.join(', ')}.`;
  }
  return null;
}

module.exports = router;
