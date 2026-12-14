// Single source of truth for plan pricing (FCFA / month).
// Imported by billing.controller and admin.controller to avoid price mismatches.
export const PLAN_PRICES: Record<string, number> = {
  STORE: 4900,
  SHOP: 9900,
  BUSINESS: 14900,
};

/** Monthly price of each extra boutique of a BUSINESS account; it gets every BUSINESS feature. */
export const BRANCH_PRICE = 9900;

/** Branches that pay their own subscription cost BRANCH_PRICE; boutiques included in their parent's plan are free. */
export const monthlyPrice = (plan: string, tenant?: { parentTenantId?: string | null; includedInParent?: boolean } | null): number =>
  tenant?.parentTenantId && !tenant.includedInParent ? BRANCH_PRICE : PLAN_PRICES[plan];

export const PLAN_LIMITS: Record<string, { stores: number; users: number; aiReportsPerMonth: number }> = {
  STORE: { stores: 1, users: 1, aiReportsPerMonth: 0 },
  SHOP: { stores: 1, users: 3, aiReportsPerMonth: 0 },
  BUSINESS: { stores: 999, users: 999, aiReportsPerMonth: 999 },
};
