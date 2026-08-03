import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import LoginPage from './pages/Login'
import Dashboard from './pages/Dashboard'
import POSPage from './pages/POS'
import ProductsPage from './pages/Products'
import PrescriptionsPage from './pages/Prescriptions'
import InvoiceHistory from './pages/InvoiceHistory'
import RevenueReports from './pages/RevenueReports'
import Settings from './pages/Settings'
import Layout from './components/Layout'
import LoadingScreen from './components/LoadingScreen'

function ProtectedRoute({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />

  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/pos" replace />
  }

  return <>{children}</>
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="pos" element={<POSPage />} />
        <Route path="products" element={<ProtectedRoute adminOnly><ProductsPage /></ProtectedRoute>} />
        <Route path="prescriptions" element={<PrescriptionsPage />} />
        <Route path="invoices" element={<InvoiceHistory />} />
        <Route path="reports" element={<ProtectedRoute adminOnly><RevenueReports /></ProtectedRoute>} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
