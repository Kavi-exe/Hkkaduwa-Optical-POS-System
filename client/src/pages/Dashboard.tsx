import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { formatCurrency } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, ShoppingCart, Package, FileText, AlertTriangle,
  DollarSign, CalendarDays, BarChart3, Eye,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import type { DashboardStats } from '@/types'

const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899']

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [dailySales, setDailySales] = useState<any[]>([])
  const [monthlyRevenue, setMonthlyRevenue] = useState<any[]>([])
  const [bestSelling, setBestSelling] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const [s, d, m, b] = await Promise.all([
        api.dashboard.stats(),
        api.dashboard.dailySales(),
        api.dashboard.monthlyRevenue(),
        api.dashboard.bestSelling(),
      ])
      setStats(s)
      setDailySales(d)
      setMonthlyRevenue(m)
      setBestSelling(b)
    } catch (err) {
      console.error('Dashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="card p-6"><div className="h-4 bg-gray-200 dark:bg-gray-800 rounded w-1/2 mb-4" /><div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-3/4" /></div>
        ))}
      </div>
    )
  }

  const cards = [
    { label: "Today's Sales", value: stats?.todaySales || 0, icon: DollarSign, color: 'text-green-600', bg: 'bg-green-50', isCurrency: true },
    { label: 'Monthly Revenue', value: stats?.monthlyRevenue || 0, icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-50', isCurrency: true },
    { label: 'Total Products', value: stats?.totalProducts || 0, icon: Package, color: 'text-purple-600', bg: 'bg-purple-50', isCurrency: false },
    { label: 'Total Invoices', value: stats?.totalInvoices || 0, icon: FileText, color: 'text-orange-600', bg: 'bg-orange-50', isCurrency: false },
  ]

  const pieData = bestSelling.slice(0, 6).map((item: any) => ({
    name: item.product?.name || 'Unknown',
    value: item._sum?.quantity || 0,
  }))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Overview of your optical shop</p>
        </div>
        <div className="flex gap-2">
          {stats && stats.lowStockItems > 0 && (
            <button onClick={() => navigate('/products')} className="btn-secondary text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              {stats.lowStockItems} Low Stock
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="card p-6 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className={`p-2.5 rounded-lg ${card.bg}`}>
                  <Icon className={`w-5 h-5 ${card.color}`} />
                </div>
              </div>
              <p className="text-sm text-gray-500">{card.label}</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{card.isCurrency ? formatCurrency(card.value) : card.value.toLocaleString()}</p>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Low Stock Alert */}
        {stats && stats.lowStockItems > 0 && (
          <div className="card p-6 lg:col-span-3">
            <div className="flex items-center gap-3 text-amber-600 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-semibold">Low Stock Alert</span>
              <Badge variant="warning">{stats.lowStockItems} items need reordering</Badge>
            </div>
            <button onClick={() => navigate('/products')} className="text-sm text-primary-600 hover:underline">View Products</button>
          </div>
        )}

        {/* Daily Sales Chart */}
        <div className="card p-6 lg:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <CalendarDays className="w-5 h-5 text-gray-500" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Daily Sales (Last 7 Days)</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} tickFormatter={(v) => new Date(v).toLocaleDateString('en', { weekday: 'short' })} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `Rs.${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                <Line type="monotone" dataKey="total" stroke="#2563eb" strokeWidth={2} dot={{ fill: '#2563eb' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Best Selling Products */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-5 h-5 text-gray-500" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Best Sellers</h3>
          </div>
          {pieData.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {pieData.map((_entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-8">No sales data yet</p>
          )}
        </div>

        {/* Monthly Revenue Chart */}
        <div className="card p-6 lg:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-gray-500" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Monthly Revenue</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `Rs.${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                <Bar dataKey="total" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Sales */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-4">
            <ShoppingCart className="w-5 h-5 text-gray-500" />
            <h3 className="font-semibold text-gray-900 dark:text-white">Recent Sales</h3>
          </div>
          <div className="space-y-3">
            {stats?.recentSales?.length ? stats.recentSales.map((sale: any) => (
              <div key={sale.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-[#111111]">
                  <div className="w-10 h-10 bg-gray-100 dark:bg-[#111111] rounded-lg flex items-center justify-center text-xs text-gray-500 font-medium">
                  {sale.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{sale.name}</p>
                  <p className="text-xs text-gray-500">x{sale.quantity}</p>
                </div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{formatCurrency(sale.price)}</p>
              </div>
            )) : (
              <p className="text-sm text-gray-500 text-center py-4">No recent sales</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
