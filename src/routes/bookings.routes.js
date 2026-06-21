const express = require('express');
const { all, get, run } = require('../database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

const PAYMENT_STATUSES = ['Pending', 'Paid', 'Refunded'];
const BOOKING_STATUSES = ['Reserved', 'Checked-In', 'Checked-Out', 'Cancelled'];

router.use(authenticate);
router.use(authorize('admin', 'receptionist'));

const BOOKING_SELECT = `
  SELECT b.*,
         g.first_name, g.last_name, g.passport_number,
         r.room_number, r.room_type, r.price_per_night
    FROM bookings b
    JOIN guests g ON g.id = b.guest_id
    JOIN rooms  r ON r.id = b.room_id`;

router.get('/', (req, res) => {
  const { search = '', payment = '', status = '' } = req.query;
  const where = [];
  const params = [];

  if (search) {
    where.push(`(g.first_name LIKE ? OR g.last_name LIKE ? OR r.room_number LIKE ?)`);
    const term = `%${search}%`;
    params.push(term, term, term);
  }
  if (payment && PAYMENT_STATUSES.includes(payment)) {
    where.push('b.payment_status = ?');
    params.push(payment);
  }
  if (status && BOOKING_STATUSES.includes(status)) {
    where.push('b.booking_status = ?');
    params.push(status);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  res.json(all(`${BOOKING_SELECT} ${clause} ORDER BY b.check_in_date DESC`, params));
});

router.get('/:id', (req, res) => {
  const booking = get(`${BOOKING_SELECT} WHERE b.id = ?`, [req.params.id]);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  res.json(booking);
});

router.post('/', (req, res) => {
  const data = req.body || {};
  const error = validateBooking(data);
  if (error) return res.status(400).json({ error });

  const guest = get('SELECT id FROM guests WHERE id = ?', [data.guest_id]);
  if (!guest) return res.status(400).json({ error: 'Selected guest does not exist.' });

  const room = get('SELECT * FROM rooms WHERE id = ?', [data.room_id]);
  if (!room) return res.status(400).json({ error: 'Selected room does not exist.' });

  const overlap = findOverlap(data.room_id, data.check_in_date, data.check_out_date, null);
  if (overlap) {
    return res.status(409).json({
      error: `Room ${room.room_number} is already booked from ${overlap.check_in_date} to ${overlap.check_out_date}.`,
    });
  }

  const total = nights(data.check_in_date, data.check_out_date) * room.price_per_night;

  const { lastID } = run(
    `INSERT INTO bookings
       (guest_id, room_id, check_in_date, check_out_date, payment_status, booking_status, total_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.guest_id, data.room_id, data.check_in_date, data.check_out_date,
     data.payment_status || 'Pending', data.booking_status || 'Reserved', total]
  );
  res.status(201).json(get(`${BOOKING_SELECT} WHERE b.id = ?`, [lastID]));
});

router.put('/:id', (req, res) => {
  const booking = get('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  const data = req.body || {};
  const error = validateBooking(data);
  if (error) return res.status(400).json({ error });

  const room = get('SELECT * FROM rooms WHERE id = ?', [data.room_id]);
  if (!room) return res.status(400).json({ error: 'Selected room does not exist.' });

  const overlap = findOverlap(data.room_id, data.check_in_date, data.check_out_date, req.params.id);
  if (overlap) {
    return res.status(409).json({
      error: `Room ${room.room_number} is already booked from ${overlap.check_in_date} to ${overlap.check_out_date}.`,
    });
  }

  const total = nights(data.check_in_date, data.check_out_date) * room.price_per_night;

  run(
    `UPDATE bookings
        SET guest_id = ?, room_id = ?, check_in_date = ?, check_out_date = ?,
            payment_status = ?, booking_status = ?, total_amount = ?
      WHERE id = ?`,
    [data.guest_id, data.room_id, data.check_in_date, data.check_out_date,
     data.payment_status, data.booking_status, total, req.params.id]
  );
  res.json(get(`${BOOKING_SELECT} WHERE b.id = ?`, [req.params.id]));
});

router.patch('/:id/status', (req, res) => {
  const booking = get('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  const { booking_status } = req.body || {};
  if (!BOOKING_STATUSES.includes(booking_status)) {
    return res.status(400).json({ error: `Booking status must be one of: ${BOOKING_STATUSES.join(', ')}.` });
  }

  run('UPDATE bookings SET booking_status = ? WHERE id = ?', [booking_status, req.params.id]);

  if (booking_status === 'Checked-In') {
    run('UPDATE rooms SET status = ? WHERE id = ?', ['Occupied', booking.room_id]);
  } else if (booking_status === 'Checked-Out') {
    run('UPDATE rooms SET status = ? WHERE id = ?', ['Cleaning', booking.room_id]);
  }

  res.json(get(`${BOOKING_SELECT} WHERE b.id = ?`, [req.params.id]));
});

router.delete('/:id', authorize('admin'), (req, res) => {
  const booking = get('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  run('DELETE FROM bookings WHERE id = ?', [req.params.id]);
  res.json({ message: 'Booking deleted.' });
});

function nights(checkIn, checkOut) {
  const ms = new Date(checkOut) - new Date(checkIn);
  return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
}

function findOverlap(roomId, checkIn, checkOut, excludeId) {
  const params = [roomId, checkOut, checkIn];
  let sql = `SELECT check_in_date, check_out_date FROM bookings
              WHERE room_id = ?
                AND booking_status != 'Cancelled'
                AND check_in_date < ?
                AND check_out_date > ?`;
  if (excludeId) {
    sql += ' AND id != ?';
    params.push(excludeId);
  }
  return get(sql, params);
}

function validateBooking(data) {
  if (!data.guest_id) return 'A guest must be selected.';
  if (!data.room_id) return 'A room must be selected.';
  if (!data.check_in_date) return 'Check-in date is required.';
  if (!data.check_out_date) return 'Check-out date is required.';
  if (new Date(data.check_out_date) <= new Date(data.check_in_date)) {
    return 'Check-out date must be after the check-in date.';
  }
  if (data.payment_status && !PAYMENT_STATUSES.includes(data.payment_status)) {
    return `Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}.`;
  }
  if (data.booking_status && !BOOKING_STATUSES.includes(data.booking_status)) {
    return `Booking status must be one of: ${BOOKING_STATUSES.join(', ')}.`;
  }
  return null;
}

module.exports = router;
