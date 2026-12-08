import { Request, Response, NextFunction } from 'express';
import { PlanType } from '@prisma/client';
import { effectivePlan } from '../utils/plan';

const PLAN_LEVELS: Record<PlanType, number> = {
  STORE: 1,
  SHOP: 2,
  BUSINESS: 3,
};

export const requirePlan = (...minimumPlans: PlanType[]) => {
  const minLevel = Math.min(...minimumPlans.map((p) => PLAN_LEVELS[p]));

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const plan = await effectivePlan(req.user.tenantId);

    if (!plan) {
      res.status(404).json({ success: false, message: 'Tenant not found' });
      return;
    }

    if (PLAN_LEVELS[plan] < minLevel) {
      res.status(403).json({
        success: false,
        message: `This feature requires a ${minimumPlans.join(' or ')} plan. Upgrade to access it.`,
        code: 'PLAN_UPGRADE_REQUIRED',
      });
      return;
    }

    next();
  };
};
