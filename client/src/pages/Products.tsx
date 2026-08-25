import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/utils'
import toast from 'react-hot-toast'
import { Modal } from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import {
  Plus, Search, Edit3, Trash2, Package, Filter, X, Image,
} from 'lucide-react'

export default function ProductsPage() {
  const [products, setProducts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [editProduct, setEditProduct] = useState<any>(null)
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [form, setForm] = useState({
    itemNumber: '', barcode: '', name: '', category: '', brand: '',
    sellingPrice: '', discountPrice: '', costPrice: '',
    stockQuantity: '', reorderLevel: '5', description: '', status: 'available',
  })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string>('')

  useEffect(() => { loadProducts() }, [page, search, filterCategory, filterStatus])
  useEffect(() => { loadCategories() }, [])

  const loadProducts = async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = { page: page.toString(), limit: '12' }
      if (search) params.search = search
      if (filterCategory) params.category = filterCategory
      if (filterStatus) params.status = filterStatus

      const res = await api.products.list(params)
      setProducts(res.products)
      setTotalPages(res.pagination.totalPages)
    } catch (err) {
      toast.error('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  const loadCategories = async () => {
    try {
      const cats = await api.categories.list()
      setCategories(cats.map((c: any) => c.name))
    } catch (err) {}
  }

  const openAdd = () => {
    setEditProduct(null)
    setForm({ itemNumber: '', barcode: '', name: '', category: '', brand: '', sellingPrice: '', discountPrice: '', costPrice: '', stockQuantity: '', reorderLevel: '5', description: '', status: 'available' })
    setImageFile(null)
    setImagePreview('')
    setShowModal(true)
  }

  const openEdit = (product: any) => {
    setEditProduct(product)
    setForm({
      itemNumber: product.itemNumber, barcode: product.barcode || '',
      name: product.name, category: product.category, brand: product.brand,
      sellingPrice: product.sellingPrice.toString(),
      discountPrice: product.discountPrice ? product.discountPrice.toString() : '',
      costPrice: product.costPrice.toString(),
      stockQuantity: product.stockQuantity.toString(),
      reorderLevel: product.reorderLevel.toString(),
      description: product.description || '',
      status: product.status,
    })
    setImagePreview(product.image || '')
    setImageFile(null)
    setShowModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!form.name || !form.category || !form.brand || !form.sellingPrice || !form.costPrice) {
      toast.error('Please fill all required fields')
      return
    }

    const fd = new FormData()
    fd.append('itemNumber', form.itemNumber || `PROD-${Date.now()}`)
    fd.append('name', form.name)
    fd.append('category', form.category)
    fd.append('brand', form.brand)
    fd.append('sellingPrice', form.sellingPrice)
    fd.append('costPrice', form.costPrice)
    fd.append('stockQuantity', form.stockQuantity || '0')
    fd.append('reorderLevel', form.reorderLevel || '5')
    fd.append('status', form.status)
    if (form.barcode) fd.append('barcode', form.barcode)
    if (form.discountPrice) fd.append('discountPrice', form.discountPrice)
    if (form.description) fd.append('description', form.description)
    if (imageFile) fd.append('image', imageFile)

    try {
      if (editProduct) {
        await api.products.update(editProduct.id, fd)
        toast.success('Product updated')
      } else {
        await api.products.create(fd)
        toast.success('Product created')
      }
      setShowModal(false)
      loadProducts()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save product')
    }
  }

  const handleDelete = async (product: any) => {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return
    try {
      await api.products.delete(product.id)
      toast.success('Product deleted')
      loadProducts()
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete product')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Products</h1>
          <p className="text-sm text-gray-500 mt-1">Manage your inventory</p>
        </div>
        <button onClick={openAdd} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Search products..." className="search-input text-sm py-2 pl-9" />
          </div>
          <select value={filterCategory} onChange={(e) => { setFilterCategory(e.target.value); setPage(1) }} className="input-field text-sm py-2 w-40">
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }} className="input-field text-sm py-2 w-36">
            <option value="">All Status</option>
            <option value="available">Available</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="card p-4 animate-pulse">
              <div className="w-full h-40 bg-gray-200 dark:bg-gray-800 rounded-lg mb-3" />
              <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-3/4 mb-2" />
              <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-1/2 mb-2" />
              <div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card p-12 text-center">
          <Package className="w-16 h-16 text-gray-200 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-500">No products found</h3>
          <button onClick={openAdd} className="btn-primary mt-4"><Plus className="w-4 h-4" /> Add Product</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {products.map((product) => (
              <div key={product.id} className="card overflow-hidden hover:shadow-md transition-shadow">
                <div className="h-40 bg-gray-50 dark:bg-[#0a0a0a] flex items-center justify-center overflow-hidden">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-12 h-12 text-gray-300" />
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between mb-1">
                    <h3 className="font-semibold text-gray-900 dark:text-gray-800 text-sm truncate">{product.name}</h3>
                    <Badge variant={product.status === 'available' ? 'success' : 'danger'}>
                      {product.status === 'available' ? 'In Stock' : 'Out of Stock'}
                    </Badge>
                  </div>
                  <p className="text-xs text-gray-500 mb-1">{product.itemNumber} | {product.brand}</p>
                  <p className="text-xs text-gray-500 mb-2">{product.category}</p>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-lg font-bold text-primary-600">{formatCurrency(product.discountPrice ?? product.sellingPrice)}</p>
                      {product.discountPrice && <p className="text-xs text-gray-400 line-through">{formatCurrency(product.sellingPrice)}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{product.stockQuantity}</p>
                      <p className="text-xs text-gray-500">in stock</p>
                    </div>
                  </div>
                  {product.stockQuantity <= product.reorderLevel && product.stockQuantity > 0 && (
                    <p className="text-xs text-amber-600 mt-2 font-medium">Low stock! Reorder at {product.reorderLevel}</p>
                  )}
                  <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                    <button onClick={() => openEdit(product)} className="btn-secondary py-1.5 px-3 text-xs flex-1"><Edit3 className="w-3 h-3" /> Edit</button>
                    <button onClick={() => handleDelete(product)} className="btn-danger py-1.5 px-3 text-xs flex-1"><Trash2 className="w-3 h-3" /> Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-4">
              <button disabled={page === 1} onClick={() => setPage(page - 1)} className="btn-secondary py-2 px-4 text-sm">Previous</button>
              <span className="flex items-center text-sm text-gray-500">Page {page} of {totalPages}</span>
              <button disabled={page === totalPages} onClick={() => setPage(page + 1)} className="btn-secondary py-2 px-4 text-sm">Next</button>
            </div>
          )}
        </>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editProduct ? 'Edit Product' : 'Add Product'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Item Number *</label>
              <input type="text" value={form.itemNumber} onChange={(e) => setForm({ ...form, itemNumber: e.target.value })} className="input-field text-sm" placeholder="Auto-generated if empty" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Barcode</label>
              <input type="text" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="input-field text-sm" placeholder="Optional" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Product Name *</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field text-sm" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
              <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field text-sm" list="categories" required />
              <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Brand *</label>
              <input type="text" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="input-field text-sm" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Selling Price (Rs) *</label>
              <input type="number" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} className="input-field text-sm" min="0" step="0.01" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Discount Price (Rs)</label>
              <input type="number" value={form.discountPrice} onChange={(e) => setForm({ ...form, discountPrice: e.target.value })} className="input-field text-sm" min="0" step="0.01" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cost Price (Rs) *</label>
              <input type="number" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} className="input-field text-sm" min="0" step="0.01" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="input-field text-sm">
                <option value="available">Available</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Stock Quantity *</label>
              <input type="number" value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })} className="input-field text-sm" min="0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reorder Level</label>
              <input type="number" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} className="input-field text-sm" min="0" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field text-sm" rows={3} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Product Image</label>
              <div className="flex items-center gap-4">
                <label className="btn-secondary cursor-pointer">
                  <Image className="w-4 h-4" /> Choose Image
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) { setImageFile(file); setImagePreview(URL.createObjectURL(file)) }
                  }} />
                </label>
                {(imagePreview || editProduct?.image) && (
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800">
                    <img src={imagePreview || editProduct?.image} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">
              {editProduct ? 'Update Product' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
