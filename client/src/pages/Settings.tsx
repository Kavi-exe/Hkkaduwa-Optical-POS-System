import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Modal } from '@/components/ui/modal'
import { Badge } from '@/components/ui/badge'
import {
  Settings2, User, Users, Shield, Key, Plus, Edit3, Trash2, X, Store,
} from 'lucide-react'

export default function Settings() {
  const { user } = useAuth()
  const [tab, setTab] = useState('profile')
  const [users, setUsers] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [showUserModal, setShowUserModal] = useState(false)
  const [editUser, setEditUser] = useState<any>(null)
  const [showCatModal, setShowCatModal] = useState(false)
  const [newCategory, setNewCategory] = useState('')

  // Profile
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwLoading, setPwLoading] = useState(false)

  useEffect(() => {
    if (tab === 'users' && user?.role === 'admin') loadUsers()
    if (tab === 'categories') loadCategories()
  }, [tab])

  const loadUsers = async () => {
    try {
      const data = await api.users.list()
      setUsers(data)
    } catch (err) { toast.error('Failed to load users') }
  }

  const loadCategories = async () => {
    try {
      const data = await api.categories.list()
      setCategories(data)
    } catch (err) { toast.error('Failed to load categories') }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match')
      return
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }
    setPwLoading(true)
    try {
      await api.auth.changePassword({ currentPassword, newPassword })
      toast.success('Password updated successfully')
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
    } catch (err: any) {
      toast.error(err.message || 'Failed to change password')
    } finally {
      setPwLoading(false)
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
        if (!data.username || !data.password || !data.fullName) {
          toast.error('Username, password, and name are required')
          return
        }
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
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete user')
    }
  }

  const handleAddCategory = async () => {
    if (!newCategory.trim()) return
    try {
      await api.categories.create({ name: newCategory })
      toast.success('Category added')
      setNewCategory('')
      loadCategories()
    } catch (err: any) {
      toast.error(err.message || 'Failed to add category')
    }
  }

  const handleDeleteCategory = async (id: number) => {
    try {
      await api.categories.delete(id)
      toast.success('Category deleted')
      loadCategories()
    } catch (err) {
      toast.error('Failed to delete category')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Manage your account and system settings</p>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        <button onClick={() => setTab('profile')} className={`px-4 py-2 text-sm font-medium rounded-lg ${tab === 'profile' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}><Key className="w-4 h-4 inline mr-1.5" />Password</button>
        {user?.role === 'admin' && (
          <>
            <button onClick={() => setTab('users')} className={`px-4 py-2 text-sm font-medium rounded-lg ${tab === 'users' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}><Users className="w-4 h-4 inline mr-1.5" />Users</button>
            <button onClick={() => setTab('categories')} className={`px-4 py-2 text-sm font-medium rounded-lg ${tab === 'categories' ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:text-gray-700'}`}><Store className="w-4 h-4 inline mr-1.5" />Categories</button>
          </>
        )}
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
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-field" required minLength={6} />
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
                      <button onClick={() => { setEditUser(u); setShowUserModal(true) }} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><Edit3 className="w-4 h-4" /></button>
                      <button onClick={() => handleDeleteUser(u.id)} className="p-2 rounded-lg hover:bg-gray-100 text-red-500"><Trash2 className="w-4 h-4" /></button>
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

      <Modal open={showUserModal} onClose={() => setShowUserModal(false)} title={editUser ? 'Edit User' : 'Add User'} size="md">
        <form onSubmit={handleUserSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Username *</label>
            <input name="username" defaultValue={editUser?.username || ''} className="input-field" required={!editUser} readOnly={!!editUser} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{editUser ? 'New Password (leave blank to keep)' : 'Password *'}</label>
            <input name="password" type="password" className="input-field" required={!editUser} minLength={6} />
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
    </div>
  )
}
