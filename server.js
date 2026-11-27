const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const BUYBACK_FILE = path.join(DATA_DIR, 'buyback.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function ensureJsonFile(filePath, fallbackData) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallbackData, null, 2), 'utf8');
  }
}

function readJson(filePath, fallback = []) {
  ensureJsonFile(filePath, fallback);
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureJsonFile(filePath, data);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let received = 0;
    req.on('data', (chunk) => {
      received += chunk.length;
      if (received > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function calculateBuybackEstimate({ title, isbn, mrp, condition, category }) {
  const baseMrp = Math.max(100, Math.min(Number(mrp) || 400, 10000));
  const multipliers = {
    'like-new': 0.55,
    'good': 0.42,
    'fair': 0.28
  };
  const categoryBonus = category === 'university' || category === 'school' ? 1.08 : 1.0;
  const rate = multipliers[condition] || 0.35;
  const cashOffer = Math.round(baseMrp * rate * categoryBonus);
  const storeCreditOffer = Math.round(cashOffer * 1.15);
  return {
    title: String(title || '').trim(),
    isbn: String(isbn || '').trim(),
    condition,
    category,
    estimatedCash: cashOffer,
    storeCredit: storeCreditOffer
  };
}

function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { status: 'ok', service: 'College Book Depot' });
  }

  if (req.method === 'GET' && pathname === '/api/books') {
    const books = readJson(BOOKS_FILE, []);
    const reviews = readJson(REVIEWS_FILE, {});
    const enriched = books.map((b) => {
      const extraReviews = reviews[b.id] || [];
      if (extraReviews.length === 0) return b;
      const totalScore = b.rating * b.reviewCount + extraReviews.reduce((s, r) => s + r.rating, 0);
      const count = b.reviewCount + extraReviews.length;
      return {
        ...b,
        rating: Number((totalScore / count).toFixed(1)),
        reviewCount: count,
        userReviews: extraReviews
      };
    });
    return sendJson(res, 200, { books: enriched });
  }

  if (req.method === 'GET' && pathname === '/api/orders') {
    const orders = readJson(ORDERS_FILE, []);
    return sendJson(res, 200, { orders });
  }

  if (req.method === 'POST' && pathname === '/api/orders') {
    return readRequestBody(req)
      .then((payload) => {
        const { customer, items, paymentMethod, paymentDetails, promoCode, pricing } = payload;
        if (!customer || !customer.name || !customer.phone || !customer.address) {
          return sendJson(res, 400, { error: 'Customer name, phone, and address are required.' });
        }
        if (!Array.isArray(items) || items.length === 0) {
          return sendJson(res, 400, { error: 'Order must contain at least one book.' });
        }
        if (!paymentMethod) {
          return sendJson(res, 400, { error: 'Payment method is required.' });
        }

        const books = readJson(BOOKS_FILE, []);
        const bookMap = new Map(books.map((b) => [b.id, b]));
        let subtotal = 0;

        const verifiedItems = items.map((item) => {
          const book = bookMap.get(item.bookId);
          const qty = Math.max(1, Math.min(20, Number(item.qty) || 1));
          const condition = item.condition || 'new';
          let unitPrice = Number(item.unitPrice) || 0;
          if (book) {
            if (condition === 'used') unitPrice = book.usedPrice;
            else if (condition === 'rent') unitPrice = book.rentPrice;
            else unitPrice = book.price;
          }
          subtotal += unitPrice * qty;
          return {
            bookId: item.bookId,
            title: book ? book.title : item.title,
            author: book ? book.author : item.author,
            format: item.format || 'Paperback',
            condition,
            qty,
            unitPrice,
            lineTotal: unitPrice * qty
          };
        });

        const normalizedPromo = String(promoCode || '').trim().toUpperCase();
        let discount = 0;
        if (normalizedPromo === 'STUDENT10') discount = Math.round(subtotal * 0.1);
        else if (normalizedPromo === 'BUNDLE12') discount = Math.round(subtotal * 0.12);
        else if (normalizedPromo === 'DEPOT15' && subtotal >= 1000) discount = Math.round(subtotal * 0.15);
        else if (normalizedPromo === 'WELCOME50' && subtotal >= 400) discount = 50;

        const discountedSubtotal = Math.max(0, subtotal - discount);
        const deliveryFee = discountedSubtotal >= 499 || discountedSubtotal === 0 ? 0 : 49;
        const codFee = paymentMethod === 'cod' ? 25 : 0;
        const gst = Math.round(discountedSubtotal * 0.05); // 5% academic/print service GST estimate or bundled tax breakdown
        const total = discountedSubtotal + deliveryFee + codFee;

        const orderId = 'CBD-' + Date.now().toString().slice(-6) + '-' + Math.floor(100 + Math.random() * 900);
        const newOrder = {
          orderId,
          createdAt: new Date().toISOString(),
          status: paymentMethod === 'cod' ? 'Confirmed (Pay on Delivery)' : 'Paid & Confirmed',
          customer: {
            name: String(customer.name).trim(),
            email: String(customer.email || '').trim(),
            phone: String(customer.phone).trim(),
            address: String(customer.address).trim(),
            city: String(customer.city || '').trim(),
            pincode: String(customer.pincode || '').trim()
          },
          items: verifiedItems,
          paymentMethod,
          paymentSummary: String(paymentDetails || paymentMethod).slice(0, 80),
          promoCode: normalizedPromo || null,
          pricing: {
            subtotal,
            discount,
            deliveryFee,
            codFee,
            gstIncluded: gst,
            total,
            clientReportedTotal: pricing ? pricing.total : total
          },
          estimatedDelivery: '3 - 5 business days'
        };

        const orders = readJson(ORDERS_FILE, []);
        orders.unshift(newOrder);
        writeJson(ORDERS_FILE, orders.slice(0, 100));

        return sendJson(res, 201, { order: newOrder });
      })
      .catch((err) => sendJson(res, 400, { error: err.message }));
  }

  if (req.method === 'POST' && pathname === '/api/reviews') {
    return readRequestBody(req)
      .then((payload) => {
        const { bookId, reviewerName, rating, comment } = payload;
        if (!bookId || !reviewerName || !comment) {
          return sendJson(res, 400, { error: 'Book ID, your name, and review comment are required.' });
        }
        const cleanRating = Math.max(1, Math.min(5, Number(rating) || 5));
        const reviews = readJson(REVIEWS_FILE, {});
        if (!reviews[bookId]) reviews[bookId] = [];
        const entry = {
          id: 'rev-' + Date.now(),
          reviewerName: String(reviewerName).trim().slice(0, 50),
          rating: cleanRating,
          comment: String(comment).trim().slice(0, 400),
          createdAt: new Date().toISOString()
        };
        reviews[bookId].unshift(entry);
        writeJson(REVIEWS_FILE, reviews);
        return sendJson(res, 201, { review: entry });
      })
      .catch((err) => sendJson(res, 400, { error: err.message }));
  }

  if (req.method === 'POST' && pathname === '/api/buyback') {
    return readRequestBody(req)
      .then((payload) => {
        if (!payload.title || !payload.mrp) {
          return sendJson(res, 400, { error: 'Book title and original MRP are required.' });
        }
        const quote = calculateBuybackEstimate(payload);
        const list = readJson(BUYBACK_FILE, []);
        const record = {
          quoteId: 'BB-' + Date.now().toString().slice(-6),
          ...quote,
          createdAt: new Date().toISOString()
        };
        list.unshift(record);
        writeJson(BUYBACK_FILE, list.slice(0, 100));
        return sendJson(res, 201, { quote: record });
      })
      .catch((err) => sendJson(res, 400, { error: err.message }));
  }

  return sendJson(res, 404, { error: 'API endpoint not found' });
}

function serveStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Internal server error');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
}

function createServer() {
  ensureJsonFile(ORDERS_FILE, []);
  ensureJsonFile(REVIEWS_FILE, {});
  ensureJsonFile(BUYBACK_FILE, []);

  return http.createServer((req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`College Book Depot running at http://localhost:${PORT}`);
  });
}

module.exports = { createServer, calculateBuybackEstimate };
