/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // ---------------------------------------------------------------------------
  // Demo store (multi-tenant). Real shops sign up through the app; this seed
  // only exists so a fresh developer environment has something to work with.
  // ---------------------------------------------------------------------------
  const store = await prisma.store.upsert({
    where: { slug: 'hikkaduwa-opticals' },
    update: {},
    create: {
      name: process.env.STORE_NAME || 'Hikkaduwa Opticals',
      slug: 'hikkaduwa-opticals',
      address: process.env.STORE_ADDRESS || '123, Main Street, Hikkaduwa, Sri Lanka',
      phone: process.env.STORE_PHONE || '+94 91 227 1234',
      email: process.env.STORE_EMAIL || 'info@hikkaduwaopticals.lk',
      taxEnabled: false,
      taxRate: 0,
      currency: 'Rs',
      receiptFooter: 'Thank you for shopping with us!',
      plan: 'starter',
      isActive: true,
    },
  });
  console.log('Store created:', store.name);

  // ---------------------------------------------------------------------------
  // Users
  // ---------------------------------------------------------------------------
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { storeId: store.id, password: adminPassword },
    create: {
      storeId: store.id,
      username: 'admin',
      password: adminPassword,
      fullName: 'System Administrator',
      email: 'admin@hikkaduwaopticals.lk',
      phone: '+94 77 123 4567',
      role: 'admin',
    },
  });
  console.log('Admin user created:', admin.username);

  const cashierPassword = await bcrypt.hash('cashier123', 10);
  const cashier = await prisma.user.upsert({
    where: { username: 'cashier' },
    update: { storeId: store.id, password: cashierPassword },
    create: {
      storeId: store.id,
      username: 'cashier',
      password: cashierPassword,
      fullName: 'Kasun Perera',
      email: 'kasun@hikkaduwaopticals.lk',
      phone: '+94 77 234 5678',
      role: 'cashier',
    },
  });
  console.log('Cashier user created:', cashier.username);

  // ---------------------------------------------------------------------------
  // Categories
  // ---------------------------------------------------------------------------
  const categories = ['Frames', 'Lenses', 'Sunglasses', 'Contact Lenses', 'Accessories', 'Solutions'];
  for (const name of categories) {
    await prisma.category.upsert({
      where: { storeId_name: { storeId: store.id, name } },
      update: {},
      create: { storeId: store.id, name, description: `${name} category` },
    });
  }
  console.log('Categories created');

  // ---------------------------------------------------------------------------
  // Products
  // ---------------------------------------------------------------------------
  const products = [
    {
      itemNumber: 'FRM-001',
      barcode: '4901234567890',
      name: 'Ray-Ban Aviator Classic',
      category: 'Frames',
      brand: 'Ray-Ban',
      sellingPrice: 25000,
      discountPrice: 22500,
      costPrice: 15000,
      stockQuantity: 25,
      reorderLevel: 5,
      description: 'Classic aviator frame with gold finish',
    },
    {
      itemNumber: 'FRM-002',
      barcode: '4901234567891',
      name: 'Oakley Holbrook',
      category: 'Frames',
      brand: 'Oakley',
      sellingPrice: 32000,
      discountPrice: null,
      costPrice: 20000,
      stockQuantity: 15,
      reorderLevel: 5,
      description: 'Sporty lifestyle frame',
    },
    {
      itemNumber: 'FRM-003',
      barcode: '4901234567892',
      name: 'Police VPL808',
      category: 'Frames',
      brand: 'Police',
      sellingPrice: 18000,
      discountPrice: 15000,
      costPrice: 10000,
      stockQuantity: 3,
      reorderLevel: 5,
      description: 'Trendy acetate frame',
    },
    {
      itemNumber: 'LNS-001',
      barcode: '4901234567893',
      name: 'Anti-Reflective Lenses',
      category: 'Lenses',
      brand: 'Zeiss',
      sellingPrice: 12000,
      discountPrice: null,
      costPrice: 6000,
      stockQuantity: 50,
      reorderLevel: 10,
      description: 'Premium anti-reflective coating lenses',
    },
    {
      itemNumber: 'LNS-002',
      barcode: '4901234567894',
      name: 'Blue Cut Lenses',
      category: 'Lenses',
      brand: 'Essilor',
      sellingPrice: 15000,
      discountPrice: 13000,
      costPrice: 8000,
      stockQuantity: 40,
      reorderLevel: 10,
      description: 'Blue light blocking computer lenses',
    },
    {
      itemNumber: 'SUN-001',
      barcode: '4901234567895',
      name: 'Ray-Ban Wayfarer',
      category: 'Sunglasses',
      brand: 'Ray-Ban',
      sellingPrice: 35000,
      discountPrice: 30000,
      costPrice: 20000,
      stockQuantity: 20,
      reorderLevel: 5,
      description: 'Iconic wayfarer sunglasses',
    },
    {
      itemNumber: 'SUN-002',
      barcode: '4901234567896',
      name: 'Polarized Sports Sunglasses',
      category: 'Sunglasses',
      brand: 'Speedo',
      sellingPrice: 8500,
      discountPrice: null,
      costPrice: 4500,
      stockQuantity: 2,
      reorderLevel: 5,
      description: 'Polarized sports sunglasses',
    },
    {
      itemNumber: 'CLN-001',
      barcode: '4901234567897',
      name: 'Dailies AquaComfort Plus',
      category: 'Contact Lenses',
      brand: 'Alcon',
      sellingPrice: 5500,
      discountPrice: 5000,
      costPrice: 3000,
      stockQuantity: 100,
      reorderLevel: 20,
      description: 'Daily disposable contact lenses (30 pack)',
    },
    {
      itemNumber: 'ACC-001',
      barcode: '4901234567898',
      name: 'Microfiber Cleaning Cloth',
      category: 'Accessories',
      brand: 'Generic',
      sellingPrice: 500,
      discountPrice: null,
      costPrice: 200,
      stockQuantity: 200,
      reorderLevel: 50,
      description: 'Ultra-soft microfiber cleaning cloth',
    },
    {
      itemNumber: 'SOL-001',
      barcode: '4901234567899',
      name: 'Lens Cleaning Solution 100ml',
      category: 'Solutions',
      brand: 'Bausch & Lomb',
      sellingPrice: 1200,
      discountPrice: 1000,
      costPrice: 600,
      stockQuantity: 0,
      reorderLevel: 10,
      description: 'Anti-fog lens cleaning solution',
    },
    {
      itemNumber: 'FRM-004',
      barcode: '4901234567800',
      name: 'Tom Ford FT5548',
      category: 'Frames',
      brand: 'Tom Ford',
      sellingPrice: 45000,
      discountPrice: 38000,
      costPrice: 28000,
      stockQuantity: 8,
      reorderLevel: 3,
      description: 'Premium designer frame',
    },
    {
      itemNumber: 'LNS-003',
      barcode: '4901234567801',
      name: 'Progressive Lenses',
      category: 'Lenses',
      brand: 'Hoya',
      sellingPrice: 25000,
      discountPrice: null,
      costPrice: 14000,
      stockQuantity: 30,
      reorderLevel: 8,
      description: 'Progressive multifocal lenses',
    },
  ];

  for (const product of products) {
    await prisma.product.upsert({
      where: { storeId_itemNumber: { storeId: store.id, itemNumber: product.itemNumber } },
      update: { storeId: store.id },
      create: {
        ...product,
        storeId: store.id,
        status: product.stockQuantity > 0 ? 'available' : 'out_of_stock',
      },
    });
  }
  console.log(`${products.length} products created`);

  // ---------------------------------------------------------------------------
  // Customers
  // ---------------------------------------------------------------------------
  const customers = [
    { name: 'Saman Kumara', phone: '+94 71 111 1111', address: '15, Galle Road, Hikkaduwa' },
    { name: 'Nimal Fernando', phone: '+94 72 222 2222', address: '28, Temple Road, Ambalangoda' },
    { name: 'Kamala Perera', phone: '+94 77 333 3333', address: '42, Beach Road, Hikkaduwa' },
  ];

  for (const customer of customers) {
    await prisma.customer.create({ data: { ...customer, storeId: store.id } });
  }
  console.log(`${customers.length} customers created`);

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
