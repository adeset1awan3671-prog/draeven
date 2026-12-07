const router = require('express').Router();
const pool = require('../config/db');
const { requireAdmin } = require('../middleware/auth');

router.post('/', async (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!name || !email || !message) return res.status(400).json({ error: 'Missing fields' });
  const r = await pool.query(
    'INSERT INTO messages (name,email,subject,message) VALUES ($1,$2,$3,$4) RETURNING *',
    [name, email, subject, message]
  );
  res.status(201).json(r.rows[0]);
});

router.get('/', requireAdmin, async (req, res) => {
  const r = await pool.query('SELECT * FROM messages ORDER BY created_at DESC');
  res.json(r.rows);
});

module.exports = router;