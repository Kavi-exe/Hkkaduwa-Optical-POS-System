import { z } from 'zod';

export const ROLE_ADMIN = 'admin';
export const ROLE_CASHIER = 'cashier';

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export const registerSchema = z.object({
  storeName: z.string().trim().min(2, 'Store name must be at least 2 characters').max(120),
  fullName: z.string().trim().min(2, 'Your name must be at least 2 characters').max(120),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, dots, dashes and underscores'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  email: z.string().email('Invalid email address').trim().optional().or(z.literal('')),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

// ---------------------------------------------------------------------------
// Users (admin only)
// ---------------------------------------------------------------------------
export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, dots, dashes and underscores'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email('Invalid email address').trim().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  role: z.enum([ROLE_ADMIN, ROLE_CASHIER]).default(ROLE_CASHIER),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().email('Invalid email address').trim().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  role: z.enum([ROLE_ADMIN, ROLE_CASHIER]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
});

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
const positiveInt = z.coerce.number().int().nonnegative('Must be a non-negative integer');

export const createProductSchema = z.object({
  itemNumber: z.string().trim().min(1, 'Item number is required').max(60),
  barcode: z.string().trim().max(60).optional().or(z.literal('')),
  name: z.string().trim().min(1, 'Product name is required').max(200),
  category: z.string().trim().min(1, 'Category is required').max(80),
  brand: z.string().trim().min(1, 'Brand is required').max(80),
  sellingPrice: z.coerce.number().nonnegative('Selling price must be non-negative').finite(),
  discountPrice: z.coerce.number().nonnegative().finite().optional().nullable(),
  costPrice: z.coerce.number().nonnegative('Cost price must be non-negative').finite(),
  stockQuantity: positiveInt.default(0),
  reorderLevel: positiveInt.default(5),
  description: z.string().max(1000).optional(),
  status: z.enum(['available', 'out_of_stock']).optional(),
});

export const updateProductSchema = createProductSchema.partial();

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------
export const invoiceItemSchema = z.object({
  productId: z.number().int().positive('Invalid product id'),
  quantity: z.number().int().positive('Quantity must be at least 1').max(100000),
  discount: z.coerce.number().nonnegative().finite().default(0),
});

export const createInvoiceSchema = z.object({
  customerId: z.number().int().positive().optional().nullable(),
  customerName: z.string().trim().max(120).optional(),
  items: z.array(invoiceItemSchema).min(1, 'Invoice must have at least one item').max(500),
  discount: z.coerce.number().nonnegative().finite().default(0),
  cashReceived: z.coerce.number().nonnegative().finite().optional().nullable(),
  paymentMethod: z.enum(['cash', 'card', 'mobile', 'other']).default('cash'),
  notes: z.string().max(1000).optional(),
});

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------
export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(120),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  email: z.string().email('Invalid email address').trim().optional().or(z.literal('')),
});

export const updateCustomerSchema = createCustomerSchema.partial();

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------
const optionalRxNumber = z.coerce.number().finite().nullable().optional();
const optionalAxis = z.coerce.number().int().min(0, 'Axis must be between 0 and 360').max(360, 'Axis must be between 0 and 360').nullable().optional();

export const createPrescriptionSchema = z.object({
  patientName: z.string().trim().min(1, 'Patient name is required').max(120),
  patientAge: z.coerce.number().int().min(0, 'Age must be non-negative').max(130).nullable().optional(),
  customerId: z.coerce.number().int().positive().nullable().optional(),
  invoiceId: z.coerce.number().int().positive().nullable().optional(),
  date: z.coerce.date().optional(),
  odSphere: optionalRxNumber,
  odCylinder: optionalRxNumber,
  odAxis: optionalAxis,
  osSphere: optionalRxNumber,
  osCylinder: optionalRxNumber,
  osAxis: optionalAxis,
  addValue: optionalRxNumber,
  pd: optionalRxNumber,
  notes: z.string().trim().max(1000).nullable().optional(),
  optician: z.string().trim().max(120).nullable().optional(),
});

export const updatePrescriptionSchema = createPrescriptionSchema.partial();

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  description: z.string().trim().max(300).optional(),
});

// ---------------------------------------------------------------------------
// Holding sales
// ---------------------------------------------------------------------------
export const createHoldingSchema = z.object({
  customerName: z.string().trim().max(120).optional(),
  items: z.array(z.record(z.string(), z.unknown())).min(1, 'Holding sale must have items').max(500),
  subtotal: z.coerce.number().nonnegative().finite(),
  discount: z.coerce.number().nonnegative().finite().default(0),
  tax: z.coerce.number().nonnegative().finite().default(0),
  grandTotal: z.coerce.number().nonnegative().finite(),
});

// ---------------------------------------------------------------------------
// Store settings (admin only)
// ---------------------------------------------------------------------------
export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().email('Invalid email address').trim().optional().nullable(),
  taxEnabled: z.boolean().optional(),
  taxRate: z.coerce.number().nonnegative().max(100, 'Tax rate must be between 0 and 100').finite().optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  receiptFooter: z.string().trim().max(500).optional().nullable(),
});
