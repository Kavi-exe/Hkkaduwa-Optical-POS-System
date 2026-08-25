import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import app from '../src/index';
import prisma from '../src/utils/prisma';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);
const uploadsDir = path.join(__dirname, '../uploads');

function countPngs(): number {
  return fs.readdirSync(uploadsDir).filter((f) => f.endsWith('.png')).length;
}

async function waitFor(check: () => boolean, timeoutMs = 2000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return check();
}

let serverToken: string;
let serverStore: any;

interface Agent {
  get: (url: string) => request.Test;
  post: (url: string) => request.Test;
  put: (url: string) => request.Test;
  delete: (url: string) => request.Test;
}

function agentFor(token: string): Agent {
  const auth = (req: request.Test) => req.set('Authorization', `Bearer ${token}`);
  return {
    get: (url) => auth(request(app).get(url)),
    post: (url) => auth(request(app).post(url)),
    put: (url) => auth(request(app).put(url)),
    delete: (url) => auth(request(app).delete(url)),
  };
}

async function registerStore(prefix: string) {
  const res = await request(app).post('/api/auth/register').send({
    storeName: `${prefix} Optical Store`,
    fullName: `${prefix} Admin`,
    username: `${prefix}_admin`,
    password: 'password123',
    email: `${prefix}@example.com`,
  });
  expect(res.status).toBe(201);
  return res.body;
}

async function createProduct(agent: Agent, itemNumber: string, extra: Record<string, any> = {}) {
  const res = await agent
    .post('/api/products')
    .field('itemNumber', itemNumber)
    .field('name', extra.name || `Product ${itemNumber}`)
    .field('category', extra.category || 'Lenses')
    .field('brand', extra.brand || 'TestBrand')
    .field('sellingPrice', String(extra.sellingPrice ?? 5000))
    .field('costPrice', String(extra.costPrice ?? 2000))
    .field('stockQuantity', String(extra.stockQuantity ?? 20));
  expect(res.status).toBe(201);
  return res.body;
}

describe('Hikkaduwa Opticals POS API', () => {
  beforeAll(async () => {
    const created = await registerStore('A');
    serverToken = created.token;
    serverStore = created.store;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('health', () => {
    it('returns ok with database connectivity', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('auth', () => {
    it('registers a store with its admin', async () => {
      expect(serverToken).toBeTruthy();
      expect(serverStore.name).toBe('A Optical Store');
    });

    it('rejects login with wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({ username: 'A_admin', password: 'wrong' });
      expect(res.status).toBe(401);
    });

    it('rejects login with missing password', async () => {
      const res = await request(app).post('/api/auth/login').send({ username: 'A_admin' });
      expect(res.status).toBe(400);
    });

    it('returns me with store details', async () => {
      const res = await agentFor(serverToken).get('/api/auth/me');
      expect(res.status).toBe(200);
      expect(res.body.store.name).toBe('A Optical Store');
    });

    it('blocks access without a token', async () => {
      const res = await request(app).get('/api/products');
      expect(res.status).toBe(401);
    });
  });

  describe('products', () => {
    it('creates a product as admin', async () => {
      const product = await createProduct(agentFor(serverToken), 'P-1001', { stockQuantity: 20 });
      expect(product.itemNumber).toBe('P-1001');
      expect(product.sellingPrice).toBe(5000);
      expect(product.stockQuantity).toBe(20);
    });

    it('creates a product with an uploaded image', async () => {
      const agent = agentFor(serverToken);
      const res = await agent
        .post('/api/products')
        .field('itemNumber', 'P-IMG-1')
        .field('name', 'Image Lens')
        .field('category', 'Lenses')
        .field('brand', 'TestBrand')
        .field('sellingPrice', '6000')
        .field('costPrice', '2500')
        .field('stockQuantity', '10')
        .attach('image', PNG, { filename: 'lens.png', contentType: 'image/png' });

      expect(res.status).toBe(201);
      expect(res.body.image).toMatch(/^\/uploads\/product-[\w-]+\.png$/);
      const fileName = path.basename(res.body.image);
      expect(fs.existsSync(path.join(uploadsDir, fileName))).toBe(true);

      const del = await agent.delete(`/api/products/${res.body.id}`);
      expect(del.status).toBe(200);
      expect(await waitFor(() => !fs.existsSync(path.join(uploadsDir, fileName)))).toBe(true);
    });

    it('rejects a non-image upload with 400', async () => {
      const res = await agentFor(serverToken)
        .post('/api/products')
        .field('itemNumber', 'P-BAD-IMG')
        .field('name', 'Bad Image')
        .field('category', 'Lenses')
        .field('brand', 'TestBrand')
        .field('sellingPrice', '6000')
        .field('costPrice', '2500')
        .field('stockQuantity', '10')
        .attach('image', Buffer.from('not an image'), { filename: 'notes.txt', contentType: 'text/plain' });
      expect(res.status).toBe(400);
    });

    it('cleans up the uploaded file when product creation fails', async () => {
      await createProduct(agentFor(serverToken), 'P-DUP', {});
      const before = countPngs();
      const res = await agentFor(serverToken)
        .post('/api/products')
        .field('itemNumber', 'P-DUP')
        .field('name', 'Duplicate')
        .field('category', 'Lenses')
        .field('brand', 'TestBrand')
        .field('sellingPrice', '6000')
        .field('costPrice', '2500')
        .field('stockQuantity', '10')
        .attach('image', PNG, { filename: 'dup.png', contentType: 'image/png' });

      expect(res.status).toBe(400);
      expect(await waitFor(() => countPngs() === before)).toBe(true);
    });

    it('blocks cashiers from creating products', async () => {
      const store = await registerStore('CC');
      await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${store.token}`)
        .send({ username: 'cc_cashier', password: 'password123', fullName: 'Cashier', role: 'cashier' })
        .expect(201);

      const login = await request(app).post('/api/auth/login').send({ username: 'cc_cashier', password: 'password123' });
      const denied = await agentFor(login.body.token)
        .post('/api/products')
        .field('itemNumber', 'CASHIER-1')
        .field('name', 'Nope')
        .field('category', 'Lenses')
        .field('brand', 'B')
        .field('sellingPrice', '100')
        .field('costPrice', '50');
      expect(denied.status).toBe(403);
    });

    it('lists only products of the current store', async () => {
      const res = await agentFor(serverToken).get('/api/products');
      expect(res.status).toBe(200);
      const itemNumbers = res.body.products.map((p: any) => p.itemNumber);
      expect(itemNumbers).toContain('P-1001');
    });

    it('filters products by low-stock status', async () => {
      await createProduct(agentFor(serverToken), 'P-LOW-1', { stockQuantity: 2, reorderLevel: 5 });

      const res = await agentFor(serverToken).get('/api/products?status=low_stock');
      expect(res.status).toBe(200);
      expect(res.body.products.some((p: any) => p.itemNumber === 'P-LOW-1')).toBe(true);
    });

    it('enforces tenant isolation for product access', async () => {
      const listA = await agentFor(serverToken).get('/api/products');
      const firstProduct = listA.body.products[0];

      const other = await registerStore('B');
      const cross = await agentFor(other.token).get(`/api/products/${firstProduct.id}`);
      expect(cross.status).toBe(404);
    });
  });

  describe('invoices', () => {
    let productId: number;

    beforeAll(async () => {
      const product = await createProduct(agentFor(serverToken), 'P-1002', { sellingPrice: 10000, costPrice: 4000, stockQuantity: 10 });
      productId = product.id;
    });

    it('creates an invoice with server-side pricing and decrements stock', async () => {
      const agent = agentFor(serverToken);
      const res = await agent.post('/api/invoices').send({
        customerName: 'Test Customer',
        items: [{ productId, quantity: 2, discount: 500 }],
        discount: 100,
        cashReceived: 30000,
        paymentMethod: 'cash',
      });
      expect(res.status).toBe(201);
      const invoice = res.body;

      expect(invoice.invoiceNumber).toMatch(/^INV-\d{8}-\d{4}$/);
      // subtotal = 2*10000 - 500 item discount = 19500, tax disabled (default store) => 0
      expect(invoice.subtotal).toBe(19500);
      expect(invoice.itemDiscount).toBe(500);
      expect(invoice.tax).toBe(0);
      expect(invoice.grandTotal).toBe(19400);
      expect(invoice.balance).toBe(10600);
      expect(invoice.status).toBe('completed');

      const updated = await agent.get(`/api/products/${productId}`);
      expect(updated.body.stockQuantity).toBe(8);
    });

    it('rejects invoice when stock is insufficient', async () => {
      const res = await agentFor(serverToken).post('/api/invoices').send({
        items: [{ productId, quantity: 999 }],
      });
      expect(res.status).toBe(400);
    });

    it('refunds an invoice and restores stock', async () => {
      const agent = agentFor(serverToken);
      const created = await agent.post('/api/invoices').send({
        items: [{ productId, quantity: 1 }],
      });
      expect(created.status).toBe(201);

      const refund = await agent.put(`/api/invoices/${created.body.id}/refund`);
      expect(refund.status).toBe(200);
      expect(refund.body.message).toBe('Invoice refunded.');

      const invoice = await agent.get(`/api/invoices/${created.body.id}`);
      expect(invoice.body.status).toBe('refunded');

      const updated = await agent.get(`/api/products/${productId}`);
      expect(updated.body.stockQuantity).toBe(8);
    });

    it('rejects invoice for a product from another store', async () => {
      const other = await registerStore('C');
      const res = await agentFor(other.token).post('/api/invoices').send({
        items: [{ productId, quantity: 1 }],
      });
      expect(res.status).toBe(400);
    });
  });

  describe('calculation edge cases', () => {
    let productId: number;

    beforeAll(async () => {
      const product = await createProduct(agentFor(serverToken), 'P-CALC-1', { sellingPrice: 1000, costPrice: 400, stockQuantity: 50 });
      productId = product.id;
    });

    it('caps a per-item discount at the line total (no negative line prices)', async () => {
      const res = await agentFor(serverToken).post('/api/invoices').send({
        items: [{ productId, quantity: 2, discount: 99999 }],
      });
      expect(res.status).toBe(201);
      expect(res.body.subtotal).toBe(0);
      expect(res.body.itemDiscount).toBe(2000);
      expect(res.body.items[0].totalPrice).toBe(0);
      expect(res.body.grandTotal).toBe(0);
    });

    it('caps the invoice-level discount at the subtotal (no negative grand total)', async () => {
      const res = await agentFor(serverToken).post('/api/invoices').send({
        items: [{ productId, quantity: 2 }],
        discount: 99999,
      });
      expect(res.status).toBe(201);
      expect(res.body.subtotal).toBe(2000);
      expect(res.body.discount).toBe(2000);
      expect(res.body.grandTotal).toBe(0);
    });

    it('apportions the invoice-level discount in the profit report', async () => {
      const store = await registerStore('PR');
      const agent = agentFor(store.token);
      const product = await createProduct(agent, 'P-PROFIT-1', { sellingPrice: 2000, costPrice: 800, stockQuantity: 20 });

      const created = await agent.post('/api/invoices').send({
        items: [{ productId: product.id, quantity: 2 }],
        discount: 1000,
      });
      expect(created.status).toBe(201);
      expect(created.body.subtotal).toBe(4000);
      expect(created.body.discount).toBe(1000);

      const profit = await agent.get('/api/reports/profit');
      expect(profit.status).toBe(200);
      expect(profit.body.totalRevenue).toBe(3000);
      expect(profit.body.totalCost).toBe(1600);
      expect(profit.body.totalProfit).toBe(1400);
      expect(profit.body.productProfits[0].profit).toBe(1400);
    });
  });

  describe('store settings', () => {
    it('updates tax settings and applies them to new invoices', async () => {
      const agent = agentFor(serverToken);
      const upd = await agent.put('/api/settings').send({ taxEnabled: true, taxRate: 10 });
      expect(upd.status).toBe(200);
      expect(upd.body.taxEnabled).toBe(true);

      const product = await createProduct(agent, 'P-1003', { sellingPrice: 1000, stockQuantity: 5 });
      const res = await agent.post('/api/invoices').send({
        items: [{ productId: product.id, quantity: 1 }],
      });
      expect(res.body.tax).toBe(100);
      expect(res.body.grandTotal).toBe(1100);

      // restore tax disabled so remaining tests are unaffected
      await agent.put('/api/settings').send({ taxEnabled: false, taxRate: 0 });
    });
  });

  describe('audit log', () => {
    it('records actions and exposes them to admins', async () => {
      const res = await agentFor(serverToken).get('/api/audit');
      expect(res.status).toBe(200);
      expect(res.body.logs.length).toBeGreaterThan(0);
      const actions = res.body.logs.map((l: any) => l.action);
      expect(actions).toContain('invoice.create');
    });
  });

  describe('prescriptions', () => {
    it('creates, lists, updates and deletes a prescription', async () => {
      const agent = agentFor(serverToken);

      const create = await agent.post('/api/prescriptions').send({
        patientName: 'Nimal Perera',
        patientAge: 45,
        odSphere: -1.25,
        odCylinder: -0.5,
        odAxis: 180,
        osSphere: -0.75,
        addValue: 2,
        pd: 62,
        optician: 'Dr. Silva',
      });
      expect(create.status).toBe(201);
      expect(create.body.patientName).toBe('Nimal Perera');
      expect(create.body.odSphere).toBe(-1.25);

      const list = await agent.get('/api/prescriptions');
      expect(list.status).toBe(200);
      expect(list.body.prescriptions.length).toBeGreaterThan(0);

      const search = await agent.get('/api/prescriptions?search=Nimal');
      expect(search.status).toBe(200);
      expect(search.body.prescriptions[0].patientName).toBe('Nimal Perera');

      const upd = await agent.put(`/api/prescriptions/${create.body.id}`).send({ osCylinder: -0.75, notes: 'Progressive lenses' });
      expect(upd.status).toBe(200);
      expect(upd.body.osCylinder).toBe(-0.75);
      expect(upd.body.notes).toBe('Progressive lenses');

      const del = await agent.delete(`/api/prescriptions/${create.body.id}`);
      expect(del.status).toBe(200);
    });

    it('links a prescription to a customer and invoice of the same store', async () => {
      const agent = agentFor(serverToken);
      const customer = await agent.post('/api/customers').send({ name: 'Rx Customer' });
      const product = await createProduct(agent, 'P-RX-1', { sellingPrice: 15000, stockQuantity: 3 });
      const invoice = await agent.post('/api/invoices').send({ items: [{ productId: product.id, quantity: 1 }] });

      const res = await agent.post('/api/prescriptions').send({
        patientName: 'Rx Patient',
        customerId: customer.body.id,
        invoiceId: invoice.body.id,
      });
      expect(res.status).toBe(201);
      expect(res.body.customerId).toBe(customer.body.id);
      expect(res.body.invoiceId).toBe(invoice.body.id);

      const got = await agent.get(`/api/prescriptions/${res.body.id}`);
      expect(got.body.customer.name).toBe('Rx Customer');
      expect(got.body.invoice.invoiceNumber).toBeTruthy();
    });

    it('rejects a prescription referencing another store customer or invoice', async () => {
      const other = await registerStore('D');
      const otherCustomer = await agentFor(other.token).post('/api/customers').send({ name: 'Other Store Customer' });

      const res = await agentFor(serverToken).post('/api/prescriptions').send({
        patientName: 'Cross Tenant',
        customerId: otherCustomer.body.id,
      });
      expect(res.status).toBe(400);
    });

    it('enforces tenant isolation for prescriptions', async () => {
      const agent = agentFor(serverToken);
      const create = await agent.post('/api/prescriptions').send({ patientName: 'Isolated Patient' });
      const other = await registerStore('E');
      const denied = await agentFor(other.token).get(`/api/prescriptions/${create.body.id}`);
      expect(denied.status).toBe(404);
    });

    it('assigns a unique prescription number, supports lookup by number and records history', async () => {
      const agent = agentFor(serverToken);

      const create = await agent.post('/api/prescriptions').send({ patientName: 'Numbered Patient' });
      expect(create.status).toBe(201);
      expect(create.body.prescriptionNumber).toMatch(/^RX-\d{8}-\d{4}$/);

      const byNumber = await agent.get(`/api/prescriptions/number/${create.body.prescriptionNumber}`);
      expect(byNumber.status).toBe(200);
      expect(byNumber.body.id).toBe(create.body.id);
      expect(byNumber.body.patientName).toBe('Numbered Patient');

      const search = await agent.get(`/api/prescriptions?search=${create.body.prescriptionNumber}`);
      expect(search.status).toBe(200);
      expect(search.body.prescriptions[0].id).toBe(create.body.id);

      const upd = await agent.put(`/api/prescriptions/${create.body.id}`).send({ notes: 'History note' });
      expect(upd.status).toBe(200);

      const history = await agent.get(`/api/prescriptions/${create.body.id}/history`);
      expect(history.status).toBe(200);
      const actions = history.body.history.map((h: any) => h.action);
      expect(actions).toContain('prescription.create');
      expect(actions).toContain('prescription.update');

      const second = await agent.post('/api/prescriptions').send({ patientName: 'Second Patient' });
      expect(second.body.prescriptionNumber).not.toBe(create.body.prescriptionNumber);
    });

    it('does not leak prescriptions by number across tenants', async () => {
      const agent = agentFor(serverToken);
      const create = await agent.post('/api/prescriptions').send({ patientName: 'Tenant Number Patient' });
      const other = await registerStore('F');

      const denied = await agentFor(other.token).get(`/api/prescriptions/number/${create.body.prescriptionNumber}`);
      expect(denied.status).toBe(404);

      const missing = await agent.get('/api/prescriptions/number/RX-99999999-9999');
      expect(missing.status).toBe(404);
    });

    it('returns 404 (not a crash) for a non-numeric prescription id', async () => {
      const res = await agentFor(serverToken).get('/api/prescriptions/not-a-number');
      expect(res.status).toBe(404);
    });

    it('allows cashiers to create prescriptions but blocks them from deleting', async () => {
      const store = await registerStore('RX');
      const agent = agentFor(store.token);
      await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${store.token}`)
        .send({ username: 'rx_cashier', password: 'password123', fullName: 'Rx Cashier', role: 'cashier' })
        .expect(201);

      const login = await request(app).post('/api/auth/login').send({ username: 'rx_cashier', password: 'password123' });
      const cashier = agentFor(login.body.token);

      const create = await cashier.post('/api/prescriptions').send({ patientName: 'Cashier Rx Patient' });
      expect(create.status).toBe(201);

      const del = await cashier.delete(`/api/prescriptions/${create.body.id}`);
      expect(del.status).toBe(403);

      const stillThere = await agent.get(`/api/prescriptions/${create.body.id}`);
      expect(stillThere.status).toBe(200);

      const adminDelete = await agent.delete(`/api/prescriptions/${create.body.id}`);
      expect(adminDelete.status).toBe(200);
    });
  });

  describe('store data reset', () => {
    it('resets the dashboard: clears invoices, keeps stock and restarts numbering', async () => {
      const agent = agentFor(serverToken);
      const product = await createProduct(agent, 'P-RESET-1', { sellingPrice: 1000, costPrice: 400, stockQuantity: 10 });

      const created = await agent.post('/api/invoices').send({ items: [{ productId: product.id, quantity: 2 }] });
      expect(created.status).toBe(201);

      const statsBefore = await agent.get('/api/dashboard/stats');
      expect(statsBefore.body.totalInvoices).toBeGreaterThan(0);

      const res = await agent.post('/api/settings/reset-dashboard');
      expect(res.status).toBe(200);
      expect(res.body.deleted.invoices).toBeGreaterThan(0);

      const statsAfter = await agent.get('/api/dashboard/stats');
      expect(statsAfter.body.totalInvoices).toBe(0);

      const productAfter = await agent.get(`/api/products/${product.id}`);
      expect(productAfter.body.stockQuantity).toBe(8);

      const nextInvoice = await agent.post('/api/invoices').send({ items: [{ productId: product.id, quantity: 1 }] });
      expect(nextInvoice.status).toBe(201);
      expect(nextInvoice.body.invoiceNumber).toMatch(/^INV-\d{8}-0001$/);
    });

    it('resets invoice history through the invoice endpoint', async () => {
      const agent = agentFor(serverToken);
      const product = await createProduct(agent, 'P-RESET-2', { sellingPrice: 500, stockQuantity: 5 });
      await agent.post('/api/invoices').send({ items: [{ productId: product.id, quantity: 1 }] }).expect(201);

      const list = await agent.get('/api/invoices');
      expect(list.body.pagination.total).toBeGreaterThan(0);

      const res = await agent.post('/api/settings/reset-invoices');
      expect(res.status).toBe(200);
      expect(res.body.deleted.invoices).toBeGreaterThan(0);

      const listAfter = await agent.get('/api/invoices');
      expect(listAfter.body.pagination.total).toBe(0);
    });

    it('keeps customers, products and prescriptions intact on reset', async () => {
      const agent = agentFor(serverToken);
      const customer = await agent.post('/api/customers').send({ name: 'Kept Customer' });
      const product = await createProduct(agent, 'P-RESET-3', { sellingPrice: 100, stockQuantity: 3 });
      const rx = await agent.post('/api/prescriptions').send({ patientName: 'Kept Patient', customerId: customer.body.id });

      await agent.post('/api/settings/reset-dashboard').expect(200);

      expect((await agent.get(`/api/customers/${customer.body.id}`)).status).toBe(200);
      expect((await agent.get(`/api/products/${product.id}`)).status).toBe(200);
      expect((await agent.get(`/api/prescriptions/${rx.body.id}`)).status).toBe(200);
    });

    it('blocks cashiers from resetting sales data', async () => {
      const store = await registerStore('RS');
      await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${store.token}`)
        .send({ username: 'rs_cashier', password: 'password123', fullName: 'Rs Cashier', role: 'cashier' })
        .expect(201);

      const login = await request(app).post('/api/auth/login').send({ username: 'rs_cashier', password: 'password123' });
      const cashier = agentFor(login.body.token);

      const res = await cashier.post('/api/settings/reset-dashboard');
      expect(res.status).toBe(403);
    });
  });
});
