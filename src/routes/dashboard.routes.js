const express = require('express');
const { all, get } = require('../database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/stats', (req, res) => {
  const role = req.user.role;

  const rooms = {
    total: get('SELECT COUNT(*) AS c FROM rooms').c,
    available: get("SELECT COUNT(*) AS c FROM rooms WHERE status = 'Available'").c,
    occupied: get("SELECT COUNT(*) AS c FROM rooms WHERE status = 'Occupied'").c,
    cleaning: get("SELECT COUNT(*) AS c FROM rooms WHERE status = 'Cleaning'").c,
    maintenance: get("SELECT COUNT(*) AS c FROM rooms WHERE status = 'Maintenance'").c,
  };
  rooms.occupancyRate = rooms.total
    ? Math.round((rooms.occupied / rooms.total) * 100) : 0;

  const payload = { role, rooms };

  if (role === 'admin' || role === 'receptionist') {
    const today = new Date().toISOString().slice(0, 10);

    payload.guests = get('SELECT COUNT(*) AS c FROM guests').c;
    payload.bookings = {
      total: get('SELECT COUNT(*) AS c FROM bookings').c,
      reserved: get("SELECT COUNT(*) AS c FROM bookings WHERE booking_status = 'Reserved'").c,
      checkedIn: get("SELECT COUNT(*) AS c FROM bookings WHERE booking_status = 'Checked-In'").c,
      checkedOut: get("SELECT COUNT(*) AS c FROM bookings WHERE booking_status = 'Checked-Out'").c,
    };
    payload.revenue = get(
      "SELECT COALESCE(SUM(total_amount), 0) AS total FROM bookings WHERE payment_status = 'Paid'"
    ).total;
    payload.pendingPayments = get(
      "SELECT COALESCE(SUM(total_amount), 0) AS total FROM bookings WHERE payment_status = 'Pending'"
    ).total;

    payload.arrivalsToday = all(
      `SELECT b.id, b.check_in_date, g.first_name, g.last_name, r.room_number
         FROM bookings b
         JOIN guests g ON g.id = b.guest_id
         JOIN rooms  r ON r.id = b.room_id
        WHERE b.check_in_date = ? AND b.booking_status != 'Cancelled'
        ORDER BY r.room_number`, [today]
    );

    payload.recentBookings = all(
      `SELECT b.id, b.check_in_date, b.check_out_date, b.booking_status, b.payment_status,
              b.total_amount, g.first_name, g.last_name, r.room_number
         FROM bookings b
         JOIN guests g ON g.id = b.guest_id
         JOIN rooms  r ON r.id = b.room_id
        ORDER BY b.created_at DESC, b.id DESC
        LIMIT 5`
    );
  }

  res.json(payload);
});

module.exports = router;
