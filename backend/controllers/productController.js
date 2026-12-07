const pool = require('../config/db');

exports.list = async (req, res) => {
  const { q, category, min, max, sort, inStock, page = 1, limit = 12 } = req.query;
  const offset = (page - 1) * limit;
  let where = [];
  let params = [];

  if (q) { params.push(`%${q}%`); where.push(`product_name ILIKE $${params.length}`); }
  if (category) { params.push(category); where.push(`category_id = $${params.length}`); }
  if (min) { params.push(min); where.push(`price >= $${params.length}`); }
  if (max) { params.push(max); where.push(`price <= $${params.length}`); }
  if (inStock === 'true') where.push(`stock > 0`);

  let order = 'created_at DESC';
  if (sort === 'price_asc') order = 'price ASC';
  if (sort === 'price_desc') order = 'price DESC';
  if (sort === 'newest') order = 'created_at DESC';

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  try {
    const total = await pool.query(`SELECT COUNT(*) FROM products ${whereSql}`, params);
    params.push(limit, offset);
    const r = await pool.query(
      `SELECT p.*, c.category_name FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereSql} ORDER BY ${order} LIMIT $${params.length-1} OFFSET $${params.length}`,
      params
    );
    res.json({ items: r.rows, total: parseInt(total.rows[0].count), page: +page, limit: +limit });
  } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.get = async (req, res) => {
  const r = await pool.query(
    'SELECT p.*, c.category_name FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=$1',
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(r.rows[0]);
};

exports.create = async (req, res) => {
  const { category_id, product_name, description, price, stock, size, color } = req.body;
  const image_url = req.file ? `/uploads/${req.file.filename}` : '/images/products/image.jpg';
  try {
    const r = await pool.query(
      `INSERT INTO products (category_id, product_name, description, price, stock, image_url, size, color)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [category_id, product_name, description, price, stock, image_url, size, color]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.update = async (req, res) => {
  const { category_id, product_name, description, price, stock, size, color } = req.body;
  const image_url = req.file ? `/uploads/${req.file.filename}` : null;
  try {
    const r = await pool.query(
      `UPDATE products SET category_id=$1, product_name=$2, description=$3, price=$4, stock=$5,
        size=$6, color=$7, image_url=COALESCE($8, image_url), updated_at=NOW()
       WHERE id=$9 RETURNING *`,
      [category_id, product_name, description, price, stock, size, color, image_url, req.params.id]
    );
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.remove = async (req, res) => {
  await pool.query('DELETE FROM products WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
};