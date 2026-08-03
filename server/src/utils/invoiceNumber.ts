import { Prisma } from '@prisma/client';
import prisma from './prisma';

function pad(value: number, length: number): string {
  return value.toString().padStart(length, '0');
}

/** Atomically reserve the next sequence value for a store + name.
 *  Run inside the invoice transaction so invoice numbers can never collide. */
async function nextSequence(tx: Prisma.TransactionClient, storeId: number, name: string): Promise<number> {
  const seq = await tx.sequence.upsert({
    where: { storeId_name: { storeId, name } },
    create: { storeId, name, value: 1 },
    update: { value: { increment: 1 } },
  });
  return seq.value;
}

/** Generate a unique, daily-reset, per-store invoice number. */
export async function generateInvoiceNumber(tx: Prisma.TransactionClient, storeId: number): Promise<string> {
  const today = new Date();
  const yyyy = today.getFullYear().toString();
  const mm = (today.getMonth() + 1).toString().padStart(2, '0');
  const dd = today.getDate().toString().padStart(2, '0');
  const name = `INV-${yyyy}${mm}${dd}`;
  const seq = await nextSequence(tx, storeId, name);
  return `${name}-${pad(seq, 4)}`;
}

/** Generate a unique per-store holding-sale number. */
export async function generateHoldingNumber(tx: Prisma.TransactionClient, storeId: number): Promise<string> {
  const seq = await nextSequence(tx, storeId, 'HLD');
  return `HLD-${pad(seq, 6)}`;
}

/** Generate a unique, daily-reset, per-store prescription number. */
export async function generatePrescriptionNumber(tx: Prisma.TransactionClient, storeId: number): Promise<string> {
  const today = new Date();
  const yyyy = today.getFullYear().toString();
  const mm = (today.getMonth() + 1).toString().padStart(2, '0');
  const dd = today.getDate().toString().padStart(2, '0');
  const name = `RX-${yyyy}${mm}${dd}`;
  const seq = await nextSequence(tx, storeId, name);
  return `${name}-${pad(seq, 4)}`;
}

/** Counters for the current sequence (not used at runtime; exposed for tooling). */
export async function currentSequenceValue(storeId: number, name: string): Promise<number> {
  const seq = await prisma.sequence.findUnique({ where: { storeId_name: { storeId, name } } });
  return seq?.value ?? 0;
}
