// cartController.js
const pool = require('../config/db');

exports.add = async (req, res) => {
  const userId = req.session.user.id;
  const { product_id, quantity = 1 } = req.body;
  try {
    let cart = await pool.query('SELECT id FROM carts WHERE user_id=$1', [userId]);
    if (!cart.rows.length) {
      cart = await pool.query('INSERT INTO carts (user_id) VALUES ($1) RETURNING id', [userId]);
    }
    const cartId = cart.rows[0].id;

    const p = await pool.query('SELECT price, stock FROM products WHERE id=$1', [product_id]);
    if (!p.rows.length) return res.status(404).json({ error: 'Product not found' });
    if (p.rows[0].stock < quantity) return res.status(400).json({ error: 'Insufficient stock' });

    await pool.query(
      `INSERT INTO cart_items (cart_id, product_id, quantity, price)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (cart_id, product_id)
       DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`,
      [cartId, product_id, quantity, p.rows[0].price]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.get = async (req, res) => {
  const userId = req.session.user.id;
  const r = await pool.query(
    `SELECT ci.id, ci.product_id, ci.quantity, ci.price, p.product_name, p.image_url, p.stock
     FROM cart_items ci
     JOIN carts c ON c.id = ci.cart_id
     JOIN products p ON p.id = ci.product_id
     WHERE c.user_id=$1 ORDER BY ci.id`,
    [userId]
  );
  const subtotal = r.rows.reduce((s, i) => s + i.price * i.quantity, 0);
  res.json({ items: r.rows, subtotal });
};
exports.update = async (req, res) => {
  const { quantity } = req.body;
  try {
    const r = await pool.query(
      `UPDATE cart_items ci SET quantity=$1
       FROM carts c
       WHERE ci.cart_id=c.id AND c.user_id=$2 AND ci.id=$3
       RETURNING ci.*`,
      [quantity, req.session.user.id, req.params.id]
    );
    res.json(r.rows[0] || {});
  } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.remove = async (req, res) => {
  await pool.query(
    `DELETE FROM cart_items ci
     USING carts c
     WHERE ci.cart_id=c.id AND c.user_id=$1 AND ci.id=$2`,
    [req.session.user.id, req.params.id]
  );
  res.json({ ok: true });
};