const path = require('path');
const express = require('express');
const { initDatabase, get } = require('./src/database');
const { seed } = require('./src/seed');

const authRoutes = require('./src/routes/auth.routes');
const roomRoutes = require('./src/routes/rooms.routes');
const guestRoutes = require('./src/routes/guests.routes');
const bookingRoutes = require('./src/routes/bookings.routes');
const dashboardRoutes = require('./src/routes/dashboard.routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/guests', guestRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'Aurelia HMS' }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function start() {
  await initDatabase();

  const userCount = get('SELECT COUNT(*) AS c FROM users').c;
  if (userCount === 0) {
    console.log('Empty database detected - seeding demo data...');
    await seed();
  }

  app.listen(PORT, () => {
    console.log('');
    console.log('  Aurelia Hotel Management System');
    console.log('  ---------------------------------');
    console.log(`  Running at: http://localhost:${PORT}`);
    console.log('  Sign in with one of the demo accounts (also listed in README.md):');
    console.log('    admin     / admin123      (full access)');
    console.log('    reception / reception123  (guests + bookings)');
    console.log('    house     / house123      (room status)');
    console.log('');
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
