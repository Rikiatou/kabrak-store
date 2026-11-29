type Sub = { plan: string; status: string; endDate: string; isExpired?: boolean } | null | undefined;

const STOREFRONT_PLANS = ['SHOP', 'BUSINESS'];

/** Mirrors the server rule: SHOP and BUSINESS, open on every plan during the free trial. */
export function storefrontAccess(sub: Sub): 'open' | 'trial' | 'locked' {
  if (!sub) return 'locked';
  const active = !sub.isExpired && new Date(sub.endDate) > new Date();
  if (sub.status === 'TRIAL') return active ? (STOREFRONT_PLANS.includes(sub.plan) ? 'open' : 'trial') : 'locked';
  return STOREFRONT_PLANS.includes(sub.plan) && sub.status === 'ACTIVE' && active ? 'open' : 'locked';
}
