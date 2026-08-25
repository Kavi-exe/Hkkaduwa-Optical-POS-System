import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { formatCurrency } from '@/lib/utils'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, Legend,
} from 'recharts'
import {
  TrendingUp, DollarSign, BarChart3, Download, Calendar,
  Package, ShoppingCart,
} from 'lucide-react'
import toast from 'react-hot-toast'

const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

export default function RevenueReports() {
  const [tab, setTab] = useState('overview')
  const [dailySales, setDailySales] = useState<any[]>([])
  const [monthlyRevenue, setMonthlyRevenue] = useState<any[]>([])
  const [bestSelling, setBestSelling] = useState<any[]>([])
  const [profitData, setProfitData] = useState<any>(null)
  const [inventoryReport, setInventoryReport] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [d, m, b] = await Promise.all([
        api.dashboard.dailySales(),
        api.dashboard.monthlyRevenue(),
        api.dashboard.bestSelling(),
      ])
      setDailySales(d)
      setMonthlyRevenue(m)
      setBestSelling(b)
    } catch (err) {
      toast.error('Failed to load report data')
    } finally {
      setLoading(false)
    }
  }

  const loadProfit = async () => {
    try {
      const data = await api.reports.profit()
      setProfitData(data)
    } catch (err) {
      toast.error('Failed to load profit report')
    }
  }

  const loadInventory = async () => {
    try {
      const data = await api.reports.inventory()
      setInventoryReport(data)
    } catch (err) {
      toast.error('Failed to load inventory report')
    }
  }

  const handleTabChange = (newTab: string) => {
    setTab(newTab)
    if (newTab === 'profit' && !profitData) loadProfit()
    if (newTab === 'inventory' && !inventoryReport) loadInventory()
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-48 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <div key={i} className="card p-6 animate-pulse"><div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-1/2 mb-4" /><div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-3/4" /></div>)}
        </div>
        <div className="h-64 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse" />
      </div>
    )
  }

  const pieData = bestSelling.slice(0, 8).map((item: any) => ({
    name: item.product?.name || 'Unknown',
    value: item._sum?.quantity || 0,
  }))

  const summaryCards = [
    { label: 'Total Revenue (30d)', value: monthlyRevenue.reduce((s, m) => s + m.total, 0), icon: DollarSign, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Avg Daily Sales', value: dailySales.length > 0 ? dailySales.reduce((s, d) => s + d.total, 0) / dailySales.length : 0, icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Best Seller Count', value: bestSelling[0]?._sum?.quantity || 0, icon: ShoppingCart, color: 'text-purple-600', bg: 'bg-purple-50' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Reports & Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Revenue, profit, and inventory insights</p>
        </div>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {['overview', 'profit', 'inventory'].map((t) => (
          <button key={t} onClick={() => handleTabChange(t)} className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${tab === t ? 'bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900'}`}>
            {t === 'overview' ? 'Overview' : t === 'profit' ? 'Profit Analysis' : 'Inventory Report'}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {summaryCards.map((card) => {
              const Icon = card.icon
              return (
                <div key={card.label} className="card p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`p-2.5 rounded-lg ${card.bg}`}><Icon className={`w-5 h-5 ${card.color}`} /></div>
                  </div>
                  <p className="text-sm text-gray-500">{card.label}</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-800 mt-1">{formatCurrency(card.value)}</p>
                </div>
              )
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Daily Sales (Last 7 Days)</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySales}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickFormatter={(v) => new Date(v).toLocaleDateString('en', { month: 'short', day: 'numeric' })} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `Rs.${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Bar dataKey="total" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Monthly Revenue</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `Rs.${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                    <Line type="monotone" dataKey="total" stroke="#2563eb" strokeWidth={2} dot={{ fill: '#2563eb', r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Best Selling Products</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}>
                      {pieData.map((_entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Top Revenue Products</h3>
              <div className="space-y-3">
                {bestSelling.slice(0, 8).map((item: any, index: number) => (
                  <div key={item.productId} className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: COLORS[index % COLORS.length] }}>{index + 1}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-800 truncate">{item.product?.name || 'Unknown'}</p>
                      <p className="text-xs text-gray-500">Sold: {item._sum?.quantity || 0}</p>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-800">{formatCurrency(item._sum?.totalPrice || 0)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'profit' && profitData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="card p-6">
              <p className="text-sm text-gray-500">Total Revenue</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{formatCurrency(profitData.totalRevenue)}</p>
            </div>
            <div className="card p-6">
              <p className="text-sm text-gray-500">Total Cost</p>
              <p className="text-2xl font-bold text-red-600 mt-1">{formatCurrency(profitData.totalCost)}</p>
            </div>
            <div className="card p-6">
              <p className="text-sm text-gray-500">Total Profit</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{formatCurrency(profitData.totalProfit)}</p>
            </div>
            <div className="card p-6">
              <p className="text-sm text-gray-500">Profit Margin</p>
              <p className="text-2xl font-bold text-primary-600 mt-1">{profitData.profitMargin.toFixed(1)}%</p>
            </div>
          </div>

          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Product Profit Breakdown</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 font-medium text-gray-500">Product</th>
                    <th className="text-right py-2 font-medium text-gray-500">Qty Sold</th>
                    <th className="text-right py-2 font-medium text-gray-500">Revenue</th>
                    <th className="text-right py-2 font-medium text-gray-500">Cost</th>
                    <th className="text-right py-2 font-medium text-gray-500">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {profitData.productProfits?.map((p: any, i: number) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-2 text-gray-900 dark:text-gray-800">{p.name}</td>
                      <td className="text-right py-2">{p.quantity}</td>
                      <td className="text-right py-2">{formatCurrency(p.revenue)}</td>
                      <td className="text-right py-2">{formatCurrency(p.cost)}</td>
                      <td className="text-right py-2 font-medium text-green-600">{formatCurrency(p.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'inventory' && inventoryReport && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="card p-6"><p className="text-sm text-gray-500">Total Products</p><p className="text-2xl font-bold mt-1">{inventoryReport.summary.totalProducts}</p></div>
            <div className="card p-6"><p className="text-sm text-gray-500">Inventory Value</p><p className="text-2xl font-bold text-primary-600 mt-1">{formatCurrency(inventoryReport.summary.totalValue)}</p></div>
            <div className="card p-6"><p className="text-sm text-gray-500">Low Stock Items</p><p className="text-2xl font-bold text-amber-600 mt-1">{inventoryReport.summary.lowStockCount}</p></div>
            <div className="card p-6"><p className="text-sm text-gray-500">Out of Stock</p><p className="text-2xl font-bold text-red-600 mt-1">{inventoryReport.summary.outOfStockCount}</p></div>
          </div>

          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Inventory Status</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 font-medium text-gray-500">Product</th>
                    <th className="text-left py-2 font-medium text-gray-500">Item #</th>
                    <th className="text-right py-2 font-medium text-gray-500">Stock</th>
                    <th className="text-right py-2 font-medium text-gray-500">Reorder</th>
                    <th className="text-right py-2 font-medium text-gray-500">Value</th>
                    <th className="text-center py-2 font-medium text-gray-500">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryReport.products.map((p: any) => (
                    <tr key={p.id} className="border-b border-gray-100">
                      <td className="py-2 text-gray-900 dark:text-gray-800">{p.name}</td>
                      <td className="py-2 text-gray-500">{p.itemNumber}</td>
                      <td className={`text-right py-2 ${p.stockQuantity <= p.reorderLevel ? 'text-red-600 font-medium' : ''}`}>{p.stockQuantity}</td>
                      <td className="text-right py-2">{p.reorderLevel}</td>
                      <td className="text-right py-2">{formatCurrency(p.costPrice * p.stockQuantity)}</td>
                      <td className="text-center py-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${p.stockQuantity === 0 ? 'bg-red-100 text-red-800' : p.stockQuantity <= p.reorderLevel ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
                          {p.stockQuantity === 0 ? 'Out' : p.stockQuantity <= p.reorderLevel ? 'Low' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
