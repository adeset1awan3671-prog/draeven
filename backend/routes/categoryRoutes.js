const router = require('express').Router();
const pool = require('../config/db');
const { requireAdmin } = require('../middleware/auth');

router.get('/', async (req, res) => {
  const r = await pool.query('SELECT * FROM categories ORDER BY id');
  res.json(r.rows);
});

router.post('/', requireAdmin, async (req, res) => {
  const { category_name, description } = req.body;
  const r = await pool.query(
    'INSERT INTO categories (category_name,description) VALUES ($1,$2) RETURNING *',
    [category_name, description]
  );
  res.status(201).json(r.rows[0]);
});

router.put('/:id', requireAdmin, async (req, res) => {
  const { category_name, description } = req.body;
  const r = await pool.query(
    'UPDATE categories SET category_name=$1, description=$2 WHERE id=$3 RETURNING *',
    [category_name, description, req.params.id]
  );
  res.json(r.rows[0]);
});

router.delete('/:id', requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM categories WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;