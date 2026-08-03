import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import prisma from '../src/utils/prisma';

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
});
