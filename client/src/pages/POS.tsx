import { useState, useEffect, useRef, useCallback } from 'react'
import { api } from '@/lib/api'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import {
  Search, Plus, Minus, Trash2, Printer, Save, RotateCcw,
  ShoppingCart, X, User, Percent, DollarSign, CreditCard, Receipt,
  Pause, Play, Package,
} from 'lucide-react'
import type { Product, CartItem } from '@/types'
import ReceiptTemplate from '@/components/ReceiptTemplate'

export default function POSPage() {
  const { user, store } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [customerName, setCustomerName] = useState('')
  const [discount, setDiscount] = useState(0)
  const [cashReceived, setCashReceived] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [showReceipt, setShowReceipt] = useState(false)
  const [lastInvoice, setLastInvoice] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [heldSales, setHeldSales] = useState<any[]>([])
  const [showHeld, setShowHeld] = useState(false)
  const [searchResults, setSearchResults] = useState<Product[]>([])
  const searchRef = useRef<HTMLInputElement>(null)
  const barcodeBuffer = useRef('')
  const barcodeTimer = useRef<any>(null)

  useEffect(() => {
    searchRef.current?.focus()
    loadProducts()
    loadHeldSales()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showReceipt) setShowReceipt(false)
        else if (showHeld) setShowHeld(false)
      }
      if (e.key === 'F2' && !showReceipt) {
        e.preventDefault()
        handleNewInvoice()
      }
      if (e.key === 'F4' && cart.length > 0) {
        e.preventDefault()
        handleSaveInvoice()
      }
      if (e.key === 'F8') {
        e.preventDefault()
        setShowHeld(true)
        loadHeldSales()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cart, showReceipt, showHeld])

  useEffect(() => {
    if (searchTerm.length > 0) {
      const timeout = setTimeout(() => {
        searchProducts(searchTerm)
      }, 200)
      return () => clearTimeout(timeout)
    } else {
      setSearchResults(products.slice(0, 12))
    }
  }, [searchTerm, products])

  const loadProducts = async () => {
    try {
      const res = await api.products.list({ limit: '50' })
      setProducts(res.products)
      setSearchResults(res.products.slice(0, 12))
    } catch (err) {
      console.error('Failed to load products')
    }
  }

  const loadHeldSales = async () => {
    try {
      const data = await api.holding.list()
      setHeldSales(data)
    } catch (err) {}
  }

  const searchProducts = useCallback(async (query: string) => {
    try {
      const res = await api.products.list({ search: query, limit: '20' })
      setSearchResults(res.products)
    } catch (err) {}
  }, [])

  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id)
      if (existing) {
        if (existing.quantity >= product.stockQuantity) {
          toast.error('Insufficient stock')
          return prev
        }
        return prev.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1, totalPrice: Math.max(0, (item.quantity + 1) * item.unitPrice - item.discount) }
            : item
        )
      }
      if (product.stockQuantity <= 0) {
        toast.error(`${product.name} is out of stock`)
        return prev
      }
      const unitPrice = product.discountPrice ?? product.sellingPrice
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          itemNumber: product.itemNumber,
          image: product.image,
          quantity: 1,
          unitPrice,
          discount: 0,
          totalPrice: unitPrice,
          stockQuantity: product.stockQuantity,
        },
      ]
    })
    setSearchTerm('')
    searchRef.current?.focus()
    toast.success(`${product.name} added`)
  }

  const updateQuantity = (productId: number, newQty: number) => {
    if (newQty < 1) {
      setCart((prev) => prev.filter((item) => item.productId !== productId))
      return
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: newQty, totalPrice: Math.max(0, newQty * item.unitPrice - item.discount) }
          : item
      )
    )
  }

  const updateDiscount = (productId: number, disc: number) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item
        const capped = Math.min(Math.max(disc, 0), item.quantity * item.unitPrice)
        return { ...item, discount: capped, totalPrice: item.quantity * item.unitPrice - capped }
      })
    )
  }

  const removeItem = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId))
  }

  const subtotal = cart.reduce((sum, item) => sum + item.totalPrice, 0)
  const tax = store?.taxEnabled ? Math.round(subtotal * ((store.taxRate || 0) / 100) * 100) / 100 : 0
  const effectiveDiscount = Math.min(Math.max(discount, 0), subtotal)
  const grandTotal = Math.round((subtotal - effectiveDiscount + tax) * 100) / 100
  const change = cashReceived ? parseFloat(cashReceived || '0') - grandTotal : 0

  const handleNewInvoice = () => {
    setCart([])
    setCustomerName('')
    setDiscount(0)
    setCashReceived('')
    setPaymentMethod('cash')
    setShowReceipt(false)
    setLastInvoice(null)
    searchRef.current?.focus()
  }

  const handleSaveInvoice = async () => {
    if (cart.length === 0) {
      toast.error('Cart is empty')
      return
    }

    setLoading(true)
    try {
      const invoice = await api.invoices.create({
        customerName: customerName || undefined,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          discount: item.discount,
        })),
        discount: effectiveDiscount,
        cashReceived: cashReceived ? parseFloat(cashReceived) : null,
        paymentMethod,
      })

      setLastInvoice(invoice)
      setShowReceipt(true)
      setCart([])
      setCustomerName('')
      setDiscount(0)
      setCashReceived('')
      toast.success('Invoice saved successfully')
      loadProducts()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save invoice')
    } finally {
      setLoading(false)
    }
  }

  const handleHoldSale = async () => {
    if (cart.length === 0) {
      toast.error('Cart is empty')
      return
    }

    try {
      await api.holding.create({
        items: cart.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          itemNumber: item.itemNumber,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
          totalPrice: item.totalPrice,
        })),
        subtotal,
        discount: effectiveDiscount,
        tax,
        grandTotal,
        customerName: customerName || undefined,
      })
      handleNewInvoice()
      toast.success('Sale held successfully')
      loadHeldSales()
    } catch (err: any) {
      toast.error(err.message || 'Failed to hold sale')
    }
  }

  const resumeHeldSale = (sale: any) => {
    try {
      const items = typeof sale.items === 'string' ? JSON.parse(sale.items) : sale.items
      setCart(items)
      setCustomerName(sale.customerName || '')
      setDiscount(sale.discount)
      setShowHeld(false)
      toast.success('Sale resumed')

      api.holding.delete(sale.id).catch(() => {})
    } catch (err) {
      toast.error('Failed to resume sale')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && searchResults.length > 0) {
      handleAddToCart(searchResults[0])
    }
  }

  return (
    <div className="h-full flex flex-col lg:flex-row gap-4">
      {/* Left - Product Search */}
      <div className="lg:w-1/2 xl:w-3/5 flex flex-col gap-4">
        <div className="card p-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              ref={searchRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search by product name, item number, or barcode..."
              className="search-input"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {searchResults.map((product) => (
              <button
                key={product.id}
                onClick={() => handleAddToCart(product)}
                className={`card p-3 text-left hover:shadow-md hover:border-primary-300 transition-all cursor-pointer ${
                  product.stockQuantity === 0 ? 'opacity-50' : ''
                }`}
              >
                <div className="w-full aspect-square bg-gray-50 dark:bg-gray-900 rounded-lg mb-2 flex items-center justify-center overflow-hidden">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-8 h-8 text-gray-300" />
                  )}
                </div>
                <p className="text-xs font-medium text-gray-900 dark:text-white truncate">{product.name}</p>
                <p className="text-xs text-gray-500 truncate">{product.itemNumber}</p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-sm font-bold text-primary-600">{formatCurrency(product.discountPrice ?? product.sellingPrice)}</span>
                  <span className={`text-xs ${product.stockQuantity <= product.reorderLevel ? 'text-red-500' : 'text-gray-500'}`}>
                    {product.stockQuantity} left
                  </span>
                </div>
              </button>
            ))}
          </div>

          {searchResults.length === 0 && (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No products found</p>
              <p className="text-xs text-gray-400 mt-1">Try a different search term</p>
            </div>
          )}
        </div>
      </div>

      {/* Right - Cart */}
      <div className="lg:w-1/2 xl:w-2/5 flex flex-col gap-4">
        <div className="card flex flex-col h-full">
          {/* Cart Header */}
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-primary-600" />
              <h3 className="font-semibold text-gray-900 dark:text-white">Invoice</h3>
              <span className="text-xs bg-primary-50 text-primary-600 px-2 py-0.5 rounded-full">{cart.length} items</span>
            </div>
            <div className="flex gap-1">
              <button onClick={() => setShowHeld(true)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-gray-500" title="Resume Held (F8)">
                <Play className="w-4 h-4" />
              </button>
              <button onClick={handleNewInvoice} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-gray-500" title="New Invoice (F2)">
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-auto p-4 space-y-2">
            {cart.length === 0 ? (
              <div className="text-center py-8">
                <ShoppingCart className="w-12 h-12 text-gray-200 mx-auto mb-2" />
                <p className="text-sm text-gray-500">Cart is empty</p>
                <p className="text-xs text-gray-400">Search and click products to add</p>
              </div>
            ) : (
              cart.map((item, index) => (
                <div key={item.productId} className="bg-gray-50 dark:bg-[#0a0a0a] rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-gray-400 w-5">{index + 1}</span>
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.productName}</p>
                    </div>
                    <button onClick={() => removeItem(item.productId)} className="text-red-400 hover:text-red-600 p-0.5">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQuantity(item.productId, item.quantity - 1)} className="w-7 h-7 rounded-md bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-[#1a1a1a]">
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => updateQuantity(item.productId, parseInt(e.target.value) || 1)}
                        className="w-12 h-7 text-center text-sm border border-gray-200 dark:border-gray-700 rounded-md bg-white dark:bg-[#111111]"
                        min="1"
                      />
                      <button onClick={() => item.quantity < item.stockQuantity ? updateQuantity(item.productId, item.quantity + 1) : toast.error('Insufficient stock')} className="w-7 h-7 rounded-md bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-gray-700 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-[#1a1a1a]">
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-500">{formatCurrency(item.unitPrice)}</span>
                      <span className="text-sm font-bold text-gray-900 dark:text-white">{formatCurrency(item.totalPrice)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5">
                    <Percent className="w-3 h-3 text-gray-400" />
                    <input
                      type="number"
                      value={item.discount}
                      onChange={(e) => updateDiscount(item.productId, parseFloat(e.target.value) || 0)}
                      placeholder="Discount"
                      className="w-20 h-6 text-xs border border-gray-200 dark:border-gray-700 rounded bg-white dark:bg-[#111111] px-1"
                      min="0"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Cart Summary */}
          <div className="border-t border-gray-100 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name (optional)"
                className="input-field text-sm py-1.5"
              />
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Item Discount</span>
                <span>{formatCurrency(cart.reduce((sum, item) => sum + item.discount, 0))}</span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Discount</span>
                <input
                  type="number"
                  value={discount}
                  onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                  className="w-20 text-right text-sm border border-gray-200 dark:border-gray-700 rounded bg-white dark:bg-[#111111] px-1"
                  min="0"
                />
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Tax ({store?.taxEnabled ? `${store.taxRate}%` : 'disabled'})</span>
                <span>{formatCurrency(tax)}</span>
              </div>
              <div className="flex justify-between font-bold text-gray-900 dark:text-white text-lg pt-1 border-t border-gray-100">
                <span>Grand Total</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <DollarSign className="w-4 h-4 text-gray-400" />
                <input
                  type="number"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder="Cash received"
                  className="input-field text-sm py-1.5"
                  min="0"
                />
                <div className="relative">
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="appearance-none bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-700 rounded-lg pl-8 pr-8 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 cursor-pointer hover:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all w-[120px]"
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="mobile">Mobile</option>
                  </select>
                  <CreditCard className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              {cashReceived && (
                <div className={`flex justify-between font-medium ${change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  <span>{change >= 0 ? 'Change' : 'Due'}</span>
                  <span>{formatCurrency(Math.abs(change))}</span>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={handleNewInvoice} className="btn-secondary py-2.5 text-sm">
                <RotateCcw className="w-4 h-4" /> New (F2)
              </button>
              <button onClick={handleHoldSale} disabled={cart.length === 0} className="btn-secondary py-2.5 text-sm">
                <Pause className="w-4 h-4" /> Hold
              </button>
              <button onClick={handleSaveInvoice} disabled={cart.length === 0 || loading} className="btn-primary col-span-2 py-3 text-sm">
                {loading ? (
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                ) : <Save className="w-4 h-4" />}
                {loading ? 'Saving...' : 'Complete Sale (F4)'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Receipt Modal */}
      {showReceipt && lastInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm max-h-[90vh] overflow-y-auto">
            <ReceiptTemplate invoice={lastInvoice} user={user} onClose={() => setShowReceipt(false)} />
          </div>
        </div>
      )}

      {/* Held Sales Modal */}
      {showHeld && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Held Sales</h3>
              <button onClick={() => setShowHeld(false)} className="text-gray-500 hover:text-gray-700"><X className="w-5 h-5" /></button>
            </div>
            {heldSales.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No held sales</p>
            ) : (
              <div className="space-y-3">
                {heldSales.map((sale) => (
                  <div key={sale.id} className="bg-gray-50 dark:bg-[#111111] rounded-lg p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{sale.invoiceNumber}</p>
                      <p className="text-xs text-gray-500">{formatDateTime(sale.createdAt)}</p>
                      <p className="text-sm font-semibold text-primary-600 mt-1">{formatCurrency(sale.grandTotal)}</p>
                    </div>
                    <button onClick={() => resumeHeldSale(sale)} className="btn-primary py-2 px-4 text-sm">
                      <Play className="w-4 h-4" /> Resume
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
