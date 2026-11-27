const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createServer, calculateBuybackEstimate } = require('../server');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SNAPSHOT_FILES = ['orders.json', 'reviews.json', 'buyback.json'];
const backups = {};

let server;
let baseUrl;

test.before(async () => {
  for (const name of SNAPSHOT_FILES) {
    const p = path.join(DATA_DIR, name);
    backups[name] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  }
  server = createServer();
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  for (const name of SNAPSHOT_FILES) {
    const p = path.join(DATA_DIR, name);
    if (backups[name] !== null) {
      fs.writeFileSync(p, backups[name], 'utf8');
    }
  }
});

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'College Book Depot');
});

test('GET /api/books serves all required categories and 0-12 standards', async () => {
  const res = await fetch(`${baseUrl}/api/books`);
  assert.equal(res.status, 200);
  const { books } = await res.json();
  assert.ok(books.length >= 25);

  const categories = new Set(books.map((b) => b.category));
  for (const required of ['school', 'university', 'history', 'novels', 'religious', 'reference']) {
    assert.ok(categories.has(required), `Missing category: ${required}`);
  }

  const standards = new Set(books.filter((b) => b.category === 'school').map((b) => b.standard));
  for (const std of ['0', '1-5', '6-8', '9-10', '11-12']) {
    assert.ok(standards.has(std), `Missing standard range: ${std}`);
  }
});

test('POST /api/orders verifies server-side pricing, promo codes, and COD fee', async () => {
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer: {
        name: 'Test Student',
        phone: '9876543210',
        address: 'Hostel 4',
        city: 'Delhi',
        pincode: '110001'
      },
      items: [{ bookId: 'sch-007', condition: 'new', format: 'Paperback', qty: 1 }],
      paymentMethod: 'cod',
      paymentDetails: 'Cash on Delivery',
      promoCode: 'STUDENT10'
    })
  });
  assert.equal(res.status, 201);
  const { order } = await res.json();
  assert.ok(order.orderId.startsWith('CBD-'));
  assert.equal(order.pricing.subtotal, 540);
  assert.equal(order.pricing.discount, 54);
  assert.equal(order.pricing.deliveryFee, 49);
  assert.equal(order.pricing.codFee, 25);
  assert.equal(order.pricing.total, 560);
});

test('POST /api/orders supports UPI payment, free shipping >= 499, and BUNDLE12 discount', async () => {
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer: {
        name: 'Bundle Student',
        phone: '9876500000',
        address: 'Sector 9',
        city: 'Pune',
        pincode: '411001'
      },
      items: [
        { bookId: 'sch-009', condition: 'new', format: 'Paperback', qty: 1 },
        { bookId: 'sch-010', condition: 'new', format: 'Paperback', qty: 1 }
      ],
      paymentMethod: 'upi',
      paymentDetails: 'UPI (student@upi)',
      promoCode: 'BUNDLE12'
    })
  });
  assert.equal(res.status, 201);
  const { order } = await res.json();
  assert.equal(order.status, 'Paid & Confirmed');
  assert.equal(order.pricing.subtotal, 1350);
  assert.equal(order.pricing.discount, 162);
  assert.equal(order.pricing.deliveryFee, 0);
  assert.equal(order.pricing.codFee, 0);
  assert.equal(order.pricing.total, 1188);
});

test('POST /api/orders rejects missing customer or empty items', async () => {
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer: { name: 'Only Name' }, items: [] })
  });
  assert.equal(res.status, 400);
});

test('POST /api/reviews persists review and enriches GET /api/books', async () => {
  const postRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bookId: 'nov-001',
      reviewerName: 'Riya',
      rating: 5,
      comment: 'Inspiring classic!'
    })
  });
  assert.equal(postRes.status, 201);
  const booksRes = await fetch(`${baseUrl}/api/books`);
  const { books } = await booksRes.json();
  const alchemist = books.find((b) => b.id === 'nov-001');
  assert.ok(alchemist.userReviews.some((r) => r.reviewerName === 'Riya'));
});

test('POST /api/buyback returns instant cash and store credit quote', async () => {
  const res = await fetch(`${baseUrl}/api/buyback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Concepts of Physics',
      isbn: '978-93-89012-09-7',
      mrp: 900,
      condition: 'like-new',
      category: 'school'
    })
  });
  assert.equal(res.status, 201);
  const { quote } = await res.json();
  assert.ok(quote.quoteId.startsWith('BB-'));
  assert.ok(quote.estimatedCash > 0);
  assert.ok(quote.storeCredit > quote.estimatedCash);
});

test('calculateBuybackEstimate computes higher store credit than cash', () => {
  const quote = calculateBuybackEstimate({
    title: 'CLRS',
    isbn: '978-02-62046-30-5',
    mrp: 1000,
    condition: 'like-new',
    category: 'university'
  });
  assert.ok(quote.estimatedCash > 0);
  assert.ok(quote.storeCredit > quote.estimatedCash);
});

test('GET / serves index.html without duplicate search clear input type', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('College Book Depot'));
  assert.ok(html.includes('id="searchInput"'));
  assert.ok(!html.includes('type="search"\n          id="searchInput"'));
});
