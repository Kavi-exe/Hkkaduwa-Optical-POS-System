import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { formatCurrency, formatDateTime, getStatusColor } from '@/lib/utils'
import toast from 'react-hot-toast'
import { Modal } from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import ReceiptTemplate from '@/components/ReceiptTemplate'
import { useAuth } from '@/contexts/AuthContext'
import {
  Search, FileText, Eye, Printer, Copy, RotateCcw, Filter, X, Calendar,
} from 'lucide-react'

export default function InvoiceHistory() {
  const { user } = useAuth()
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [filterDate, setFilterDate] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null)
  const [showReceipt, setShowReceipt] = useState(false)
  const [showFilter, setShowFilter] = useState(false)

  useEffect(() => { loadInvoices() }, [page, search, filterDate, startDate, endDate])

  const loadInvoices = async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = { page: page.toString(), limit: '15' }
      if (search) params.search = search

      const now = new Date()
      let sDate = '', eDate = ''

      switch (filterDate) {
        case 'today':
          sDate = now.toISOString().split('T')[0]
          eDate = sDate
          break
        case 'yesterday': {
          const yest = new Date(now)
          yest.setDate(yest.getDate() - 1)
          sDate = yest.toISOString().split('T')[0]
          eDate = sDate
          break
        }
        case 'week': {
          const weekStart = new Date(now)
          weekStart.setDate(weekStart.getDate() - weekStart.getDay())
          sDate = weekStart.toISOString().split('T')[0]
          eDate = now.toISOString().split('T')[0]
          break
        }
        case 'month':
          sDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]
          eDate = now.toISOString().split('T')[0]
          break
        case 'custom':
          if (startDate) sDate = startDate
          if (endDate) eDate = endDate
          break
      }

      if (sDate) params.startDate = sDate
      if (eDate) params.endDate = eDate

      const res = await api.invoices.list(params)
      setInvoices(res.invoices)
      setTotalPages(res.pagination.totalPages)
    } catch (err) {
      toast.error('Failed to load invoices')
    } finally {
      setLoading(false)
    }
  }

  const viewInvoice = async (invoice: any) => {
    try {
      const full = await api.invoices.get(invoice.id)
      setSelectedInvoice(full)
      setShowReceipt(true)
    } catch (err) {
      toast.error('Failed to load invoice')
    }
  }

  const duplicateInvoice = async (original: any) => {
    if (!window.confirm('Create a duplicate of this invoice?')) return
    try {
      await api.invoices.create({
        customerName: original.customer?.name || '',
        items: original.items.map((item: any) => ({
          productId: item.productId,
          quantity: item.quantity,
          discount: item.discount,
        })),
        discount: original.discount,
        paymentMethod: original.paymentMethod,
      })
      toast.success('Invoice duplicated')
      loadInvoices()
    } catch (err: any) {
      toast.error(err.message || 'Failed to duplicate invoice')
    }
  }

  const refundInvoice = async (id: number) => {
    if (!window.confirm('Refund this invoice? Stock will be restored.')) return
    try {
      await api.invoices.refund(id)
      toast.success('Invoice refunded')
      loadInvoices()
    } catch (err: any) {
      toast.error(err.message || 'Failed to refund invoice')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Invoice History</h1>
          <p className="text-sm text-gray-500 mt-1">View and manage all invoices</p>
        </div>
        <button onClick={() => setShowFilter(!showFilter)} className="btn-secondary">
          <Filter className="w-4 h-4" /> Filters
        </button>
      </div>

      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Search by invoice number or customer..." className="search-input text-sm py-2 pl-9" />
          </div>
          {(showFilter || filterDate !== 'all') && (
            <div className="flex flex-wrap items-center gap-2">
              <select value={filterDate} onChange={(e) => { setFilterDate(e.target.value); setPage(1); if (e.target.value !== 'custom') { setStartDate(''); setEndDate('') } }} className="input-field text-sm py-2 w-36">
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
              {filterDate === 'custom' && (
                <>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field text-sm py-2 w-36" />
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field text-sm py-2 w-36" />
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">{[...Array(5)].map((_, i) => (
          <div key={i} className="card p-6 animate-pulse"><div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-3/4 mb-2" /><div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-1/2" /></div>
        ))}</div>
      ) : invoices.length === 0 ? (
        <div className="card p-12 text-center">
          <FileText className="w-16 h-16 text-gray-200 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-500">No invoices found</h3>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {invoices.map((invoice) => (
              <div key={invoice.id} className="card p-4 hover:shadow-md transition-shadow">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono font-bold text-gray-900 dark:text-gray-800">{invoice.invoiceNumber}</span>
                      <Badge variant={invoice.status === 'completed' ? 'success' : invoice.status === 'refunded' ? 'warning' : 'default'}>{invoice.status}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                      <span>{formatDateTime(invoice.createdAt)}</span>
                      <span>By: {invoice.user?.fullName || 'N/A'}</span>
                      {invoice.customer && <span>Customer: {invoice.customer.name}</span>}
                      <span>{invoice.items?.length || 0} items</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-lg font-bold text-gray-900 dark:text-gray-800">{formatCurrency(invoice.grandTotal)}</p>
                      {invoice.discount > 0 && <p className="text-xs text-green-600">-{formatCurrency(invoice.discount)} discount</p>}
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => viewInvoice(invoice)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-gray-500" title="View"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => duplicateInvoice(invoice)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-gray-500" title="Duplicate"><Copy className="w-4 h-4" /></button>
                      {invoice.status === 'completed' && (
                        <button onClick={() => refundInvoice(invoice.id)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-amber-600" title="Refund">
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                    </div>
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

      {showReceipt && selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm max-h-[90vh] overflow-y-auto">
            <ReceiptTemplate invoice={selectedInvoice} user={user} onClose={() => { setShowReceipt(false); setSelectedInvoice(null) }} />
          </div>
        </div>
      )}
    </div>
  )
}
