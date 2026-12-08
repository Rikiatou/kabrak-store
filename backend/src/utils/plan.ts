import { PlanType } from '@prisma/client';
import { prisma } from '../config/prisma';

/** Plan used for feature gates: every module is open during an active free trial. */
export const effectivePlan = async (tenantId: string): Promise<PlanType | null> => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { plan: true, subscription: { select: { status: true, trialEndsAt: true } } },
  });
  if (!tenant) return null;
  const sub = tenant.subscription;
  if (sub?.status === 'TRIAL' && sub.trialEndsAt && sub.trialEndsAt > new Date()) return 'BUSINESS';
  return tenant.plan;
};
