export interface User {
  id: number
  username: string
  fullName: string
  email?: string
  phone?: string
  role: 'admin' | 'cashier'
  isActive: boolean
  createdAt?: string
}

export interface Product {
  id: number
  itemNumber: string
  barcode?: string
  name: string
  category: string
  brand: string
  sellingPrice: number
  discountPrice?: number
  costPrice: number
  stockQuantity: number
  reorderLevel: number
  image?: string
  description?: string
  status: 'available' | 'out_of_stock'
  createdAt: string
  updatedAt: string
}

export interface CartItem {
  productId: number
  productName: string
  itemNumber: string
  image?: string
  quantity: number
  unitPrice: number
  discount: number
  totalPrice: number
  stockQuantity: number
}

export interface Invoice {
  id: number
  invoiceNumber: string
  userId: number
  customerId?: number
  subtotal: number
  discount: number
  tax: number
  grandTotal: number
  cashReceived?: number
  balance?: number
  paymentMethod?: string
  notes?: string
  status: 'completed' | 'refunded' | 'cancelled'
  createdAt: string
  user?: { fullName: string; username: string }
  customer?: { name: string; phone?: string }
  items: InvoiceItem[]
}

export interface InvoiceItem {
  id: number
  invoiceId: number
  productId: number
  productName: string
  quantity: number
  unitPrice: number
  discount: number
  totalPrice: number
  product?: Product
}

export interface Customer {
  id: number
  name: string
  phone?: string
  address?: string
  email?: string
  loyaltyPoints: number
  createdAt: string
  _count?: { invoices: number }
}

export interface DashboardStats {
  todaySales: number
  monthlyRevenue: number
  totalProducts: number
  totalInvoices: number
  lowStockItems: number
  recentSales: Array<{
    id: number
    name: string
    image?: string
    price: number
    itemNumber: string
    quantity: number
  }>
}
