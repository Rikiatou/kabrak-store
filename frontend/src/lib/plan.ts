import { useAuthStore } from '@/stores/authStore';

type Sub = { status: string; endDate: string; isExpired?: boolean } | null | undefined;

/** Plan used for feature gates: every module is open during an active free trial (mirrors the server). */
export function effectivePlan(plan: string | undefined, sub: Sub): string {
  if (sub?.status === 'TRIAL' && !sub.isExpired && new Date(sub.endDate) > new Date()) return 'BUSINESS';
  return plan || 'STORE';
}

export function usePlan(): string {
  const plan = useAuthStore((s) => s.tenant?.plan);
  const sub = useAuthStore((s) => s.subscription);
  return effectivePlan(plan, sub);
}
