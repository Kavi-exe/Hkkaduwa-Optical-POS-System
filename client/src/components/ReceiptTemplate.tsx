import { formatCurrency, formatDateTime } from '@/lib/utils'
import { Printer, X, Store } from 'lucide-react'
import type { User } from '@/types'

interface ReceiptProps {
  invoice: any
  user: User | null
  onClose: () => void
}

export default function ReceiptTemplate({ invoice, user, onClose }: ReceiptProps) {
  const handlePrint = () => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      window.print()
      return
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice ${invoice.invoiceNumber}</title>
          <style>
            @page { margin: 0; size: 80mm auto; }
            body { font-family: 'Courier New', monospace; font-size: 12px; width: 80mm; margin: 0 auto; padding: 10px; }
            .header { text-align: center; margin-bottom: 10px; border-bottom: 1px dashed #000; padding-bottom: 10px; }
            .header h1 { font-size: 16px; margin: 0; }
            .header p { margin: 2px 0; font-size: 11px; }
            .info { margin-bottom: 10px; font-size: 11px; }
            .info p { margin: 1px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th, td { padding: 3px 2px; text-align: left; }
            th { border-bottom: 1px solid #000; }
            .item-name { max-width: 120px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
            .amount { text-align: right; }
            .total-row td { font-weight: bold; border-top: 1px solid #000; padding-top: 5px; }
            .summary { margin-top: 5px; }
            .summary p { display: flex; justify-content: space-between; margin: 1px 0; font-size: 11px; }
            .footer { text-align: center; margin-top: 15px; padding-top: 10px; border-top: 1px dashed #000; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Hikkaduwa Opticals</h1>
            <p>123, Main Street, Hikkaduwa, Sri Lanka</p>
            <p>Tel: +94 91 227 1234</p>
          </div>
          <div class="info">
            <p><strong>Invoice:</strong> ${invoice.invoiceNumber}</p>
            <p><strong>Date:</strong> ${formatDateTime(invoice.createdAt)}</p>
            <p><strong>Cashier:</strong> ${user?.fullName || invoice.user?.fullName || ''}</p>
            ${invoice.customer ? `<p><strong>Customer:</strong> ${invoice.customer.name}</p>` : ''}
          </div>
          <table>
            <tr><th>Item</th><th class="amount">Qty</th><th class="amount">Price</th><th class="amount">Total</th></tr>
            ${invoice.items.map((item: any) => `
              <tr>
                <td class="item-name">${item.productName}</td>
                <td class="amount">${item.quantity}</td>
                <td class="amount">${formatCurrency(item.unitPrice)}</td>
                <td class="amount">${formatCurrency(item.totalPrice)}</td>
              </tr>
            `).join('')}
          </table>
          <div class="summary">
            <p><span>Subtotal</span><span>${formatCurrency(invoice.subtotal)}</span></p>
            ${invoice.discount > 0 ? `<p><span>Discount</span><span>(${formatCurrency(invoice.discount)})</span></p>` : ''}
            ${invoice.tax > 0 ? `<p><span>Tax</span><span>${formatCurrency(invoice.tax)}</span></p>` : ''}
            <p style="font-weight:bold;font-size:14px;"><span>Grand Total</span><span>${formatCurrency(invoice.grandTotal)}</span></p>
            ${invoice.cashReceived ? `<p><span>Cash</span><span>${formatCurrency(invoice.cashReceived)}</span></p>` : ''}
            ${invoice.balance !== null && invoice.balance !== undefined ? `<p><span>Balance</span><span>${formatCurrency(invoice.balance)}</span></p>` : ''}
          </div>
          <div class="footer">
            <p>Thank you for visiting Hikkaduwa Opticals!</p>
            <p style="font-size:10px;color:#666;">Invoice: ${invoice.invoiceNumber}</p>
          </div>
          <script>window.print(); window.onafterprint = () => window.close();</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <div id="receipt" className="p-6">
      <div className="no-print flex justify-between items-center mb-4">
        <button onClick={handlePrint} className="btn-primary">
          <Printer className="w-4 h-4" /> Print Receipt
        </button>
        <button onClick={onClose} className="btn-secondary">
          <X className="w-4 h-4" /> Close
        </button>
      </div>

      <div className="text-center mb-4 pb-4 border-b border-dashed border-gray-300">
        <div className="flex items-center justify-center gap-2 mb-1">
          <Store className="w-5 h-5 text-primary-600" />
          <h2 className="text-lg font-bold">Hikkaduwa Opticals</h2>
        </div>
        <p className="text-xs text-gray-500">123, Main Street, Hikkaduwa, Sri Lanka</p>
        <p className="text-xs text-gray-500">Tel: +94 91 227 1234</p>
      </div>

      <div className="text-xs space-y-0.5 mb-3">
        <p><span className="font-medium">Invoice:</span> {invoice.invoiceNumber}</p>
        <p><span className="font-medium">Date:</span> {formatDateTime(invoice.createdAt)}</p>
        <p><span className="font-medium">Cashier:</span> {user?.fullName || invoice.user?.fullName || ''}</p>
        {invoice.customer && <p><span className="font-medium">Customer:</span> {invoice.customer.name}</p>}
      </div>

      <table className="w-full text-xs mb-3">
        <thead>
          <tr className="border-b border-gray-300">
            <th className="text-left py-1">Item</th>
            <th className="text-right py-1">Qty</th>
            <th className="text-right py-1">Price</th>
            <th className="text-right py-1">Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item: any, index: number) => (
            <tr key={index} className="border-b border-dashed border-gray-200">
              <td className="py-1 max-w-[120px] truncate">{item.productName}</td>
              <td className="text-right py-1">{item.quantity}</td>
              <td className="text-right py-1">{formatCurrency(item.unitPrice)}</td>
              <td className="text-right py-1">{formatCurrency(item.totalPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="text-xs space-y-0.5">
        <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(invoice.subtotal)}</span></div>
        {invoice.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>({formatCurrency(invoice.discount)})</span></div>}
        {invoice.tax > 0 && <div className="flex justify-between"><span>Tax</span><span>{formatCurrency(invoice.tax)}</span></div>}
        <div className="flex justify-between font-bold text-sm pt-1 border-t border-gray-300"><span>Grand Total</span><span>{formatCurrency(invoice.grandTotal)}</span></div>
        {invoice.cashReceived && <div className="flex justify-between"><span>Cash</span><span>{formatCurrency(invoice.cashReceived)}</span></div>}
        {invoice.balance !== null && invoice.balance !== undefined && (
          <div className={`flex justify-between font-medium ${invoice.balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            <span>{invoice.balance >= 0 ? 'Balance' : 'Due'}</span><span>{formatCurrency(Math.abs(invoice.balance))}</span>
          </div>
        )}
      </div>

      <div className="text-center mt-6 pt-4 border-t border-dashed border-gray-300">
        <p className="text-sm font-medium text-gray-700">Thank you for visiting!</p>
        <p className="text-xs text-gray-400 mt-1">Hikkaduwa Opticals</p>
        <p className="text-xs text-gray-400 mt-2">{invoice.invoiceNumber}</p>
      </div>
    </div>
  )
}
