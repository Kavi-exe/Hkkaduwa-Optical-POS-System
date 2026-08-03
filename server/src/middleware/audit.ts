import prisma from '../utils/prisma';

export interface AuditData {
  storeId: number;
  userId?: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  details?: Record<string, unknown>;
}

/** Persist an audit trail entry. Failures are logged but never break the
 *  primary operation. */
export async function logAudit(data: AuditData) {
  try {
    await prisma.auditLog.create({
      data: {
        storeId: data.storeId,
        userId: data.userId ?? null,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId ?? null,
        details: data.details ? JSON.stringify(data.details) : null,
      },
    });
  } catch (error) {
    console.error('Audit log write failed:', error);
  }
}
