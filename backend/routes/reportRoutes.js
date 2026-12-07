const router = require('express').Router();
const pool = require('../config/db');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, async (req, res) => {
  const { from, to } = req.query;
  const where = [];
  const params = [];
  if (from) { params.push(from); where.push(`created_at >= $${params.length}`); }
  if (to)   { params.push(to);   where.push(`created_at <= $${params.length}`); }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const summary = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM products) AS total_products,
      (SELECT COUNT(*) FROM users WHERE role='customer') AS total_customers,
      (SELECT COUNT(*) FROM orders ${whereSql}) AS total_orders,
      (SELECT COALESCE(SUM(total_price),0) FROM orders WHERE payment_status='paid' ${where.length ? 'AND ' + where.join(' AND ') : ''}) AS revenue
  `, params);

  const monthly = await pool.query(`
    SELECT TO_CHAR(created_at,'YYYY-MM') AS month, COUNT(*) AS orders, COALESCE(SUM(total_price),0) AS revenue
    FROM orders
    WHERE payment_status='paid'
    ${where.length ? 'AND ' + where.join(' AND ') : ''}
    GROUP BY month ORDER BY month DESC LIMIT 12
  `, params);

  const best = await pool.query(`
    SELECT product_name, SUM(quantity) AS sold
    FROM order_items GROUP BY product_name ORDER BY sold DESC LIMIT 10
  `);

  res.json({ summary: summary.rows[0], monthly: monthly.rows, best: best.rows });
});

// Export CSV
router.get('/export', requireAdmin, async (req, res) => {
  const r = await pool.query(`
    SELECT order_number, recipient_name, total_price, payment_status, order_status, created_at
    FROM orders ORDER BY created_at DESC
  `);
  let csv = 'order_number,recipient,total,payment,status,date\n';
  r.rows.forEach(o => {
    csv += `${o.order_number},${o.recipient_name},${o.total_price},${o.payment_status},${o.order_status},${o.created_at.toISOString()}\n`;
  });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="draeven-report.csv"');
  res.send(csv);
});

module.exports = router;