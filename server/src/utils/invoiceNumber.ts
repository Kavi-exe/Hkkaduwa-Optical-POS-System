import prisma from './prisma';

export async function generateInvoiceNumber(): Promise<string> {
  const today = new Date();
  const year = today.getFullYear().toString().slice(-2);
  const month = (today.getMonth() + 1).toString().padStart(2, '0');
  const day = today.getDate().toString().padStart(2, '0');

  const prefix = `INV-${year}${month}${day}-`;

  const lastInvoice = await prisma.invoice.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { id: 'desc' },
  });

  let nextNumber = 1;
  if (lastInvoice) {
    const parts = lastInvoice.invoiceNumber.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      nextNumber = lastNum + 1;
    }
  }

  return `${prefix}${nextNumber.toString().padStart(4, '0')}`;
}

export async function generateHoldingNumber(): Promise<string> {
  const lastHolding = await prisma.holdingSale.findFirst({
    orderBy: { id: 'desc' },
  });

  let nextNumber = 1;
  if (lastHolding) {
    const parts = lastHolding.invoiceNumber.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      nextNumber = lastNum + 1;
    }
  }

  return `HLD-${nextNumber.toString().padStart(6, '0')}`;
}
