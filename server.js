const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// In-memory reservation store
const reservations = [];

// --- Rate limiter: 5 requests per 15 minutes per IP ---
const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 min
const RATE_LIMIT_MAX = 5;
const rateLimitMap = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now - entry.firstRequestTime > RATE_LIMIT_WINDOW) {
      rateLimitMap.delete(ip);
    }
  }
}, RATE_LIMIT_WINDOW);

function rateLimiter(req, res, next) {
  const ip = req.ip;
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now - entry.firstRequestTime > RATE_LIMIT_WINDOW) {
    rateLimitMap.set(ip, { count: 1, firstRequestTime: now });
    return next();
  }

  entry.count++;
  if (entry.count > RATE_LIMIT_MAX) {
    return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
  }

  return next();
}

app.use(express.json());

app.get('/', (req, res) => {
  res.sendFile(path.resolve(__dirname, 'index.html'));
});

app.use(express.static(path.join(__dirname)));

// POST /api/reservations — accept a new reservation
app.post('/api/reservations', rateLimiter, (req, res) => {
  // Honeypot check
  if (req.body.website) {
    return res.status(400).json({ success: false, error: 'Something went wrong. Please try again.' });
  }

  // Timestamp check — reject submissions faster than 3 seconds
  const elapsed = Number(req.body._t);
  if (!elapsed || elapsed < 3000) {
    return res.status(400).json({ success: false, error: 'Something went wrong. Please try again.' });
  }

  const { name, phone, date, guests, notes } = req.body;

  // Basic validation
  if (!name || !phone || !date || !guests) {
    return res.status(400).json({ success: false, error: 'Name, phone, date, and guests are required.' });
  }

  const reservation = {
    id: reservations.length + 1,
    name,
    phone,
    date,
    guests,
    notes: notes || '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  reservations.push(reservation);
  console.log(`[RESERVATION #${reservation.id}] ${name} | ${date} | ${guests} guests | ${phone}`);

  res.json({ success: true, reservation });
});

// GET /api/reservations — list all reservations (for debugging)
app.get('/api/reservations', (req, res) => {
  res.json({ total: reservations.length, reservations });
});

app.listen(PORT, () => {
  console.log(`LIQUE server running at http://localhost:${PORT}`);
});
