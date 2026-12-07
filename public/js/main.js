async function loadSession() {
  const r = await fetch('/api/auth/me', { credentials: 'include' });
  const { user } = await r.json();
  if (user) {
    document.getElementById('loginLink').textContent = user.name;
    document.getElementById('loginLink').href = '/account.html';
  }
}

async function loadProducts() {
  const r = await fetch('/api/products?sort=newest&limit=8');
  const { items } = await r.json();
  const grid = document.getElementById('newArrivals');
  grid.innerHTML = items.map(p => `
    <a href="/product.html?id=${p.id}" class="product-card" style="text-decoration:none;color:inherit;">
      <img src="${p.image_url}" alt="${p.product_name}" loading="lazy">
      <div class="info">
        <h3>${p.product_name}</h3>
        <p class="price">Rp ${Number(p.price).toLocaleString('id-ID')}</p>
      </div>
    </a>
  `).join('');
}

loadSession();
loadProducts();