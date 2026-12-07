// orderController.js
const pool = require('../config/db');

exports.checkout = async (req, res) => {
  const userId = req.session.user.id;
  const { recipient_name, phone, shipping_address, city, postal_code, notes } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cart = await client.query(
      `SELECT ci.product_id, ci.quantity, ci.price, p.stock, p.product_name
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id
       WHERE c.user_id=$1 FOR UPDATE`,
      [userId]
    );
    if (!cart.rows.length) throw new Error('Cart empty');

    let total = 0;
    for (const item of cart.rows) {
      if (item.stock < item.quantity) throw new Error(`Stock insufficient: ${item.product_name}`);
      total += item.price * item.quantity;
    }

    const orderNumber = 'DRV-' + Date.now();
    const order = await client.query(
      `INSERT INTO orders (user_id, order_number, total_price, shipping_address,
        recipient_name, phone, city, postal_code, notes, payment_method, payment_status, order_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'simulation','unpaid','pending') RETURNING id`,
      [userId, orderNumber, total, shipping_address, recipient_name, phone, city, postal_code, notes]
    );

    for (const item of cart.rows) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, price)
         VALUES ($1,$2,$3,$4,$5)`,
        [order.rows[0].id, item.product_id, item.product_name, item.quantity, item.price]
      );
      await client.query('UPDATE products SET stock = stock - $1 WHERE id=$2',
        [item.quantity, item.product_id]);
    }

    await client.query('DELETE FROM cart_items WHERE cart_id = (SELECT id FROM carts WHERE user_id=$1)', [userId]);

    await client.query('COMMIT');
    res.json({ ok: true, order_number: orderNumber, total });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: e.message });
  } finally {
    client.release();
  }
};
exports.myOrders = async (req, res) => {
  const r = await pool.query(
    `SELECT o.*, json_agg(json_build_object(
       'product_name', oi.product_name,
       'quantity', oi.quantity,
       'price', oi.price)) AS items
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.user_id=$1
     GROUP BY o.id ORDER BY o.created_at DESC`,
    [req.session.user.id]
  );
  res.json(r.rows);
};

exports.allOrders = async (req, res) => {
  const r = await pool.query(`
    SELECT o.*, u.name AS customer_name, u.email
    FROM orders o LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `);
  res.json(r.rows);
};

exports.updateStatus = async (req, res) => {
  const { order_status, payment_status } = req.body;
  const r = await pool.query(
    `UPDATE orders SET
       order_status = COALESCE($1, order_status),
       payment_status = COALESCE($2, payment_status)
     WHERE id=$3 RETURNING *`,
    [order_status, payment_status, req.params.id]
  );
  res.json(r.rows[0]);
};