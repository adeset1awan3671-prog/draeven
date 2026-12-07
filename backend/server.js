require('dotenv').config();
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcrypt');
const multer = require('multer');
const fs = require('fs');
const pool = require('./config/db');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'rahasia_draeven',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 1000 * 60 * 60 * 24,
  },
}));

// ==========================================
// KONFIGURASI UPLOAD GAMBAR (MULTER)
// ==========================================
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const upload = multer({ storage });

// ==========================================
// MIDDLEWARE AUTH
// ==========================================
const requireAuth = (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Login required' });
  next();
};
const requireAdmin = (req, res, next) => {
  if (!req.session.user || req.session.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin only' });
  next();
};

// ==========================================
// AUTO-SEED (Membuat tabel & data otomatis saat server nyala)
// ==========================================
async function autoSeed() {
  try {
    const check = await pool.query("SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'users')");
    if (!check.rows[0].exists) {
      console.log('⏳ Tabel belum ada, membuat tabel...');
      const schema = fs.readFileSync(path.join(__dirname, 'database/schema.sql'), 'utf8');
      await pool.query(schema);
      
      console.log('🌱 Mengisi data dummy...');
      const hash = await bcrypt.hash('Admin@123', 10);
      await pool.query("INSERT INTO users (name,email,password,role) VALUES ('Admin','admin@draeven.com',$1,'admin')", [hash]);
      
      await pool.query("INSERT INTO categories (category_name) VALUES ('T-Shirt'),('Hoodie'),('Jacket'),('Pants'),('Accessories')");
      
      const products = [
        ['Gothic Cross T-Shirt', 450000, 1], ['Premium Hoodie', 1250000, 2],
        ['Vintage Jacket', 3500000, 3], ['Cargo Pants', 980000, 4],
        ['Silver Ring', 890000, 5]
      ];
      for (let p of products) {
        await pool.query("INSERT INTO products (product_name, price, stock, category_id, image_url) VALUES ($1,$2,50,$3,'/images/products/image.jpg')", [p[0], p[1], p[2]]);
      }
      console.log('✅ Auto-seed selesai!');
    } else {
      console.log('✅ Database sudah siap.');
    }
  } catch (err) {
    console.error('❌ Gagal auto-seed:', err.message);
  }
}

// ==========================================
// ROUTES: AUTHENTICATION
// ==========================================
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  try {
    const exists = await pool.query('SELECT id FROM users WHERE email=$1', [email]);
    if (exists.rows.length) return res.status(409).json({ error: 'Email already registered' });
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (name,email,password,role) VALUES ($1,$2,$3,$4) RETURNING id,name,email,role',
      [name, email, hash, 'customer']
    );
    req.session.user = result.rows[0];
    res.json({ user: result.rows[0] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const r = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    if (!r.rows.length) return res.status(401).json({ error: 'Invalid credentials' });
    const user = r.rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    res.json({ user: req.session.user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

app.put('/api/auth/profile', requireAuth, async (req, res) => {
  const { name, email, password } = req.body;
  const userId = req.session.user.id;
  
  try {
    let query = 'UPDATE users SET name=$1, email=$2';
    let params = [name, email];
    
    if (password && password.trim() !== '') {
      const hash = await bcrypt.hash(password, 10);
      query += ', password=$3';
      params.push(hash);
    }
    
    query += ` WHERE id=$${params.length + 1} RETURNING id, name, email, role`;
    params.push(userId);

    const r = await pool.query(query, params);
    req.session.user = r.rows[0];
    res.json({ ok: true, user: r.rows[0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// ROUTES: ADMIN DASHBOARD STATS
// ==========================================
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const totalRev = await pool.query("SELECT COALESCE(SUM(total_price), 0) as total FROM orders WHERE payment_status='paid'");
    const totalOrd = await pool.query('SELECT COUNT(*) as count FROM orders');
    const totalCust = await pool.query("SELECT COUNT(*) as count FROM users WHERE role='customer'");
    const totalProd = await pool.query('SELECT COUNT(*) as count FROM products');

    const chartData = await pool.query(`
      SELECT TO_CHAR(created_at, 'Mon') as month, COUNT(*) as orders
      FROM orders
      WHERE created_at >= NOW() - INTERVAL '6 months'
      GROUP BY month, DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at) ASC
    `);

    res.json({
      revenue: Number(totalRev.rows[0].total),
      orders: parseInt(totalOrd.rows[0].count),
      customers: parseInt(totalCust.rows[0].count),
      products: parseInt(totalProd.rows[0].count),
      chart: chartData.rows
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/customers', requireAdmin, async (req, res) => {
  const r = await pool.query("SELECT id, name, email, created_at FROM users WHERE role='customer' ORDER BY created_at DESC");
  res.json(r.rows);
});

app.get('/api/admin/orders', requireAdmin, async (req, res) => {
  const r = await pool.query(`
    SELECT o.*, u.name as customer_name 
    FROM orders o LEFT JOIN users u ON o.user_id = u.id 
    ORDER BY o.created_at DESC
  `);
  res.json(r.rows);
});

app.get('/api/admin/messages', requireAdmin, async (req, res) => {
  const r = await pool.query("SELECT * FROM messages ORDER BY created_at DESC");
  res.json(r.rows);
});

// ==========================================
// ROUTES: PRODUCTS
// ==========================================
app.get('/api/products', async (req, res) => {
  const { q, category, sort } = req.query;
  let where = [];
  let params = [];
  if (q) { params.push(`%${q}%`); where.push(`product_name ILIKE $${params.length}`); }
  if (category) { params.push(category); where.push(`category_id = $${params.length}`); }
  
  let order = 'created_at DESC';
  if (sort === 'price_asc') order = 'price ASC';
  if (sort === 'price_desc') order = 'price DESC';

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  try {
    const r = await pool.query(
      `SELECT p.*, c.category_name FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereSql} ORDER BY ${order}`,
      params
    );
    res.json({ items: r.rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/products/:id', async (req, res) => {
  const r = await pool.query('SELECT * FROM products WHERE id=$1', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(r.rows[0]);
});

app.post('/api/products', requireAdmin, upload.single('image'), async (req, res) => {
  const { category_id, product_name, description, price, stock } = req.body;
  const image_url = req.file ? `/uploads/${req.file.filename}` : '/images/products/image.jpg';
  
  try {
    const r = await pool.query(
      `INSERT INTO products (category_id, product_name, description, price, stock, image_url)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [category_id || null, product_name, description, price, stock, image_url]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/products/:id', requireAdmin, upload.single('image'), async (req, res) => {
  const { category_id, product_name, description, price, stock } = req.body;
  try {
    let imageQuery = '';
    let params = [category_id || null, product_name, description, price, stock];
    
    if (req.file) {
      imageQuery = ', image_url=$6';
      params.push(`/uploads/${req.file.filename}`);
    }
    
    params.push(req.params.id);
    const idIndex = params.length;

    const r = await pool.query(
      `UPDATE products SET category_id=$1, product_name=$2, description=$3, price=$4, stock=$5 ${imageQuery}
       WHERE id=$${idIndex} RETURNING *`,
      params
    );
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==========================================
// ROUTES: CATEGORIES
// ==========================================
app.get('/api/categories', async (req, res) => {
  const r = await pool.query('SELECT * FROM categories ORDER BY id');
  res.json(r.rows);
});

// ==========================================
// ROUTES: CART
// ==========================================
app.get('/api/cart', requireAuth, async (req, res) => {
  const userId = req.session.user.id;
  const r = await pool.query(
    `SELECT ci.id, ci.product_id, ci.quantity, ci.price, p.product_name, p.image_url
     FROM cart_items ci
     JOIN carts c ON c.id = ci.cart_id
     JOIN products p ON p.id = ci.product_id
     WHERE c.user_id=$1 ORDER BY ci.id`, [userId]
  );
  const subtotal = r.rows.reduce((s, i) => s + i.price * i.quantity, 0);
  res.json({ items: r.rows, subtotal });
});

app.post('/api/cart', requireAuth, async (req, res) => {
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
      `INSERT INTO cart_items (cart_id, product_id, quantity, price) VALUES ($1,$2,$3,$4)
       ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`,
      [cartId, product_id, quantity, p.rows[0].price]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==========================================
// ROUTES: ORDERS
// ==========================================
app.post('/api/orders', requireAuth, async (req, res) => {
  const userId = req.session.user.id;
  const { recipient_name, phone, shipping_address } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cart = await client.query(
      `SELECT ci.product_id, ci.quantity, ci.price, p.stock, p.product_name
       FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id WHERE c.user_id=$1 FOR UPDATE`, [userId]
    );
    if (!cart.rows.length) throw new Error('Cart empty');

    let total = 0;
    for (const item of cart.rows) {
      if (item.stock < item.quantity) throw new Error(`Stok kurang: ${item.product_name}`);
      total += item.price * item.quantity;
    }

    const orderNumber = 'DRV-' + Date.now();
    const order = await client.query(
      `INSERT INTO orders (user_id, order_number, total_price, shipping_address, recipient_name, phone) 
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [userId, orderNumber, total, shipping_address, recipient_name, phone]
    );

    for (const item of cart.rows) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, price) VALUES ($1,$2,$3,$4,$5)`,
        [order.rows[0].id, item.product_id, item.product_name, item.quantity, item.price]
      );
      await client.query('UPDATE products SET stock = stock - $1 WHERE id=$2', [item.quantity, item.product_id]);
    }
    await client.query('DELETE FROM cart_items WHERE cart_id = (SELECT id FROM carts WHERE user_id=$1)', [userId]);
    await client.query('COMMIT');
    res.json({ ok: true, order_number: orderNumber, total });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: e.message });
  } finally { client.release(); }
});

app.get('/api/orders/my', requireAuth, async (req, res) => {
  const r = await pool.query('SELECT * FROM orders WHERE user_id=$1 ORDER BY created_at DESC', [req.session.user.id]);
  res.json(r.rows);
});

// ==========================================
// STATIC FILES & LISTEN
// ==========================================
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../public')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

// Jalankan Auto-Seed sebelum listen
autoSeed();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🖤 DRAEVEN running on :${PORT}`));