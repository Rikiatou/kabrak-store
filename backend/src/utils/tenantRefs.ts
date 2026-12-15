import { prisma } from '../config/prisma';

interface Refs {
  clientId?: string | null;
  sellerId?: string | null;
  assignedToId?: string | null;
  supplierId?: string | null;
  productId?: string | null;
  projectId?: string | null;
}

/** True when every id given in the body belongs to this boutique (ids from another boutique are refused). */
export async function refsInTenant(tenantId: string, refs: Refs): Promise<boolean> {
  const checks: Promise<unknown>[] = [];
  const ok = (id: unknown) => typeof id === 'string' && id.length > 0;
  if (ok(refs.clientId)) checks.push(prisma.client.findFirst({ where: { id: refs.clientId!, tenantId }, select: { id: true } }));
  if (ok(refs.sellerId)) checks.push(prisma.user.findFirst({ where: { id: refs.sellerId!, tenantId }, select: { id: true } }));
  if (ok(refs.assignedToId)) checks.push(prisma.user.findFirst({ where: { id: refs.assignedToId!, tenantId }, select: { id: true } }));
  if (ok(refs.supplierId)) checks.push(prisma.supplier.findFirst({ where: { id: refs.supplierId!, tenantId }, select: { id: true } }));
  if (ok(refs.productId)) checks.push(prisma.product.findFirst({ where: { id: refs.productId!, tenantId }, select: { id: true } }));
  if (ok(refs.projectId)) checks.push(prisma.project.findFirst({ where: { id: refs.projectId!, tenantId }, select: { id: true } }));
  const found = await Promise.all(checks);
  return found.every(Boolean);
}

export const FOREIGN_REF = { success: false, code: 'INVALID_REFERENCE', message: 'Élément introuvable dans cette boutique' };
