require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../config/db');

async function seed() {
  console.log('🌱 Seeding...');

  // Admin & customers
  const adminHash = await bcrypt.hash('Admin@123', 10);
  await pool.query(
    `INSERT INTO users (name,email,password,role) VALUES ($1,$2,$3,'admin')
     ON CONFLICT (email) DO NOTHING`,
    ['DRAEVEN Admin', 'admin@draeven.com', adminHash]
  );

  const custHash = await bcrypt.hash('Customer@123', 10);
  for (let i = 1; i <= 10; i++) {
    await pool.query(
      `INSERT INTO users (name,email,password,role) VALUES ($1,$2,$3,'customer')
       ON CONFLICT (email) DO NOTHING`,
      [`Customer ${i}`, `customer${i}@draeven.com`, custHash]
    );
  }

  // Categories
  const cats = ['T-Shirts','Hoodies','Jackets','Pants','Rings','Necklaces','Bracelets','Accessories','Hats','Exclusive'];
  for (const c of cats) {
    await pool.query(
      `INSERT INTO categories (category_name, description) VALUES ($1,$2)
       ON CONFLICT (category_name) DO NOTHING`,
      [c, `DRAEVEN ${c} collection`]
    );
  }

  // Products
  const catRows = (await pool.query('SELECT id, category_name FROM categories')).rows;
  const catMap = Object.fromEntries(catRows.map(c => [c.category_name, c.id]));

  const products = [
    ['Gothic Cross T-Shirt','T-Shirts', 450000],
    ['Silver Cross Ring','Rings', 890000],
    ['Vintage Leather Jacket','Jackets', 3500000],
    ['Premium Gothic Hoodie','Hoodies', 1250000],
    ['Silver Chain Necklace','Necklaces', 1650000],
    ['Cross Pendant','Necklaces', 990000],
    ['Gothic Leather Bracelet','Bracelets', 550000],
    ['Oversized Graphic Tee','T-Shirts', 390000],
    ['Premium Cargo Pants','Pants', 980000],
    ['Luxury Silver Accessories','Accessories', 2100000],
  ];

  // MENGGUNAKAN 5 GAMBAR YANG ADA DI FOLDER KAMU
  const imageList = [
    '/images/products/image-1.jpg',
    '/images/products/image-2.jpg',
    '/images/products/image-3.jpg',
    '/images/products/image-4.jpg',
    '/images/products/image-5.jpg'
  ];

  for (let i = 0; i < 30; i++) {
    const [name, cat, price] = products[i % products.length];
    
    // Mengambil gambar secara bergantian dari daftar 5 gambar di atas
    const currentImage = imageList[i % imageList.length];
    
    await pool.query(
      `INSERT INTO products (category_id, product_name, description, price, stock, image_url, size, color)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        catMap[cat] || null,
        `${name} #${i+1}`,
        `DRAEVEN exclusive ${name.toLowerCase()} — crafted for the bold.`,
        price, 20 + (i % 30),
        currentImage,
        'S,M,L,XL', 'Black,Silver'
      ]
    );
  }

  console.log('✅ Seed complete');
  await pool.end();
}
seed().catch(e => { console.error(e); process.exit(1); });