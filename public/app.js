(() => {
  'use strict';

  const STORAGE = {
    theme: 'cbd_theme',
    cart: 'cbd_cart',
    wishlist: 'cbd_wishlist',
    promo: 'cbd_promo',
    customer: 'cbd_customer',
    orders: 'cbd_orders'
  };

  const state = {
    books: [],
    category: 'all',
    standard: 'all',
    mode: 'new', // 'new' | 'used' | 'rent'
    search: '',
    maxPrice: 'all',
    minRating: 0,
    sort: 'featured',
    cart: loadJson(STORAGE.cart, []),
    wishlist: loadJson(STORAGE.wishlist, []),
    promoCode: localStorage.getItem(STORAGE.promo) || '',
    paymentMethod: 'upi',
    checkoutStep: 1,
    activeDetailBookId: null
  };

  const $ = (id) => document.getElementById(id);

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(amount) {
    return '₹' + Number(amount || 0).toLocaleString('en-IN');
  }

  function showToast(message) {
    const container = $('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 2800);
  }

  /* ---------------- Theme Management ---------------- */
  function initTheme() {
    const saved = localStorage.getItem(STORAGE.theme);
    const preferredDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (preferredDark ? 'dark' : 'light');
    applyTheme(theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE.theme, theme);
    $('themeLabel').textContent = theme === 'dark' ? 'Day' : 'Night';
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    showToast(next === 'dark' ? 'Night theme enabled' : 'Day theme enabled');
  }

  /* ---------------- Cover & QR SVG Helpers ---------------- */
  function renderBookCoverSvg(book, className = 'book-cover-svg') {
    const [c1, c2, c3] = book.coverPalette || ['#1E3A5F', '#93C5FD', '#0F172A'];
    const shortTitle = book.title.length > 34 ? book.title.slice(0, 32) + '…' : book.title;
    const words = shortTitle.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > 14) {
        if (line) lines.push(line);
        line = w;
      } else {
        line = (line + ' ' + w).trim();
      }
    }
    if (line) lines.push(line);
    const titleLines = lines.slice(0, 3);
    const catLabel = escapeHtml((book.subCategory || book.category).toUpperCase().slice(0, 20));
    const rawAuthor = book.author.length > 21 ? book.author.slice(0, 19) + '…' : book.author;
    const authorLabel = escapeHtml(rawAuthor);

    const titleTextSvg = titleLines
      .map(
        (t, idx) =>
          `<text x="20" y="${54 + idx * 17}" fill="#FFFFFF" font-family="Georgia, serif" font-size="13" font-weight="700">${escapeHtml(t)}</text>`
      )
      .join('');

    return `
      <svg class="${className}" viewBox="0 0 140 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(book.title)} cover">
        <defs>
          <linearGradient id="g-${escapeHtml(book.id)}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c3}"/>
          </linearGradient>
        </defs>
        <rect width="140" height="196" rx="6" fill="url(#g-${escapeHtml(book.id)})"/>
        <rect x="0" y="0" width="11" height="196" fill="rgba(0,0,0,0.28)"/>
        <circle cx="116" cy="156" r="34" fill="${c2}" opacity="0.22"/>
        <rect x="18" y="16" width="106" height="16" rx="4" fill="rgba(255,255,255,0.16)"/>
        <text x="23" y="27" fill="${c2}" font-family="Inter, sans-serif" font-size="7.5" font-weight="700">${catLabel}</text>
        ${titleTextSvg}
        <line x1="20" y1="126" x2="120" y2="126" stroke="${c2}" stroke-opacity="0.55" stroke-width="1"/>
        <text x="20" y="144" fill="rgba(255,255,255,0.88)" font-family="Inter, sans-serif" font-size="9">${authorLabel}</text>
        <text x="20" y="180" fill="${c2}" font-family="Inter, sans-serif" font-size="7.5" font-weight="700">COLLEGE BOOK DEPOT</text>
      </svg>
    `;
  }

  function renderUpiQrSvg(amount) {
    // Deterministic decorative QR matrix visual for demo payment display
    const size = 15;
    const cells = [];
    const seed = Number(amount) || 499;
    const isFinder = (r, c) =>
      (r < 5 && c < 5) || (r < 5 && c >= size - 5) || (r >= size - 5 && c < 5);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let filled = false;
        if (isFinder(r, c)) {
          const lr = r >= size - 5 ? r - (size - 5) : r;
          const lc = c >= size - 5 ? c - (size - 5) : c;
          filled = lr === 0 || lr === 4 || lc === 0 || lc === 4 || (lr === 2 && lc === 2);
        } else {
          filled = ((r * 31 + c * 17 + seed) % 7) < 3;
        }
        if (filled) {
          cells.push(`<rect x="${c * 7 + 7}" y="${r * 7 + 7}" width="6" height="6" fill="#0F172A"/>`);
        }
      }
    }
    return `<svg width="119" height="119" viewBox="0 0 119 119" xmlns="http://www.w3.org/2000/svg"><rect width="119" height="119" fill="#FFF"/>${cells.join('')}</svg>`;
  }

  /* ---------------- Pricing & Filtering ---------------- */
  function getBookPriceForMode(book, mode = state.mode) {
    if (mode === 'used') return book.usedPrice;
    if (mode === 'rent') return book.rentPrice;
    return book.price;
  }

  function getFilteredBooks() {
    const query = state.search.trim().toLowerCase();
    const maxP = state.maxPrice === 'all' ? Infinity : Number(state.maxPrice);
    const minR = Number(state.minRating) || 0;

    const list = state.books.filter((book) => {
      if (state.category !== 'all' && book.category !== state.category) return false;
      if ((state.category === 'all' || state.category === 'school') && state.standard !== 'all') {
        if (book.standard !== state.standard) return false;
      }
      const price = getBookPriceForMode(book);
      if (price > maxP) return false;
      if (book.rating < minR) return false;
      if (query) {
        const hay = [
          book.title,
          book.author,
          book.category,
          book.subCategory,
          book.board,
          book.isbn,
          book.standard ? `class ${book.standard}` : ''
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    switch (state.sort) {
      case 'price-asc':
        list.sort((a, b) => getBookPriceForMode(a) - getBookPriceForMode(b));
        break;
      case 'price-desc':
        list.sort((a, b) => getBookPriceForMode(b) - getBookPriceForMode(a));
        break;
      case 'rating':
        list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case 'discount':
        list.sort(
          (a, b) =>
            (b.mrp - getBookPriceForMode(b)) / b.mrp -
            (a.mrp - getBookPriceForMode(a)) / a.mrp
        );
        break;
      default:
        break;
    }
    return list;
  }

  function renderCatalog() {
    const books = getFilteredBooks();
    const grid = $('booksGrid');
    const empty = $('emptyState');
    const showStdStrip = state.category === 'all' || state.category === 'school';
    $('standardStrip').classList.toggle('hidden', !showStdStrip);

    const hasActiveFilters =
      state.category !== 'all' ||
      state.standard !== 'all' ||
      state.search.trim() !== '' ||
      state.maxPrice !== 'all' ||
      Number(state.minRating) > 0 ||
      state.mode !== 'new';
    $('resetFiltersBtn').classList.toggle('hidden', !hasActiveFilters);

    $('resultsCount').textContent = `Showing ${books.length} ${books.length === 1 ? 'book' : 'books'}`;

    if (books.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    grid.innerHTML = books
      .map((book) => {
        const price = getBookPriceForMode(book);
        const savePct = Math.max(0, Math.round(((book.mrp - price) / book.mrp) * 100));
        const inWish = state.wishlist.includes(book.id);
        const modeLabel =
          state.mode === 'used' ? 'Pre-Owned' : state.mode === 'rent' ? 'Semester Rent' : 'New';
        const cartMatch = state.cart.find(
          (c) => c.bookId === book.id && c.condition === state.mode
        );

        const actionHtml = cartMatch
          ? `<div class="qty-inline">
               <button type="button" data-card-dec="${book.id}" aria-label="Decrease quantity">−</button>
               <span>${cartMatch.qty} in cart</span>
               <button type="button" data-card-inc="${book.id}" aria-label="Increase quantity">+</button>
             </div>`
          : `<button type="button" class="btn btn-primary btn-sm" data-add-cart="${book.id}">Add to Cart</button>`;

        return `
          <article class="book-card" data-book-id="${escapeHtml(book.id)}">
            <div class="book-cover-wrap" data-open-detail="${escapeHtml(book.id)}">
              ${book.badge ? `<span class="book-badge">${escapeHtml(book.badge)}</span>` : ''}
              <button type="button" class="wish-btn ${inWish ? 'active' : ''}" data-toggle-wish="${escapeHtml(book.id)}" aria-label="Toggle wishlist">
                ${inWish ? '&#9829;' : '&#9825;'}
              </button>
              ${renderBookCoverSvg(book)}
            </div>
            <div class="book-body">
              <div class="book-meta-tag">${escapeHtml(book.subCategory)} &middot; ${modeLabel}</div>
              <h3 class="book-title" data-open-detail="${escapeHtml(book.id)}">${escapeHtml(book.title)}</h3>
              <div class="book-author">by ${escapeHtml(book.author)}</div>
              <div class="book-rating">
                <span class="stars">&#9733; ${book.rating.toFixed(1)}</span>
                <span class="muted">(${book.reviewCount.toLocaleString()})</span>
              </div>
              <div class="book-price-row">
                <span class="price-main">${formatINR(price)}</span>
                <span class="price-mrp">${formatINR(book.mrp)}</span>
                <span class="price-save">${savePct}% off</span>
              </div>
              <div class="book-actions">
                ${actionHtml}
                <button type="button" class="btn btn-secondary btn-sm" data-open-detail="${escapeHtml(book.id)}">Details</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* ---------------- Search Autocomplete ---------------- */
  function renderSearchSuggestions() {
    const q = state.search.trim().toLowerCase();
    const box = $('searchSuggestions');
    $('clearSearchBtn').classList.toggle('hidden', !q);

    if (q.length < 2) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const matches = state.books
      .filter((b) =>
        [b.title, b.author, b.subCategory, b.isbn, b.board].join(' ').toLowerCase().includes(q)
      )
      .slice(0, 6);

    if (matches.length === 0) {
      box.innerHTML = `<div class="suggestion-item"><span class="muted">No instant matches for "${escapeHtml(state.search)}"</span></div>`;
      box.classList.remove('hidden');
      return;
    }

    box.innerHTML = matches
      .map(
        (b) => `
        <button type="button" class="suggestion-item" data-suggest-id="${escapeHtml(b.id)}">
          <div>
            <strong>${escapeHtml(b.title)}</strong>
            <div class="suggestion-meta">${escapeHtml(b.author)} &middot; ${escapeHtml(b.subCategory)}</div>
          </div>
          <strong>${formatINR(b.price)}</strong>
        </button>`
      )
      .join('');
    box.classList.remove('hidden');
  }

  /* ---------------- Cart & Promo Calculations ---------------- */
  function calculatePricing(paymentMethod = state.paymentMethod) {
    let subtotal = 0;
    let totalItems = 0;

    const detailedItems = state.cart
      .map((entry) => {
        const book = state.books.find((b) => b.id === entry.bookId);
        if (!book) return null;
        const unitPrice = getBookPriceForMode(book, entry.condition);
        const lineTotal = unitPrice * entry.qty;
        subtotal += lineTotal;
        totalItems += entry.qty;
        return { ...entry, book, unitPrice, lineTotal };
      })
      .filter(Boolean);

    const code = state.promoCode.trim().toUpperCase();
    let discount = 0;
    let promoMessage = '';
    if (code === 'STUDENT10') {
      discount = Math.round(subtotal * 0.1);
      promoMessage = 'STUDENT10 applied (10% student discount)';
    } else if (code === 'BUNDLE12') {
      discount = Math.round(subtotal * 0.12);
      promoMessage = 'BUNDLE12 applied (12% class bundle discount)';
    } else if (code === 'DEPOT15') {
      if (subtotal >= 1000) {
        discount = Math.round(subtotal * 0.15);
        promoMessage = 'DEPOT15 applied (15% off orders ₹1,000+)';
      } else if (subtotal > 0) {
        promoMessage = 'Add ₹' + (1000 - subtotal) + ' more to unlock DEPOT15';
      }
    } else if (code === 'WELCOME50') {
      if (subtotal >= 400) {
        discount = 50;
        promoMessage = 'WELCOME50 applied (₹50 off)';
      } else if (subtotal > 0) {
        promoMessage = 'Add ₹' + (400 - subtotal) + ' more to unlock WELCOME50';
      }
    } else if (code) {
      promoMessage = 'Invalid code. Try STUDENT10, DEPOT15, or WELCOME50.';
    }

    const discounted = Math.max(0, subtotal - discount);
    const deliveryFee = discounted === 0 || discounted >= 499 ? 0 : 49;
    const codFee = paymentMethod === 'cod' && discounted > 0 ? 25 : 0;
    const total = discounted + deliveryFee + codFee;

    return {
      detailedItems,
      totalItems,
      subtotal,
      discount,
      discounted,
      deliveryFee,
      codFee,
      total,
      promoMessage,
      promoValid: discount > 0
    };
  }

  function addToCart(bookId, condition = state.mode, format = null, qty = 1) {
    const book = state.books.find((b) => b.id === bookId);
    if (!book) return;
    const chosenFormat = format || (book.formats && book.formats[0]) || 'Paperback';
    const existing = state.cart.find(
      (item) => item.bookId === bookId && item.condition === condition && item.format === chosenFormat
    );
    if (existing) {
      existing.qty = Math.min(20, existing.qty + qty);
    } else {
      state.cart.push({ bookId, condition, format: chosenFormat, qty });
    }
    saveJson(STORAGE.cart, state.cart);
    renderCart();
    renderCatalog();
    showToast(`Added "${book.title.slice(0, 28)}..." to cart`);
  }

  function updateCartQty(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart.splice(index, 1);
    } else {
      item.qty = Math.min(20, item.qty);
    }
    saveJson(STORAGE.cart, state.cart);
    renderCart();
    renderCatalog();
  }

  function renderCart() {
    const pricing = calculatePricing('upi');
    $('cartCount').textContent = pricing.totalItems;
    $('cartHeaderCount').textContent = `(${pricing.totalItems})`;
    $('wishlistCount').textContent = state.wishlist.length;

    // Shipping meter
    const freeGoal = 499;
    const pct = Math.min(100, Math.round((pricing.discounted / freeGoal) * 100));
    $('shippingProgressFill').style.width = pct + '%';
    if (pricing.discounted >= freeGoal) {
      $('shippingMeterText').innerHTML = '<strong>Awesome!</strong> You unlocked <strong>FREE delivery</strong>.';
    } else {
      const rem = freeGoal - pricing.discounted;
      $('shippingMeterText').innerHTML = `Add <strong>${formatINR(rem)}</strong> more for <strong>FREE delivery</strong>`;
    }

    const container = $('cartItemsContainer');
    const footer = $('cartFooter');

    if (pricing.detailedItems.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">&#128722;</div>
          <h4>Your book cart is empty</h4>
          <p class="muted">Explore 0-12 standards, university textbooks, history, novels, or sacred texts.</p>
        </div>
      `;
      footer.classList.add('hidden');
      return;
    }

    footer.classList.remove('hidden');
    container.innerHTML = pricing.detailedItems
      .map((item, idx) => {
        const condLabel =
          item.condition === 'used' ? 'Used Copy' : item.condition === 'rent' ? 'Semester Rent' : 'New Copy';
        return `
          <div class="cart-item">
            <div class="cart-item-thumb">${renderBookCoverSvg(item.book, 'cart-item-thumb')}</div>
            <div class="cart-item-info">
              <div class="cart-item-title">${escapeHtml(item.book.title)}</div>
              <div class="cart-item-meta">${escapeHtml(item.format)} &middot; ${condLabel} &middot; ${formatINR(item.unitPrice)} each</div>
              <div class="cart-item-controls">
                <div class="qty-box">
                  <button type="button" data-cart-dec="${idx}" aria-label="Decrease">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-cart-inc="${idx}" aria-label="Increase">+</button>
                </div>
                <strong>${formatINR(item.lineTotal)}</strong>
                <button type="button" class="link-btn" data-cart-del="${idx}">Remove</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    $('promoInput').value = state.promoCode;
    const promoEl = $('promoStatus');
    if (pricing.promoMessage) {
      promoEl.textContent = pricing.promoMessage;
      promoEl.classList.remove('hidden');
      promoEl.classList.toggle('error', !pricing.promoValid);
    } else {
      promoEl.classList.add('hidden');
    }

    $('cartSummaryRows').innerHTML = `
      <div class="summary-row"><span>Subtotal</span><span>${formatINR(pricing.subtotal)}</span></div>
      ${pricing.discount > 0 ? `<div class="summary-row" style="color:var(--success)"><span>Promo (${escapeHtml(state.promoCode.toUpperCase())})</span><span>−${formatINR(pricing.discount)}</span></div>` : ''}
      <div class="summary-row"><span>Delivery</span><span>${pricing.deliveryFee === 0 ? 'FREE' : formatINR(pricing.deliveryFee)}</span></div>
      <div class="summary-row total"><span>Total Payable</span><span>${formatINR(pricing.total)}</span></div>
    `;
  }

  /* ---------------- Wishlist ---------------- */
  function toggleWishlist(bookId) {
    const idx = state.wishlist.indexOf(bookId);
    if (idx >= 0) {
      state.wishlist.splice(idx, 1);
      showToast('Removed from wishlist');
    } else {
      state.wishlist.push(bookId);
      showToast('Saved to wishlist');
    }
    saveJson(STORAGE.wishlist, state.wishlist);
    renderCatalog();
    renderCart();
    renderWishlist();
  }

  function renderWishlist() {
    const container = $('wishlistItemsContainer');
    const items = state.books.filter((b) => state.wishlist.includes(b.id));
    if (items.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">&#9825;</div><h4>No saved books yet</h4><p class="muted">Tap the heart icon on any book to save it here.</p></div>`;
      return;
    }
    container.innerHTML = items
      .map(
        (b) => `
        <div class="cart-item">
          <div class="cart-item-thumb">${renderBookCoverSvg(b, 'cart-item-thumb')}</div>
          <div class="cart-item-info">
            <div class="cart-item-title">${escapeHtml(b.title)}</div>
            <div class="cart-item-meta">${escapeHtml(b.author)} &middot; ${formatINR(b.price)}</div>
            <div class="cart-item-controls">
              <button type="button" class="btn btn-primary btn-sm" data-wish-move="${escapeHtml(b.id)}">Move to Cart</button>
              <button type="button" class="link-btn" data-toggle-wish="${escapeHtml(b.id)}">Remove</button>
            </div>
          </div>
        </div>`
      )
      .join('');
  }

  /* ---------------- Book Detail & Look Inside Modal ---------------- */
  function openBookDetail(bookId) {
    const book = state.books.find((b) => b.id === bookId);
    if (!book) return;
    state.activeDetailBookId = bookId;
    let selectedCond = state.mode;
    let selectedFormat = (book.formats && book.formats[0]) || 'Paperback';

    const renderDetail = () => {
      const price = getBookPriceForMode(book, selectedCond);
      const reviews = book.userReviews || [];
      $('bookDetailContent').innerHTML = `
        <div class="detail-grid">
          <div class="detail-cover-box">
            ${renderBookCoverSvg(book, 'detail-cover-svg')}
          </div>
          <div>
            <div class="book-meta-tag">${escapeHtml(book.subCategory)} &middot; ${escapeHtml(book.board)}</div>
            <h2 id="detailTitle" style="margin:4px 0">${escapeHtml(book.title)}</h2>
            <p class="muted" style="margin:0 0 8px">by <strong>${escapeHtml(book.author)}</strong> &middot; &#9733; ${book.rating.toFixed(1)} (${book.reviewCount} reviews)</p>
            <div class="book-price-row">
              <span class="price-main" style="font-size:1.45rem">${formatINR(price)}</span>
              <span class="price-mrp">${formatINR(book.mrp)}</span>
              <span class="price-save">In Stock (${book.stock} left)</span>
            </div>
            <p>${escapeHtml(book.description)}</p>

            <div>
              <strong style="font-size:0.82rem">Purchase Option:</strong>
              <div class="option-pills" id="detailCondPills">
                <button type="button" class="opt-pill ${selectedCond === 'new' ? 'active' : ''}" data-d-cond="new">New (${formatINR(book.price)})</button>
                <button type="button" class="opt-pill ${selectedCond === 'used' ? 'active' : ''}" data-d-cond="used">Used (${formatINR(book.usedPrice)})</button>
                <button type="button" class="opt-pill ${selectedCond === 'rent' ? 'active' : ''}" data-d-cond="rent">Rent (${formatINR(book.rentPrice)})</button>
              </div>
            </div>

            <div>
              <strong style="font-size:0.82rem">Format:</strong>
              <div class="option-pills" id="detailFormatPills">
                ${book.formats
                  .map(
                    (f) => `<button type="button" class="opt-pill ${selectedFormat === f ? 'active' : ''}" data-d-fmt="${escapeHtml(f)}">${escapeHtml(f)}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="button" class="btn btn-primary" id="detailAddCartBtn">Add to Cart &mdash; ${formatINR(price)}</button>
              <button type="button" class="btn btn-secondary" id="toggleLookInsideBtn">&#128214; Look Inside (Sample)</button>
            </div>

            <div class="excerpt-box hidden" id="lookInsideBox">
              <strong>Sample Excerpt:</strong><br/>
              ${escapeHtml(book.sampleExcerpt)}
            </div>

            <div class="detail-specs">
              <div><strong>ISBN:</strong> ${escapeHtml(book.isbn)}</div>
              <div><strong>Publisher:</strong> ${escapeHtml(book.publisher)}</div>
              <div><strong>Edition:</strong> ${escapeHtml(book.edition)}</div>
              <div><strong>Pages:</strong> ${book.pages}</div>
              <div><strong>Language:</strong> ${escapeHtml(book.language)}</div>
            </div>
          </div>
        </div>

        <div class="reviews-section">
          <h4>Reader Reviews</h4>
          <form id="reviewForm" class="form-grid" style="margin-bottom:14px">
            <label class="field">
              <span>Your Name *</span>
              <input type="text" id="revName" placeholder="Priya Nair" required />
            </label>
            <label class="field">
              <span>Rating</span>
              <select id="revRating">
                <option value="5">5 &#9733; - Excellent</option>
                <option value="4">4 &#9733; - Very Good</option>
                <option value="3">3 &#9733; - Good</option>
                <option value="2">2 &#9733; - Fair</option>
                <option value="1">1 &#9733; - Poor</option>
              </select>
            </label>
            <label class="field field-full">
              <span>Your Review *</span>
              <input type="text" id="revComment" placeholder="Helpful for exam preparation..." required />
            </label>
            <div class="field-full">
              <button type="submit" class="btn btn-secondary btn-sm">Post Review</button>
            </div>
          </form>
          ${
            reviews.length === 0
              ? '<p class="muted" style="font-size:0.85rem">No user reviews posted yet. Be the first to review!</p>'
              : reviews
                  .map(
                    (r) => `<div class="review-item">
                      <strong>${escapeHtml(r.reviewerName)}</strong> &middot; <span class="stars">${'&#9733;'.repeat(r.rating)}</span>
                      <div>${escapeHtml(r.comment)}</div>
                    </div>`
                  )
                  .join('')
          }
        </div>
      `;

      $('detailCondPills').querySelectorAll('[data-d-cond]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedCond = btn.dataset.dCond;
          renderDetail();
        });
      });
      $('detailFormatPills').querySelectorAll('[data-d-fmt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedFormat = btn.dataset.dFmt;
          renderDetail();
        });
      });
      $('detailAddCartBtn').addEventListener('click', () => {
        addToCart(book.id, selectedCond, selectedFormat, 1);
      });
      $('toggleLookInsideBtn').addEventListener('click', () => {
        $('lookInsideBox').classList.toggle('hidden');
      });
      $('reviewForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const reviewerName = $('revName').value.trim();
        const rating = Number($('revRating').value);
        const comment = $('revComment').value.trim();
        if (!reviewerName || !comment) return;
        try {
          const res = await fetch('/api/reviews', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookId: book.id, reviewerName, rating, comment })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not save review');
          book.userReviews = [data.review, ...(book.userReviews || [])];
          book.reviewCount += 1;
          showToast('Thank you! Review posted.');
          renderDetail();
          renderCatalog();
        } catch (err) {
          showToast(err.message);
        }
      });
    };

    renderDetail();
    openModal('bookDetailModal');
  }

  /* ---------------- Checkout & Payment Show ---------------- */
  function openCheckout() {
    if (state.cart.length === 0) {
      showToast('Your cart is empty!');
      return;
    }
    closeAllOverlays();
    const savedCust = loadJson(STORAGE.customer, {});
    if (savedCust.name) $('custName').value = savedCust.name;
    if (savedCust.phone) $('custPhone').value = savedCust.phone;
    if (savedCust.email) $('custEmail').value = savedCust.email;
    if (savedCust.pincode) $('custPincode').value = savedCust.pincode;
    if (savedCust.address) $('custAddress').value = savedCust.address;
    if (savedCust.city) $('custCity').value = savedCust.city;
    if (savedCust.state) $('custState').value = savedCust.state;

    setCheckoutStep(1);
    renderCheckoutSummary();
    openModal('checkoutModal');
  }

  function setCheckoutStep(step) {
    state.checkoutStep = step;
    $('checkoutStep1').classList.toggle('hidden', step !== 1);
    $('checkoutStep2').classList.toggle('hidden', step !== 2);
    $('checkoutBody').classList.toggle('hidden', step === 3);
    $('checkoutReceiptView').classList.toggle('hidden', step !== 3);

    $('stepPill1').className = 'step-pill ' + (step === 1 ? 'active' : step > 1 ? 'done' : '');
    $('stepPill2').className = 'step-pill ' + (step === 2 ? 'active' : step > 2 ? 'done' : '');
    $('stepPill3').className = 'step-pill ' + (step === 3 ? 'active' : '');
  }

  function renderCheckoutSummary() {
    const pricing = calculatePricing(state.paymentMethod);
    $('checkoutItemsMini').innerHTML = pricing.detailedItems
      .map(
        (i) => `<div class="mini-item">
          <span>${escapeHtml(i.book.title)} &times; ${i.qty}</span>
          <strong>${formatINR(i.lineTotal)}</strong>
        </div>`
      )
      .join('');

    $('checkoutTotals').innerHTML = `
      <div class="summary-row"><span>Books Subtotal</span><span>${formatINR(pricing.subtotal)}</span></div>
      ${pricing.discount > 0 ? `<div class="summary-row" style="color:var(--success)"><span>Student / Promo Discount</span><span>−${formatINR(pricing.discount)}</span></div>` : ''}
      <div class="summary-row"><span>Delivery Fee</span><span>${pricing.deliveryFee === 0 ? 'FREE' : formatINR(pricing.deliveryFee)}</span></div>
      ${pricing.codFee > 0 ? `<div class="summary-row"><span>COD Handling Fee</span><span>${formatINR(pricing.codFee)}</span></div>` : ''}
      <div class="summary-row"><span class="muted">Est. GST (included)</span><span class="muted">${formatINR(Math.round(pricing.discounted * 0.05))}</span></div>
      <div class="summary-row total"><span>Amount to Pay</span><span>${formatINR(pricing.total)}</span></div>
    `;

    $('payBtnAmount').textContent = formatINR(pricing.total);
    $('upiQrSvg').innerHTML = renderUpiQrSvg(pricing.total);
  }

  function selectPaymentMethod(method) {
    state.paymentMethod = method;
    document.querySelectorAll('.pay-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pay === method);
    });
    document.querySelectorAll('.pay-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `payPanel-${method}`);
    });
    $('step2Error').classList.add('hidden');
    renderCheckoutSummary();
  }

  async function submitOrder() {
    const errBox = $('step2Error');
    errBox.classList.add('hidden');

    let paymentDetails = '';
    if (state.paymentMethod === 'upi') {
      const vpa = $('upiIdInput').value.trim();
      if (!vpa || !vpa.includes('@')) {
        errBox.textContent = 'Please enter a valid UPI ID (e.g., name@okaxis) or scan the QR.';
        errBox.classList.remove('hidden');
        return;
      }
      paymentDetails = `UPI (${vpa})`;
    } else if (state.paymentMethod === 'card') {
      const digits = $('cardNumberInput').value.replace(/\D/g, '');
      const holder = $('cardHolderInput').value.trim();
      const exp = $('cardExpiryInput').value.trim();
      const cvv = $('cardCvvInput').value.trim();
      if (digits.length < 12 || !holder || !/^\d{2}\/\d{2}$/.test(exp) || cvv.length < 3) {
        errBox.textContent = 'Please enter valid card number (12-16 digits), name, MM/YY expiry, and CVV.';
        errBox.classList.remove('hidden');
        return;
      }
      paymentDetails = `Card ending in ${digits.slice(-4)}`;
    } else if (state.paymentMethod === 'netbanking') {
      paymentDetails = `Net Banking (${$('bankSelect').value})`;
    } else if (state.paymentMethod === 'wallet') {
      const checked = document.querySelector('input[name="walletChoice"]:checked');
      paymentDetails = checked ? checked.value : 'Digital Wallet';
    } else {
      paymentDetails = 'Cash on Delivery';
    }

    const pricing = calculatePricing(state.paymentMethod);
    const customer = {
      name: $('custName').value.trim(),
      phone: $('custPhone').value.trim(),
      email: $('custEmail').value.trim(),
      pincode: $('custPincode').value.trim(),
      address: $('custAddress').value.trim(),
      city: $('custCity').value.trim(),
      state: $('custState').value.trim()
    };
    saveJson(STORAGE.customer, customer);

    const payload = {
      customer,
      items: pricing.detailedItems.map((i) => ({
        bookId: i.bookId,
        title: i.book.title,
        author: i.book.author,
        format: i.format,
        condition: i.condition,
        qty: i.qty,
        unitPrice: i.unitPrice
      })),
      paymentMethod: state.paymentMethod,
      paymentDetails,
      promoCode: state.promoCode,
      pricing: { total: pricing.total }
    };

    const payBtn = $('placeOrderBtn');
    payBtn.disabled = true;
    payBtn.textContent = 'Processing Payment...';

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed');

      const order = data.order;
      const localOrders = loadJson(STORAGE.orders, []);
      localOrders.unshift(order);
      saveJson(STORAGE.orders, localOrders.slice(0, 30));

      state.cart = [];
      saveJson(STORAGE.cart, []);
      renderCart();
      renderCatalog();
      renderReceipt(order);
      setCheckoutStep(3);
      showToast('Order placed successfully!');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      payBtn.disabled = false;
      payBtn.innerHTML = `Confirm &amp; Pay <span id="payBtnAmount">${formatINR(pricing.total)}</span>`;
    }
  }

  function renderReceipt(order) {
    $('checkoutReceiptView').innerHTML = `
      <div style="font-size:2.6rem;color:var(--success)">&#10004;</div>
      <h2 style="margin:4px 0">Order Confirmed!</h2>
      <p class="muted">Thank you, <strong>${escapeHtml(order.customer.name)}</strong>. Your books are being packed.</p>
      <div class="receipt-card">
        <div class="order-card-head">
          <div><strong>Order ID:</strong> ${escapeHtml(order.orderId)}</div>
          <span class="status-pill">${escapeHtml(order.status)}</span>
        </div>
        <p style="margin:6px 0;font-size:0.86rem">
          <strong>Payment:</strong> ${escapeHtml(order.paymentSummary)} &middot;
          <strong>Delivery:</strong> ${escapeHtml(order.estimatedDelivery)}
        </p>
        <p style="margin:6px 0 12px;font-size:0.86rem">
          <strong>Ship To:</strong> ${escapeHtml(order.customer.address)}, ${escapeHtml(order.customer.city)} ${escapeHtml(order.customer.pincode)}
        </p>
        <div style="border-top:1px solid var(--border);padding-top:10px;display:grid;gap:6px;font-size:0.86rem">
          ${order.items
            .map(
              (item) => `<div class="summary-row"><span>${escapeHtml(item.title)} (${escapeHtml(item.condition)}) &times; ${item.qty}</span><strong>${formatINR(item.lineTotal)}</strong></div>`
            )
            .join('')}
        </div>
        <div style="border-top:1px solid var(--border);margin-top:10px;padding-top:10px;display:grid;gap:4px;font-size:0.88rem">
          <div class="summary-row"><span>Subtotal</span><span>${formatINR(order.pricing.subtotal)}</span></div>
          ${order.pricing.discount > 0 ? `<div class="summary-row" style="color:var(--success)"><span>Discount</span><span>−${formatINR(order.pricing.discount)}</span></div>` : ''}
          <div class="summary-row"><span>Delivery</span><span>${order.pricing.deliveryFee === 0 ? 'FREE' : formatINR(order.pricing.deliveryFee)}</span></div>
          ${order.pricing.codFee > 0 ? `<div class="summary-row"><span>COD Fee</span><span>${formatINR(order.pricing.codFee)}</span></div>` : ''}
          <div class="summary-row total"><span>Total Paid / Due</span><span>${formatINR(order.pricing.total)}</span></div>
        </div>
      </div>
      <div style="margin-top:18px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap" class="no-print">
        <button type="button" class="btn btn-secondary" onclick="window.print()">&#128424; Print / Save Invoice</button>
        <button type="button" class="btn btn-primary" id="receiptDoneBtn">Continue Shopping</button>
      </div>
    `;
    $('receiptDoneBtn').addEventListener('click', closeAllOverlays);
  }

  /* ---------------- Class / Semester Bundle Builder ---------------- */
  function renderBundleModal() {
    const key = $('bundleSelect').value;
    let bundleBooks = [];
    if (key === 'university-cs') {
      bundleBooks = state.books.filter((b) => b.id === 'uni-001' || b.id === 'uni-002' || b.id === 'uni-005');
    } else if (key === 'university-commerce') {
      bundleBooks = state.books.filter((b) => b.id === 'uni-004' || b.id === 'uni-007' || b.id === 'ref-002');
    } else {
      bundleBooks = state.books.filter((b) => b.standard === key);
    }

    const listEl = $('bundleList');
    const footerEl = $('bundleFooter');

    if (bundleBooks.length === 0) {
      listEl.innerHTML = '<p class="muted">No books mapped for this selection yet.</p>';
      footerEl.innerHTML = '';
      return;
    }

    listEl.innerHTML = bundleBooks
      .map(
        (b) => `
        <label class="bundle-row">
          <div style="display:flex;align-items:center;gap:10px">
            <input type="checkbox" class="bundle-check" value="${escapeHtml(b.id)}" checked />
            <div>
              <strong>${escapeHtml(b.title)}</strong>
              <div class="muted" style="font-size:0.78rem">${escapeHtml(b.author)} &middot; ${escapeHtml(b.board)}</div>
            </div>
          </div>
          <strong>${formatINR(b.price)}</strong>
        </label>`
      )
      .join('');

    const updateTotals = () => {
      const checkedIds = Array.from(listEl.querySelectorAll('.bundle-check:checked')).map((el) => el.value);
      const selected = bundleBooks.filter((b) => checkedIds.includes(b.id));
      const raw = selected.reduce((s, b) => s + b.price, 0);
      const bundlePrice = Math.round(raw * 0.88);

      footerEl.innerHTML = `
        <div>
          <span class="muted">${selected.length} books selected &middot; Regular ${formatINR(raw)}</span><br/>
          <strong style="font-size:1.1rem;color:var(--success)">Bundle Price (12% Off): ${formatINR(bundlePrice)}</strong>
        </div>
        <button type="button" class="btn btn-primary" id="addBundleToCartBtn" ${selected.length === 0 ? 'disabled' : ''}>
          Add Pack to Cart
        </button>
      `;

      $('addBundleToCartBtn')?.addEventListener('click', () => {
        selected.forEach((b) => addToCart(b.id, 'new', b.formats[0], 1));
        state.promoCode = 'BUNDLE12';
        localStorage.setItem(STORAGE.promo, 'BUNDLE12');
        renderCart();
        closeAllOverlays();
        openDrawer('cartDrawer');
        showToast('Class Pack added with 12% BUNDLE12 discount!');
      });
    };

    listEl.querySelectorAll('.bundle-check').forEach((cb) => cb.addEventListener('change', updateTotals));
    updateTotals();
  }

  /* ---------------- Orders Modal ---------------- */
  async function openOrdersModal() {
    openModal('ordersModal');
    const container = $('ordersListContainer');
    container.innerHTML = '<p class="muted">Loading your orders...</p>';

    try {
      const res = await fetch('/api/orders');
      const data = await res.json();
      const orders = data.orders && data.orders.length ? data.orders : loadJson(STORAGE.orders, []);
      if (orders.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">&#128230;</div><h4>No orders placed yet</h4><p class="muted">Completed orders and printable invoices will appear here.</p></div>`;
        return;
      }

      container.innerHTML = orders
        .map(
          (o) => `
          <div class="order-card">
            <div class="order-card-head">
              <div>
                <strong>${escapeHtml(o.orderId)}</strong>
                <div class="muted" style="font-size:0.78rem">${new Date(o.createdAt).toLocaleString()}</div>
              </div>
              <span class="status-pill">${escapeHtml(o.status)}</span>
            </div>
            <div style="font-size:0.84rem;margin-bottom:8px">
              ${o.items.map((i) => `${escapeHtml(i.title)} (&times;${i.qty})`).join(', ')}
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.86rem">
              <span class="muted">Payment: ${escapeHtml(o.paymentSummary || o.paymentMethod)}</span>
              <strong>Total: ${formatINR(o.pricing.total)}</strong>
            </div>
          </div>`
        )
        .join('');
    } catch {
      container.innerHTML = '<p class="muted">Could not load orders right now.</p>';
    }
  }

  /* ---------------- Overlay Helpers ---------------- */
  function openDrawer(id) {
    closeAllOverlays();
    $('backdrop').classList.remove('hidden');
    $(id).classList.remove('hidden');
  }

  function openModal(id) {
    closeAllOverlays();
    $('backdrop').classList.remove('hidden');
    $(id).classList.remove('hidden');
  }

  function closeAllOverlays() {
    $('backdrop').classList.add('hidden');
    document.querySelectorAll('.drawer, .modal').forEach((el) => el.classList.add('hidden'));
  }

  /* ---------------- Event Wiring ---------------- */
  function bindEvents() {
    $('closePromoBtn').addEventListener('click', () => $('promoBar').classList.add('hidden'));
    document.querySelectorAll('[data-promo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.promoCode = btn.dataset.promo;
        localStorage.setItem(STORAGE.promo, state.promoCode);
        renderCart();
        showToast(`Promo code ${state.promoCode} applied!`);
      });
    });

    $('themeToggleBtn').addEventListener('click', toggleTheme);

    // Search
    $('searchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderSearchSuggestions();
      renderCatalog();
    });
    $('clearSearchBtn').addEventListener('click', () => {
      state.search = '';
      $('searchInput').value = '';
      renderSearchSuggestions();
      renderCatalog();
    });
    $('searchSuggestions').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-suggest-id]');
      if (!btn) return;
      $('searchSuggestions').classList.add('hidden');
      openBookDetail(btn.dataset.suggestId);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) {
        $('searchSuggestions').classList.add('hidden');
      }
    });

    // Category tabs & tiles
    const setCategory = (cat) => {
      state.category = cat;
      if (cat !== 'school' && cat !== 'all') state.standard = 'all';
      document.querySelectorAll('#categoryTabs .tab-btn').forEach((b) => {
        const active = b.dataset.cat === cat;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderCatalog();
    };

    document.querySelectorAll('#categoryTabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => setCategory(btn.dataset.cat));
    });
    document.querySelectorAll('.cat-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        setCategory(tile.dataset.cat);
        $('catalog').scrollIntoView({ behavior: 'smooth' });
      });
    });
    document.querySelectorAll('[data-footer-cat]').forEach((link) => {
      link.addEventListener('click', () => setCategory(link.dataset.footerCat));
    });

    // Standard pills
    document.querySelectorAll('#standardPills .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.standard = btn.dataset.std;
        document.querySelectorAll('#standardPills .pill-btn').forEach((p) => p.classList.toggle('active', p === btn));
        renderCatalog();
      });
    });

    // Mode switch (New / Used / Rent)
    document.querySelectorAll('.mode-switch .mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll('.mode-switch .mode-btn').forEach((m) => m.classList.toggle('active', m === btn));
        renderCatalog();
      });
    });

    // Filters & Sort
    $('priceFilter').addEventListener('change', (e) => {
      state.maxPrice = e.target.value;
      renderCatalog();
    });
    $('ratingFilter').addEventListener('change', (e) => {
      state.minRating = e.target.value;
      renderCatalog();
    });
    $('sortFilter').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });

    const resetAllFilters = () => {
      state.category = 'all';
      state.standard = 'all';
      state.mode = 'new';
      state.search = '';
      state.maxPrice = 'all';
      state.minRating = 0;
      state.sort = 'featured';
      $('searchInput').value = '';
      $('priceFilter').value = 'all';
      $('ratingFilter').value = '0';
      $('sortFilter').value = 'featured';
      document.querySelectorAll('#categoryTabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.cat === 'all'));
      document.querySelectorAll('#standardPills .pill-btn').forEach((p) => p.classList.toggle('active', p.dataset.std === 'all'));
      document.querySelectorAll('.mode-switch .mode-btn').forEach((m) => m.classList.toggle('active', m.dataset.mode === 'new'));
      renderSearchSuggestions();
      renderCatalog();
    };
    $('resetFiltersBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);

    // Book grid delegation
    $('booksGrid').addEventListener('click', (e) => {
      const addBtn = e.target.closest('[data-add-cart]');
      if (addBtn) return addToCart(addBtn.dataset.addCart);

      const incBtn = e.target.closest('[data-card-inc]');
      if (incBtn) {
        const idx = state.cart.findIndex((c) => c.bookId === incBtn.dataset.cardInc && c.condition === state.mode);
        if (idx >= 0) updateCartQty(idx, 1);
        return;
      }
      const decBtn = e.target.closest('[data-card-dec]');
      if (decBtn) {
        const idx = state.cart.findIndex((c) => c.bookId === decBtn.dataset.cardDec && c.condition === state.mode);
        if (idx >= 0) updateCartQty(idx, -1);
        return;
      }
      const wishBtn = e.target.closest('[data-toggle-wish]');
      if (wishBtn) return toggleWishlist(wishBtn.dataset.toggleWish);

      const detailEl = e.target.closest('[data-open-detail]');
      if (detailEl) openBookDetail(detailEl.dataset.openDetail);
    });

    // Cart Drawer events
    $('openCartBtn').addEventListener('click', () => openDrawer('cartDrawer'));
    $('cartItemsContainer').addEventListener('click', (e) => {
      const inc = e.target.closest('[data-cart-inc]');
      if (inc) return updateCartQty(Number(inc.dataset.cartInc), 1);
      const dec = e.target.closest('[data-cart-dec]');
      if (dec) return updateCartQty(Number(dec.dataset.cartDec), -1);
      const del = e.target.closest('[data-cart-del]');
      if (del) {
        state.cart.splice(Number(del.dataset.cartDel), 1);
        saveJson(STORAGE.cart, state.cart);
        renderCart();
        renderCatalog();
      }
    });

    $('applyPromoBtn').addEventListener('click', () => {
      state.promoCode = $('promoInput').value.trim().toUpperCase();
      localStorage.setItem(STORAGE.promo, state.promoCode);
      renderCart();
    });
    document.querySelectorAll('[data-apply-promo]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.promoCode = chip.dataset.applyPromo;
        localStorage.setItem(STORAGE.promo, state.promoCode);
        renderCart();
      });
    });

    // Wishlist Drawer
    const openWish = () => {
      renderWishlist();
      openDrawer('wishlistDrawer');
    };
    $('openWishlistBtn').addEventListener('click', openWish);
    $('footerWishlistBtn').addEventListener('click', openWish);
    $('wishlistItemsContainer').addEventListener('click', (e) => {
      const move = e.target.closest('[data-wish-move]');
      if (move) {
        addToCart(move.dataset.wishMove);
        toggleWishlist(move.dataset.wishMove);
        return;
      }
      const rem = e.target.closest('[data-toggle-wish]');
      if (rem) toggleWishlist(rem.dataset.toggleWish);
    });

    // Checkout flow
    $('checkoutBtn').addEventListener('click', openCheckout);
    $('toPaymentStepBtn').addEventListener('click', () => {
      const name = $('custName').value.trim();
      const phone = $('custPhone').value.trim();
      const pin = $('custPincode').value.trim();
      const addr = $('custAddress').value.trim();
      const city = $('custCity').value.trim();
      const err = $('step1Error');
      if (!name || phone.length < 7 || !pin || !addr || !city) {
        err.textContent = 'Please complete your Name, Phone, PIN Code, Address, and City.';
        err.classList.remove('hidden');
        return;
      }
      err.classList.add('hidden');
      setCheckoutStep(2);
      renderCheckoutSummary();
    });
    $('backToAddressBtn').addEventListener('click', () => setCheckoutStep(1));

    document.querySelectorAll('.pay-tab').forEach((tab) => {
      tab.addEventListener('click', () => selectPaymentMethod(tab.dataset.pay));
    });
    document.querySelectorAll('.upi-app-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = $('upiIdInput').value.split('@')[0] || 'student';
        $('upiIdInput').value = current + btn.dataset.upiSuffix;
      });
    });

    // Live Card Preview formatting
    $('cardNumberInput').addEventListener('input', (e) => {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
      const formatted = digits.replace(/(.{4})/g, '$1 ').trim();
      e.target.value = formatted;
      $('cardPreviewNumber').textContent = formatted || '•••• •••• •••• 4242';
    });
    $('cardHolderInput').addEventListener('input', (e) => {
      $('cardPreviewName').textContent = e.target.value.trim().toUpperCase() || 'STUDENT READER';
    });
    $('cardExpiryInput').addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '').slice(0, 4);
      if (val.length >= 3) val = val.slice(0, 2) + '/' + val.slice(2);
      e.target.value = val;
      $('cardPreviewExp').textContent = val || '12/28';
    });

    $('placeOrderBtn').addEventListener('click', submitOrder);

    // Bundle modal
    const openBundle = () => {
      renderBundleModal();
      openModal('bundleModal');
    };
    $('openBundleBtn').addEventListener('click', openBundle);
    $('heroBundleBtn').addEventListener('click', openBundle);
    $('footerBundleBtn').addEventListener('click', openBundle);
    $('bundleSelect').addEventListener('change', renderBundleModal);

    // Buyback modal
    const openBuyback = () => {
      $('buybackResult').classList.add('hidden');
      openModal('buybackModal');
    };
    $('openBuybackBtn').addEventListener('click', openBuyback);
    $('heroBuybackBtn').addEventListener('click', openBuyback);
    $('footerBuybackBtn').addEventListener('click', openBuyback);
    $('buybackForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/buyback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: $('bbTitle').value.trim(),
            isbn: $('bbIsbn').value.trim(),
            mrp: Number($('bbMrp').value),
            category: $('bbCategory').value,
            condition: $('bbCondition').value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not calculate quote');
        const q = data.quote;
        const box = $('buybackResult');
        box.innerHTML = `
          <strong>Quote ID: ${escapeHtml(q.quoteId)}</strong>
          <p style="margin:6px 0">Book: <strong>${escapeHtml(q.title)}</strong></p>
          <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:8px">
            <div><small>Instant Cash Offer</small><div style="font-size:1.25rem;font-weight:700">${formatINR(q.estimatedCash)}</div></div>
            <div><small>Depot Store Credit (+15%)</small><div style="font-size:1.25rem;font-weight:700;color:var(--success)">${formatINR(q.storeCredit)}</div></div>
          </div>
          <p class="muted" style="font-size:0.8rem;margin:8px 0 0">Drop off at your nearest College Book Depot counter or schedule free pickup.</p>
        `;
        box.classList.remove('hidden');
        showToast('Buyback estimate ready!');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Orders modal
    $('openOrdersBtn').addEventListener('click', openOrdersModal);
    $('footerOrdersBtn').addEventListener('click', openOrdersModal);

    // Close overlays
    $('backdrop').addEventListener('click', closeAllOverlays);
    document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
      btn.addEventListener('click', closeAllOverlays);
    });
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeAllOverlays);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllOverlays();
    });
  }

  /* ---------------- Init ---------------- */
  async function init() {
    initTheme();
    bindEvents();
    try {
      const res = await fetch('/api/books');
      const data = await res.json();
      state.books = data.books || [];
    } catch {
      showToast('Could not load catalog from server.');
    }
    renderCatalog();
    renderCart();
  }

  init();
})();
