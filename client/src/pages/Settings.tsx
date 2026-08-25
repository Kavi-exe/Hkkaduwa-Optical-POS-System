import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Modal } from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/utils'
import {
  Key, Users, Store, Shield, Plus, Edit3, Trash2, X, Save, Download, History, AlertTriangle,
} from 'lucide-react'
import type { AuditLog } from '@/types'

export default function Settings() {
  const { user } = useAuth()
  const [tab, setTab] = useState('profile')
  const [users, setUsers] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [showUserModal, setShowUserModal] = useState(false)
  const [editUser, setEditUser] = useState<any>(null)
  const [newCategory, setNewCategory] = useState('')

  // Profile
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwLoading, setPwLoading] = useState(false)

  // Store settings
  const [settings, setSettings] = useState<any>(null)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [settingsSaving, setSettingsSaving] = useState(false)

  // Audit log
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  // Danger zone (destructive resets)
  const [dangerAction, setDangerAction] = useState<null | 'dashboard' | 'invoices'>(null)
  const [dangerText, setDangerText] = useState('')
  const [dangerLoading, setDangerLoading] = useState(false)

  useEffect(() => {
    if (tab === 'users' && user?.role === 'admin') loadUsers()
    if (tab === 'categories') loadCategories()
    if (tab === 'store') loadSettings()
    if (tab === 'audit' && user?.role === 'admin') loadAudit()
  }, [tab])

  const loadUsers = async () => {
    try { setUsers(await api.users.list()) } catch { toast.error('Failed to load users') }
  }

  const loadCategories = async () => {
    try { setCategories(await api.categories.list()) } catch { toast.error('Failed to load categories') }
  }

  const loadSettings = async () => {
    setSettingsLoading(true)
    try { setSettings(await api.settings.get()) } catch { toast.error('Failed to load store settings') } finally { setSettingsLoading(false) }
  }

  const loadAudit = async () => {
    setLogsLoading(true)
    try {
      const res = await api.audit.list({ limit: '50' })
      setLogs(res.logs)
    } catch { toast.error('Failed to load audit log') } finally { setLogsLoading(false) }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) { toast.error('Passwords do not match'); return }
    if (newPassword.length < 8) { toast.error('Password must be at least 8 characters'); return }
    setPwLoading(true)
    try {
      await api.auth.changePassword({ currentPassword, newPassword })
      toast.success('Password updated successfully')
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
    } catch (err: any) {
      toast.error(err.message || 'Failed to change password')
    } finally { setPwLoading(false) }
  }

  const handleSettingsSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setSettingsSaving(true)
    try {
      const updated = await api.settings.update({
        name: settings.name,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        currency: settings.currency,
        taxEnabled: settings.taxEnabled,
        taxRate: Number(settings.taxRate) || 0,
        receiptFooter: settings.receiptFooter,
      })
      setSettings(updated)
      toast.success('Store settings saved')
    } catch (err: any) {
      toast.error(err.message || 'Failed to save settings')
    } finally { setSettingsSaving(false) }
  }

  const handleBackup = async () => {
    try {
      const token = localStorage.getItem('token')
      const res = await fetch('/api/backup', { headers: { Authorization: `Bearer ${token}` } })
      if (res.status === 401) {
        localStorage.removeItem('token')
        window.dispatchEvent(new Event('auth:unauthorized'))
        return
      }
      if (!res.ok) throw new Error('Backup failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `pos-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Backup downloaded')
    } catch (err: any) {
      toast.error(err.message || 'Failed to create backup')
    }
  }

  const handleDangerConfirm = async () => {
    if (!dangerAction) return
    if (dangerText !== 'RESET') {
      toast.error('Type RESET to confirm')
      return
    }
    setDangerLoading(true)
    try {
      if (dangerAction === 'dashboard') {
        const res = await api.settings.resetDashboard()
        toast.success(res.message || 'Dashboard reset')
      } else {
        const res = await api.settings.resetInvoices()
        toast.success(res.message || 'Invoice history reset')
      }
      setDangerAction(null)
      setDangerText('')
    } catch (err: any) {
      toast.error(err.message || 'Reset failed')
    } finally {
      setDangerLoading(false)
    }
  }

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.target as HTMLFormElement
    const elements = form.elements as any
    const data = {
      username: elements.username.value,
      password: elements.password.value,
      fullName: elements.fullName.value,
      email: elements.email.value,
      phone: elements.phone.value,
      role: elements.role.value,
    }

    try {
      if (editUser) {
        const updateData: any = { fullName: data.fullName, email: data.email, phone: data.phone, role: data.role }
        if (data.password) updateData.password = data.password
        await api.users.update(editUser.id, updateData)
        toast.success('User updated')
      } else {
        if (!data.username || !data.password || !data.fullName) { toast.error('Username, password, and name are required'); return }
        await api.users.create(data)
        toast.success('User created')
      }
      setShowUserModal(false)
      loadUsers()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save user')
    }
  }

  const handleDeleteUser = async (userId: number) => {
    if (!window.confirm('Delete this user?')) return
    try {
      await api.users.delete(userId)
      toast.success('User deleted')
      loadUsers()
    } catch (err: any) { toast.error(err.message || 'Failed to delete user') }
  }

  const handleAddCategory = async () => {
    if (!newCategory.trim()) return
    try {
      await api.categories.create({ name: newCategory })
      toast.success('Category added')
      setNewCategory('')
      loadCategories()
    } catch (err: any) { toast.error(err.message || 'Failed to add category') }
  }

  const handleDeleteCategory = async (id: number) => {
    try {
      await api.categories.delete(id)
      toast.success('Category deleted')
      loadCategories()
    } catch { toast.error('Failed to delete category') }
  }

  const field = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setSettings((s: any) => ({ ...s, [name]: value }))
  }

  const tabs: { id: string; label: string; icon: any; adminOnly?: boolean }[] = [
    { id: 'profile', label: 'Password', icon: Key },
    { id: 'store', label: 'Store Settings', icon: Store, adminOnly: true },
    { id: 'users', label: 'Users', icon: Users, adminOnly: true },
    { id: 'categories', label: 'Categories', icon: Shield, adminOnly: true },
    { id: 'audit', label: 'Audit Log', icon: History, adminOnly: true },
  ]

  const visibleTabs = tabs.filter((t) => !t.adminOnly || user?.role === 'admin')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Manage your account, store, and system settings</p>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2 flex-wrap">
        {visibleTabs.map((t) => {
          const Icon = t.icon
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2 text-sm font-medium rounded-lg ${tab === t.id ? 'bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              <Icon className="w-4 h-4 inline mr-1.5" />{t.label}
            </button>
          )
        })}
      </div>

      {tab === 'profile' && (
        <div className="max-w-md">
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Change Password</h3>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Current Password</label>
                <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-field" required minLength={8} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Confirm New Password</label>
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input-field" required />
              </div>
              <button type="submit" disabled={pwLoading} className="btn-primary w-full">
                {pwLoading ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'store' && (
        <div className="max-w-3xl space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Store Information</h3>
            {settingsLoading ? (
              <p className="text-sm text-gray-500">Loading...</p>
            ) : settings ? (
              <form onSubmit={handleSettingsSave} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Store Name</label>
                  <input name="name" value={settings.name || ''} onChange={field} className="input-field" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                  <input name="address" value={settings.address || ''} onChange={field} className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input name="phone" value={settings.phone || ''} onChange={field} className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input name="email" type="email" value={settings.email || ''} onChange={field} className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Currency Symbol</label>
                  <input name="currency" value={settings.currency || 'Rs'} onChange={field} className="input-field" maxLength={10} />
                </div>
                <button type="submit" disabled={settingsSaving} className="btn-primary w-full">
                  <Save className="w-4 h-4" /> {settingsSaving ? 'Saving...' : 'Save Settings'}
                </button>
              </form>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-4">Tax</h3>
              {settings ? (
                <div className="space-y-4">
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={settings.taxEnabled}
                      onChange={(e) => setSettings((s: any) => ({ ...s, taxEnabled: e.target.checked }))}
                      className="w-4 h-4 accent-primary-600"
                    />
                    Apply tax on sales automatically
                  </label>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Tax Rate (%)</label>
                    <input
                      type="number"
                      value={settings.taxRate}
                      onChange={(e) => setSettings((s: any) => ({ ...s, taxRate: e.target.value }))}
                      className="input-field"
                      min="0"
                      max="100"
                      step="0.01"
                      disabled={!settings.taxEnabled}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Footer</label>
                    <textarea
                      value={settings.receiptFooter || ''}
                      onChange={(e) => setSettings((s: any) => ({ ...s, receiptFooter: e.target.value }))}
                      className="input-field min-h-[80px]"
                      placeholder="Thank you for your business!"
                    />
                  </div>
                  <button type="button" onClick={handleSettingsSave} disabled={settingsSaving} className="btn-secondary w-full">
                    <Save className="w-4 h-4" /> Save Tax & Receipt
                  </button>
                </div>
              ) : null}
            </div>

            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-gray-800 mb-2">Data Backup</h3>
              <p className="text-sm text-gray-500 mb-4">Download a full JSON export of your products, invoices, customers, and settings.</p>
              <button onClick={handleBackup} className="btn-primary w-full">
                <Download className="w-4 h-4" /> Download Backup
              </button>
            </div>
          </div>
        </div>

          <div className="card p-6 border border-red-200 dark:border-red-900">
            <h3 className="font-semibold text-red-600 dark:text-red-400 mb-1">Danger Zone</h3>
            <p className="text-sm text-gray-500 mb-4">Permanently delete sales data. These actions cannot be undone.</p>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 dark:border-gray-800 p-3">
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-200">Reset Dashboard</p>
                  <p className="text-xs text-gray-500 mt-0.5">Clears all sales analytics — stats, charts, recent sales and best sellers.</p>
                </div>
                <button type="button" onClick={() => setDangerAction('dashboard')} className="btn-danger shrink-0">Reset</button>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 dark:border-gray-800 p-3">
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-200">Reset Invoice History</p>
                  <p className="text-xs text-gray-500 mt-0.5">Deletes all invoices, revenue logs and sale records.</p>
                </div>
                <button type="button" onClick={() => setDangerAction('invoices')} className="btn-danger shrink-0">Reset</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">{users.length} users</p>
            <button onClick={() => { setEditUser(null); setShowUserModal(true) }} className="btn-primary"><Plus className="w-4 h-4" /> Add User</button>
          </div>
          <div className="space-y-3">
            {users.map((u) => (
              <div key={u.id} className="card p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
                    <span className="text-sm font-bold text-primary-600">{u.fullName?.charAt(0)?.toUpperCase()}</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900 dark:text-gray-800">{u.fullName}</p>
                    <p className="text-xs text-gray-500">@{u.username} | {u.role}</p>
                    {u.email && <p className="text-xs text-gray-400">{u.email}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={u.isActive ? 'success' : 'danger'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
                  {user?.id !== u.id && (
                    <>
                      <button onClick={() => { setEditUser(u); setShowUserModal(true) }} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-gray-500"><Edit3 className="w-4 h-4" /></button>
                      <button onClick={() => handleDeleteUser(u.id)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 text-red-500"><Trash2 className="w-4 h-4" /></button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="max-w-md">
          <div className="flex gap-2 mb-4">
            <input type="text" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()} placeholder="New category name" className="input-field" />
            <button onClick={handleAddCategory} className="btn-primary"><Plus className="w-4 h-4" /> Add</button>
          </div>
          <div className="space-y-2">
            {categories.map((cat) => (
              <div key={cat.id} className="card p-3 flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-800">{cat.name}</span>
                <button onClick={() => handleDeleteCategory(cat.id)} className="text-red-400 hover:text-red-600 p-1"><X className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">{logs.length} recent activities</p>
            <button onClick={loadAudit} className="btn-secondary"><History className="w-4 h-4" /> Refresh</button>
          </div>
          {logsLoading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-100">
                    <th className="p-3 font-medium">Time</th>
                    <th className="p-3 font-medium">User</th>
                    <th className="p-3 font-medium">Action</th>
                    <th className="p-3 font-medium">Entity</th>
                    <th className="p-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr><td colSpan={5} className="p-6 text-center text-gray-400">No activity recorded yet.</td></tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="border-b border-gray-50">
                        <td className="p-3 whitespace-nowrap text-gray-500">{formatDateTime(log.createdAt)}</td>
                        <td className="p-3">{log.user?.fullName || log.user?.username || 'System'}</td>
                        <td className="p-3"><Badge variant="info">{log.action}</Badge></td>
                        <td className="p-3 text-gray-600">{log.entityType}{log.entityId ? ` #${log.entityId}` : ''}</td>
                        <td className="p-3 text-gray-500 max-w-[240px] truncate">{log.details || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal open={showUserModal} onClose={() => setShowUserModal(false)} title={editUser ? 'Edit User' : 'Add User'} size="md">
        <form onSubmit={handleUserSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Username *</label>
            <input name="username" defaultValue={editUser?.username || ''} className="input-field" required={!editUser} readOnly={!!editUser} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{editUser ? 'New Password (leave blank to keep)' : 'Password *'}</label>
            <input name="password" type="password" className="input-field" required={!editUser} minLength={8} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
            <input name="fullName" defaultValue={editUser?.fullName || ''} className="input-field" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input name="email" type="email" defaultValue={editUser?.email || ''} className="input-field" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
            <input name="phone" defaultValue={editUser?.phone || ''} className="input-field" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
            <select name="role" defaultValue={editUser?.role || 'cashier'} className="input-field">
              <option value="cashier">Cashier</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button type="button" onClick={() => setShowUserModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editUser ? 'Update User' : 'Create User'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={dangerAction !== null} onClose={() => { setDangerAction(null); setDangerText('') }} title="Confirm Reset" size="sm">
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg bg-red-50 dark:bg-red-950/40 p-4">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="text-sm text-gray-700 dark:text-gray-300">
              {dangerAction === 'dashboard' ? (
                <p>This will permanently delete <strong>all sales analytics</strong> — dashboard stats, charts, recent sales and best sellers — and restart invoice numbering.</p>
              ) : (
                <p>This will permanently delete <strong>all invoices</strong>, revenue logs and sale records, and restart invoice numbering.</p>
              )}
              <p className="mt-2 text-gray-500">Product stock will <strong>not</strong> be changed. This cannot be undone.</p>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Type <span className="font-bold text-red-600">RESET</span> to confirm
            </label>
            <input
              type="text"
              value={dangerText}
              onChange={(e) => setDangerText(e.target.value)}
              className="input-field"
              placeholder="RESET"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button type="button" onClick={() => { setDangerAction(null); setDangerText('') }} className="btn-secondary">Cancel</button>
            <button
              type="button"
              onClick={handleDangerConfirm}
              disabled={dangerLoading || dangerText !== 'RESET'}
              className="btn-danger"
            >
              {dangerLoading ? 'Resetting...' : 'Reset'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
