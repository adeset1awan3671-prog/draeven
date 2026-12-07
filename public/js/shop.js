let state = { q:'', category:'', min:'', max:'', sort:'newest', page:1, inStock:false };

async function load() {
  const params = new URLSearchParams({
    q: state.q, category: state.category, min: state.min, max: state.max,
    sort: state.sort, page: state.page, limit: 12, inStock: state.inStock ? 'true' : ''
  });
  const r = await fetch('/api/products?' + params);
  const data = await r.json();
  renderGrid(data.items);
  renderPagination(data.total, data.limit);
}

function renderGrid(items) {
  document.getElementById('grid').innerHTML = items.map(p => `
    <div class="product-card">
      <img src="${p.image_url}" alt="${p.product_name}">
      <div class="info">
        <h3>${p.product_name}</h3>
        <p>${p.category_name || ''}</p>
        <p class="price">Rp ${Number(p.price).toLocaleString('id-ID')}</p>
        <p>Stok: ${p.stock}</p>
        <a class="btn" href="/product.html?id=${p.id}">View Details</a>
      </div>
    </div>`).join('');
}

// Event listeners untuk filter, search, sort, dsb. → panggil load()