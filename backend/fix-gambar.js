require('dotenv').config();
const pool = require('./config/db');

async function fixGambar() {
  try {
    console.log('Memperbaiki gambar dengan 3 variasi yang pasti ada...');
    
    // Kita hanya pakai -1 (jaket), -3 (celana), dan -4 (hoodie)
    // (Sesuaikan angka ini dengan nama file yang muncul di web kamu tadi)
    for (let i = 1; i <= 30; i++) {
      let imgUrl = '';
      
      if (i % 3 === 0) imgUrl = '/images/products/image-1.jpg'; // Asumsi ini jaket
      else if (i % 3 === 1) imgUrl = '/images/products/image-3.jpg'; // Asumsi ini celana
      else imgUrl = '/images/products/image-4.jpg'; // Asumsi ini hoodie
      
      await pool.query('UPDATE products SET image_url = $1 WHERE id = $2', [imgUrl, i]);
    }
    
    console.log('✅ Berhasil! Cek browser kamu sekarang.');
  } catch (err) {
    console.error('Gagal:', err.message);
  } finally {
    await pool.end();
  }
}

fixGambar();