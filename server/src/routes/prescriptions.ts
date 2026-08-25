import { Router, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { asyncHandler, ApiError } from '../utils/errors';
import { parsePagination, paginationMeta } from '../utils/pagination';
import { createPrescriptionSchema, updatePrescriptionSchema } from '../utils/schemas';
import { generatePrescriptionNumber } from '../utils/invoiceNumber';
import { logAudit } from '../middleware/audit';

export const prescriptionRouter = Router();

prescriptionRouter.use(authenticate);

function parseId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Prescription not found');
  return id;
}

async function assertOwnedIds(storeId: number, data: { customerId?: number | null; invoiceId?: number | null }) {
  if (data.customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: data.customerId, storeId } });
    if (!customer) throw new ApiError(400, 'Customer not found in this store');
  }
  if (data.invoiceId) {
    const invoice = await prisma.invoice.findFirst({ where: { id: data.invoiceId, storeId } });
    if (!invoice) throw new ApiError(400, 'Invoice not found in this store');
  }
}

prescriptionRouter.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { search } = req.query;
    const pagination = parsePagination(req.query as Record<string, unknown>);

    const where: Record<string, unknown> = { storeId: req.user!.storeId };
    if (search && typeof search === 'string') {
      where.OR = [
        { prescriptionNumber: { contains: search } },
        { patientName: { contains: search } },
        { customer: { name: { contains: search } } },
      ];
    }

    const [prescriptions, total] = await Promise.all([
      prisma.prescription.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { date: 'desc' },
        include: { customer: { select: { id: true, name: true, phone: true } } },
      }),
      prisma.prescription.count({ where }),
    ]);

    res.json({ prescriptions, pagination: paginationMeta(pagination, total) });
  })
);

prescriptionRouter.get(
  '/number/:number',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const prescription = await prisma.prescription.findFirst({
      where: { storeId: req.user!.storeId, prescriptionNumber: req.params.number },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });
    if (!prescription) throw new ApiError(404, 'Prescription not found');
    res.json(prescription);
  })
);

prescriptionRouter.get(
  '/:id/history',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseId(req.params.id);
    const prescription = await prisma.prescription.findFirst({
      where: { id, storeId: req.user!.storeId },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });
    if (!prescription) throw new ApiError(404, 'Prescription not found');

    const history = await prisma.auditLog.findMany({
      where: { storeId: req.user!.storeId, entityType: 'prescription', entityId: id },
      include: { user: { select: { fullName: true, username: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ prescription, history });
  })
);

prescriptionRouter.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseId(req.params.id);
    const prescription = await prisma.prescription.findFirst({
      where: { id, storeId: req.user!.storeId },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });
    if (!prescription) throw new ApiError(404, 'Prescription not found');
    res.json(prescription);
  })
);

prescriptionRouter.post(
  '/',
  validate(createPrescriptionSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const storeId = req.user!.storeId;
    const data = req.body;
    await assertOwnedIds(storeId, data);

    const prescription = await prisma.$transaction(async (tx) => {
      const prescriptionNumber = await generatePrescriptionNumber(tx, storeId);
      return tx.prescription.create({
        data: {
          storeId,
          prescriptionNumber,
          patientName: data.patientName,
          patientAge: data.patientAge ?? null,
          customerId: data.customerId ?? null,
          invoiceId: data.invoiceId ?? null,
          date: data.date ?? new Date(),
          odSphere: data.odSphere ?? null,
          odCylinder: data.odCylinder ?? null,
          odAxis: data.odAxis ?? null,
          osSphere: data.osSphere ?? null,
          osCylinder: data.osCylinder ?? null,
          osAxis: data.osAxis ?? null,
          addValue: data.addValue ?? null,
          pd: data.pd ?? null,
          notes: data.notes ?? null,
          optician: data.optician ?? null,
        },
      });
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'prescription.create', entityType: 'prescription', entityId: prescription.id, details: { patientName: prescription.patientName } });

    res.status(201).json(prescription);
  })
);

prescriptionRouter.put(
  '/:id',
  validate(updatePrescriptionSchema),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseId(req.params.id);
    const storeId = req.user!.storeId;
    const data = req.body;

    const existing = await prisma.prescription.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Prescription not found');
    await assertOwnedIds(storeId, data);

    const prescription = await prisma.prescription.update({
      where: { id },
      data: {
        ...(data.patientName !== undefined && { patientName: data.patientName }),
        ...(data.patientAge !== undefined && { patientAge: data.patientAge }),
        ...(data.customerId !== undefined && { customerId: data.customerId }),
        ...(data.invoiceId !== undefined && { invoiceId: data.invoiceId }),
        ...(data.date !== undefined && { date: data.date }),
        ...(data.odSphere !== undefined && { odSphere: data.odSphere }),
        ...(data.odCylinder !== undefined && { odCylinder: data.odCylinder }),
        ...(data.odAxis !== undefined && { odAxis: data.odAxis }),
        ...(data.osSphere !== undefined && { osSphere: data.osSphere }),
        ...(data.osCylinder !== undefined && { osCylinder: data.osCylinder }),
        ...(data.osAxis !== undefined && { osAxis: data.osAxis }),
        ...(data.addValue !== undefined && { addValue: data.addValue }),
        ...(data.pd !== undefined && { pd: data.pd }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.optician !== undefined && { optician: data.optician }),
      },
    });

    await logAudit({ storeId, userId: req.user!.id, action: 'prescription.update', entityType: 'prescription', entityId: id, details: { patientName: prescription.patientName } });

    res.json(prescription);
  })
);

prescriptionRouter.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseId(req.params.id);
    const storeId = req.user!.storeId;

    const existing = await prisma.prescription.findFirst({ where: { id, storeId } });
    if (!existing) throw new ApiError(404, 'Prescription not found');

    await prisma.prescription.delete({ where: { id } });
    await logAudit({ storeId, userId: req.user!.id, action: 'prescription.delete', entityType: 'prescription', entityId: id, details: { patientName: existing.patientName } });

    res.json({ message: 'Prescription deleted.' });
  })
);
