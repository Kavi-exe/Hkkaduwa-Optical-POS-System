import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'
import { Modal } from '@/components/ui/modal'
import { Plus, Search, Edit3, Trash2, Printer, Eye, History, FileSearch } from 'lucide-react'

const emptyForm = {
  patientName: '', patientAge: '', customerId: '', invoiceNumber: '', date: '',
  odSphere: '', odCylinder: '', odAxis: '',
  osSphere: '', osCylinder: '', osAxis: '',
  addValue: '', pd: '', notes: '', optician: '',
}

const fmtRx = (value: number | null | undefined): string => (value === null || value === undefined ? '—' : String(value))

const escapeHtml = (value: string | number | null | undefined): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const toLocalDate = (value: string | Date | null | undefined): string => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export default function PrescriptionsPage() {
  const { user, store } = useAuth()
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [editRx, setEditRx] = useState<any>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [saving, setSaving] = useState(false)
  const [lookupId, setLookupId] = useState('')
  const [viewRx, setViewRx] = useState<any>(null)
  const [viewHistory, setViewHistory] = useState<any[]>([])
  const [viewLoading, setViewLoading] = useState(false)

  useEffect(() => { loadPrescriptions() }, [page, search])
  useEffect(() => { loadCustomers() }, [])

  const loadPrescriptions = async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = { page: page.toString(), limit: '15' }
      if (search) params.search = search
      const res = await api.prescriptions.list(params)
      setPrescriptions(res.prescriptions)
      setTotalPages(res.pagination.totalPages)
    } catch (err) {
      toast.error('Failed to load prescriptions')
    } finally {
      setLoading(false)
    }
  }

  const loadCustomers = async () => {
    try {
      const res = await api.customers.list({ limit: '200' })
      setCustomers(res.customers)
    } catch (err) {}
  }

  const openAdd = () => {
    setEditRx(null)
    setForm({ ...emptyForm })
    setShowModal(true)
  }

  const openEdit = (rx: any) => {
    setEditRx(rx)
    setForm({
      patientName: rx.patientName || '',
      patientAge: rx.patientAge != null ? rx.patientAge.toString() : '',
      customerId: rx.customerId ? rx.customerId.toString() : '',
      invoiceNumber: rx.invoice?.invoiceNumber || '',
      date: toLocalDate(rx.date),
      odSphere: rx.odSphere != null ? rx.odSphere.toString() : '',
      odCylinder: rx.odCylinder != null ? rx.odCylinder.toString() : '',
      odAxis: rx.odAxis != null ? rx.odAxis.toString() : '',
      osSphere: rx.osSphere != null ? rx.osSphere.toString() : '',
      osCylinder: rx.osCylinder != null ? rx.osCylinder.toString() : '',
      osAxis: rx.osAxis != null ? rx.osAxis.toString() : '',
      addValue: rx.addValue != null ? rx.addValue.toString() : '',
      pd: rx.pd != null ? rx.pd.toString() : '',
      notes: rx.notes || '',
      optician: rx.optician || '',
    })
    setShowModal(true)
  }

  const openView = async (rx: any) => {
    setViewRx(rx)
    setViewHistory([])
    setViewLoading(true)
    try {
      const res = await api.prescriptions.history(rx.id)
      setViewRx(res.prescription)
      setViewHistory(res.history)
    } catch (err) {
      toast.error('Failed to load prescription history')
    } finally {
      setViewLoading(false)
    }
  }

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    const id = lookupId.trim()
    if (!id) {
      toast.error('Enter a prescription ID')
      return
    }
    try {
      const rx = await api.prescriptions.getByNumber(id)
      openView(rx)
    } catch (err: any) {
      toast.error(err.message || 'Prescription not found')
    }
  }

  const historyLabel = (action: string) => {
    switch (action) {
      case 'prescription.create': return 'Created'
      case 'prescription.update': return 'Updated'
      case 'prescription.delete': return 'Deleted'
      default: return action
    }
  }

  const detailsText = (details: string | null | undefined): string => {
    if (!details) return ''
    try {
      const parsed = JSON.parse(details)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.entries(parsed).map(([key, value]) => `${key}: ${String(value)}`).join(' · ')
      }
      return typeof parsed === 'string' ? parsed : String(parsed)
    } catch {
      return details
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.patientName.trim()) {
      toast.error('Patient name is required')
      return
    }

    setSaving(true)
    try {
      let invoiceId: number | null = null
      if (form.invoiceNumber.trim()) {
        const inv = await api.invoices.getByNumber(form.invoiceNumber.trim())
        invoiceId = inv.id
      }

      const payload: any = {
        patientName: form.patientName.trim(),
        patientAge: form.patientAge !== '' ? Number(form.patientAge) : null,
        customerId: form.customerId !== '' ? Number(form.customerId) : null,
        invoiceId,
        date: form.date ? new Date(`${form.date}T00:00:00`).toISOString() : undefined,
        odSphere: form.odSphere !== '' ? Number(form.odSphere) : null,
        odCylinder: form.odCylinder !== '' ? Number(form.odCylinder) : null,
        odAxis: form.odAxis !== '' ? Number(form.odAxis) : null,
        osSphere: form.osSphere !== '' ? Number(form.osSphere) : null,
        osCylinder: form.osCylinder !== '' ? Number(form.osCylinder) : null,
        osAxis: form.osAxis !== '' ? Number(form.osAxis) : null,
        addValue: form.addValue !== '' ? Number(form.addValue) : null,
        pd: form.pd !== '' ? Number(form.pd) : null,
        notes: form.notes.trim() || null,
        optician: form.optician.trim() || null,
      }

      if (editRx) {
        await api.prescriptions.update(editRx.id, payload)
        toast.success('Prescription updated')
      } else {
        await api.prescriptions.create(payload)
        toast.success('Prescription saved')
      }
      setShowModal(false)
      loadPrescriptions()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save prescription')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (rx: any) => {
    if (!window.confirm(`Delete prescription for ${rx.patientName}? This cannot be undone.`)) return
    try {
      await api.prescriptions.delete(rx.id)
      toast.success('Prescription deleted')
      loadPrescriptions()
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete prescription')
    }
  }

  const handlePrint = (rx: any) => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      window.print()
      return
    }

    const storeName = escapeHtml(store?.name || 'Hikkaduwa Opticals')
    const storeAddress = escapeHtml(store?.address || '')
    const storePhone = store?.phone ? `Tel: ${escapeHtml(store.phone)}` : ''
    const logoUrl = `${window.location.origin}/logo.png`
    const age = rx.patientAge != null ? ` (${escapeHtml(rx.patientAge)})` : ''
    const patientName = escapeHtml(rx.patientName)
    const customerName = escapeHtml(rx.customer?.name || '')
    const notes = escapeHtml(rx.notes)
    const optician = escapeHtml(rx.optician)

    printWindow.document.write(`
      <html>
        <head>
          <title>Prescription - ${patientName}</title>
          <style>
            @page { margin: 15mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 13px; color: #111; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 14px; }
            .header img { max-height: 60px; margin-bottom: 4px; }
            .header h1 { margin: 0; font-size: 20px; }
            .header p { margin: 2px 0; font-size: 11px; color: #333; }
            .meta { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 12px; }
            .meta p { margin: 2px 0; }
            table.rx { width: 100%; border-collapse: collapse; margin: 14px 0; }
            table.rx th, table.rx td { border: 1px solid #000; padding: 8px; text-align: center; }
            table.rx th { background: #f0f0f0; }
            table.rx .label { text-align: left; }
            .notes { margin-top: 12px; }
            .sign { margin-top: 48px; display: flex; justify-content: space-between; }
            .sign p { border-top: 1px solid #000; width: 200px; text-align: center; padding-top: 6px; }
            .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #666; }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${logoUrl}" alt="logo" onerror="this.style.display='none'" />
            <h1>${storeName}</h1>
            ${storeAddress ? `<p>${storeAddress}</p>` : ''}
            ${storePhone ? `<p>${storePhone}</p>` : ''}
          </div>
          <div class="meta">
            <p><strong>Patient:</strong> ${patientName}${age}</p>
            <p><strong>Date:</strong> ${formatDate(rx.date)}</p>
          </div>
          ${customerName ? `<p><strong>Customer:</strong> ${customerName}</p>` : ''}
          <table class="rx">
            <tr><th></th><th>OD (Right)</th><th>OS (Left)</th></tr>
            <tr><td class="label">Sphere (SPH)</td><td>${fmtRx(rx.odSphere)}</td><td>${fmtRx(rx.osSphere)}</td></tr>
            <tr><td class="label">Cylinder (CYL)</td><td>${fmtRx(rx.odCylinder)}</td><td>${fmtRx(rx.osCylinder)}</td></tr>
            <tr><td class="label">Axis (AX)</td><td>${fmtRx(rx.odAxis)}</td><td>${fmtRx(rx.osAxis)}</td></tr>
            <tr><td class="label">ADD</td><td>${fmtRx(rx.addValue)}</td><td>${fmtRx(rx.addValue)}</td></tr>
            <tr><td class="label">PD (mm)</td><td colspan="2">${fmtRx(rx.pd)}</td></tr>
          </table>
          ${notes ? `<div class="notes"><strong>Notes:</strong> ${notes}</div>` : ''}
          ${optician ? `<div class="notes"><strong>Optician:</strong> ${optician}</div>` : ''}
          <div class="sign">
            <p>Optician</p>
            <p>Patient Signature</p>
          </div>
          <div class="footer">This is a computer generated prescription. Please retain for future reference.</div>
          <script>window.print(); window.onafterprint = () => window.close();</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  const rxSummary = (rx: any) => {
    const parts: string[] = []
    if (rx.odSphere != null || rx.osSphere != null) {
      parts.push(`OD ${rx.odSphere ?? '—'} / OS ${rx.osSphere ?? '—'}`)
    }
    if (rx.addValue != null) parts.push(`ADD ${rx.addValue}`)
    if (parts.length === 0) return 'No Rx details'
    return parts.join('  ·  ')
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-800">Prescriptions</h1>
          <p className="text-sm text-gray-500 mt-1">Record and print optical prescriptions</p>
        </div>
        <button onClick={openAdd} className="btn-primary">
          <Plus className="w-4 h-4" /> New Prescription
        </button>
      </div>

      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Search by Rx ID, patient or customer..." className="search-input text-sm py-2 pl-9" />
          </div>
          <form onSubmit={handleLookup} className="flex gap-2">
            <div className="relative flex-1 sm:w-64">
              <FileSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder="View by Rx ID e.g. RX-20260803-0001" className="search-input text-sm py-2 pl-9" />
            </div>
            <button type="submit" className="btn-primary text-sm px-4">View</button>
          </form>
        </div>
      </div>

      {loading ? (
        <div className="card p-8">
          {[...Array(5)].map((_, i) => <div key={i} className="h-10 bg-gray-100 dark:bg-gray-800 rounded-lg mb-3 animate-pulse" />)}
        </div>
      ) : prescriptions.length === 0 ? (
        <div className="card p-12 text-center">
          <Eye className="w-16 h-16 text-gray-200 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-500">No prescriptions found</h3>
          <button onClick={openAdd} className="btn-primary mt-4"><Plus className="w-4 h-4" /> New Prescription</button>
        </div>
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-[#0a0a0a] text-gray-500 dark:text-gray-400 text-xs uppercase">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Rx ID</th>
                  <th className="text-left font-medium px-4 py-3">Patient</th>
                  <th className="text-left font-medium px-4 py-3">Customer</th>
                  <th className="text-left font-medium px-4 py-3">Date</th>
                  <th className="text-left font-medium px-4 py-3">Rx</th>
                  <th className="text-right font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {prescriptions.map((rx) => (
                  <tr key={rx.id} className="hover:bg-gray-50 dark:hover:bg-gray-900">
                    <td className="px-4 py-3">
                      <p className="font-medium text-blue-600 dark:text-blue-400 cursor-pointer hover:underline" onClick={() => openView(rx)}>{rx.prescriptionNumber}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 dark:text-gray-200">{rx.patientName}</p>
                      {rx.patientAge != null && <p className="text-xs text-gray-500">Age: {rx.patientAge}</p>}
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{rx.customer?.name || '—'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{formatDate(rx.date)}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">{rxSummary(rx)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => openView(rx)} title="View prescription & history" className="btn-secondary py-1.5 px-2.5 text-xs"><Eye className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handlePrint(rx)} title="Print prescription" className="btn-secondary py-1.5 px-2.5 text-xs"><Printer className="w-3.5 h-3.5" /></button>
                        <button onClick={() => openEdit(rx)} title="Edit" className="btn-secondary py-1.5 px-2.5 text-xs"><Edit3 className="w-3.5 h-3.5" /></button>
                        {user?.role === 'admin' && (
                          <button onClick={() => handleDelete(rx)} title="Delete" className="btn-danger py-1.5 px-2.5 text-xs"><Trash2 className="w-3.5 h-3.5" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editRx ? 'Edit Prescription' : 'New Prescription'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Patient Name *</label>
              <input type="text" value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} className="input-field text-sm" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Age</label>
              <input type="number" value={form.patientAge} onChange={(e) => setForm({ ...form, patientAge: e.target.value })} className="input-field text-sm" min="0" max="130" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="input-field text-sm" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer</label>
              <select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} className="input-field text-sm">
                <option value="">No customer linked</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${c.phone})` : ''}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Number</label>
              <input type="text" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} className="input-field text-sm" placeholder="Link to an invoice (optional)" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OD · Sphere</label>
              <input type="number" step="0.25" value={form.odSphere} onChange={(e) => setForm({ ...form, odSphere: e.target.value })} className="input-field text-sm" placeholder="-1.25" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OD · Cylinder</label>
              <input type="number" step="0.25" value={form.odCylinder} onChange={(e) => setForm({ ...form, odCylinder: e.target.value })} className="input-field text-sm" placeholder="-0.50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OD · Axis</label>
              <input type="number" value={form.odAxis} onChange={(e) => setForm({ ...form, odAxis: e.target.value })} className="input-field text-sm" placeholder="180" min="0" max="360" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OS · Sphere</label>
              <input type="number" step="0.25" value={form.osSphere} onChange={(e) => setForm({ ...form, osSphere: e.target.value })} className="input-field text-sm" placeholder="-1.25" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OS · Cylinder</label>
              <input type="number" step="0.25" value={form.osCylinder} onChange={(e) => setForm({ ...form, osCylinder: e.target.value })} className="input-field text-sm" placeholder="-0.50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">OS · Axis</label>
              <input type="number" value={form.osAxis} onChange={(e) => setForm({ ...form, osAxis: e.target.value })} className="input-field text-sm" placeholder="175" min="0" max="360" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Add</label>
              <input type="number" step="0.25" value={form.addValue} onChange={(e) => setForm({ ...form, addValue: e.target.value })} className="input-field text-sm" placeholder="+2.00" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">PD (mm)</label>
              <input type="number" step="0.5" value={form.pd} onChange={(e) => setForm({ ...form, pd: e.target.value })} className="input-field text-sm" placeholder="62" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Optician</label>
              <input type="text" value={form.optician} onChange={(e) => setForm({ ...form, optician: e.target.value })} className="input-field text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="input-field text-sm" rows={3} placeholder="Frame type, lens material, remarks..." />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editRx ? 'Update Prescription' : 'Save Prescription'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!viewRx} onClose={() => setViewRx(null)} title="Prescription Details" size="xl">
        {viewRx && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xl font-bold text-gray-900 dark:text-gray-100">{viewRx.prescriptionNumber}</p>
                <p className="text-sm text-gray-500 mt-0.5">{viewRx.patientName}{viewRx.patientAge != null ? ` (Age: ${viewRx.patientAge})` : ''} · {formatDate(viewRx.date)}</p>
                {viewRx.customer?.name && <p className="text-sm text-gray-500 mt-0.5">Customer: {viewRx.customer.name}{viewRx.customer.phone ? ` · ${viewRx.customer.phone}` : ''}</p>}
                {viewRx.invoice?.invoiceNumber && <p className="text-sm text-gray-500 mt-0.5">Invoice: {viewRx.invoice.invoiceNumber}</p>}
              </div>
              <button onClick={() => handlePrint(viewRx)} className="btn-primary text-sm px-4"><Printer className="w-4 h-4" /> Print</button>
            </div>

            <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-[#0a0a0a] text-gray-500 dark:text-gray-400 text-xs uppercase">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">Field</th>
                    <th className="text-left font-medium px-4 py-3">OD (Right)</th>
                    <th className="text-left font-medium px-4 py-3">OS (Left)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  <tr><td className="px-4 py-3 text-gray-600 dark:text-gray-400">Sphere (SPH)</td><td className="px-4 py-3">{fmtRx(viewRx.odSphere)}</td><td className="px-4 py-3">{fmtRx(viewRx.osSphere)}</td></tr>
                  <tr><td className="px-4 py-3 text-gray-600 dark:text-gray-400">Cylinder (CYL)</td><td className="px-4 py-3">{fmtRx(viewRx.odCylinder)}</td><td className="px-4 py-3">{fmtRx(viewRx.osCylinder)}</td></tr>
                  <tr><td className="px-4 py-3 text-gray-600 dark:text-gray-400">Axis (AX)</td><td className="px-4 py-3">{fmtRx(viewRx.odAxis)}</td><td className="px-4 py-3">{fmtRx(viewRx.osAxis)}</td></tr>
                  <tr><td className="px-4 py-3 text-gray-600 dark:text-gray-400">ADD</td><td className="px-4 py-3">{fmtRx(viewRx.addValue)}</td><td className="px-4 py-3">{fmtRx(viewRx.addValue)}</td></tr>
                  <tr><td className="px-4 py-3 text-gray-600 dark:text-gray-400">PD (mm)</td><td className="px-4 py-3" colSpan={2}>{fmtRx(viewRx.pd)}</td></tr>
                </tbody>
              </table>
            </div>

            {viewRx.optician && <p className="text-sm text-gray-600 dark:text-gray-400"><strong className="font-medium">Optician:</strong> {viewRx.optician}</p>}
            {viewRx.notes && <p className="text-sm text-gray-600 dark:text-gray-400"><strong className="font-medium">Notes:</strong> {viewRx.notes}</p>}

            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                <History className="w-4 h-4" /> History
              </h3>
              {viewLoading ? (
                <div className="space-y-2">
                  {[...Array(2)].map((_, i) => <div key={i} className="h-10 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />)}
                </div>
              ) : viewHistory.length === 0 ? (
                <p className="text-sm text-gray-500">No history recorded for this prescription.</p>
              ) : (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-100 dark:divide-gray-800">
                  {viewHistory.map((log: any) => {
                    const detail = detailsText(log.details)
                    return (
                      <div key={log.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="inline-block w-2 h-2 rounded-full bg-blue-500" />
                          <span className="text-gray-700 dark:text-gray-300">{historyLabel(log.action)}</span>
                          {detail ? <span className="text-xs text-gray-500 max-w-md truncate">{detail}</span> : null}
                        </div>
                        <span className="text-xs text-gray-500">{log.user?.fullName || log.user?.username || 'Unknown'} · {new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
