import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { generateHoldingNumber } from '../utils/invoiceNumber';

export const holdingRouter = Router();

holdingRouter.use(authenticate);

holdingRouter.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const holdings = await prisma.holdingSale.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { fullName: true } } },
    });
    res.json(holdings);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch holding sales' });
  }
});

holdingRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { items, subtotal, discount = 0, tax = 0, grandTotal, customerName } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Holding sale must have items' });
    }

    const invoiceNumber = await generateHoldingNumber();

    const holding = await prisma.holdingSale.create({
      data: {
        userId: req.user!.id,
        invoiceNumber,
        customerName: customerName || null,
        items: JSON.stringify(items),
        subtotal,
        discount,
        tax,
        grandTotal,
      },
    });

    res.status(201).json(holding);
  } catch (error) {
    res.status(500).json({ error: 'Failed to hold sale' });
  }
});

holdingRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    await prisma.holdingSale.delete({ where: { id } });
    res.json({ message: 'Holding sale removed' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove holding sale' });
  }
});
