import cron from 'node-cron';
import { prisma } from '../config/prisma';
import { pushToTenant, fcfa } from '../services/push';

const DAY = 24 * 60 * 60 * 1000;

/** Phone reminder when a subscription or a free trial ends within 3 days. */
export async function sendSubscriptionReminders(): Promise<void> {
  const now = new Date();
  const soon = new Date(now.getTime() + 3 * DAY);
  const subs = await prisma.subscription.findMany({
    where: { OR: [{ status: 'ACTIVE', endDate: { gt: now, lte: soon } }, { status: 'TRIAL', trialEndsAt: { gt: now, lte: soon } }] },
    select: { tenantId: true, status: true, endDate: true, trialEndsAt: true },
  });
  for (const s of subs) {
    const end = s.status === 'TRIAL' ? s.trialEndsAt! : s.endDate;
    const days = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / DAY));
    const trial = s.status === 'TRIAL';
    await pushToTenant(s.tenantId, {
      title: {
        fr: `⏳ ${trial ? 'Essai gratuit' : 'Abonnement'} : plus que ${days} jour${days > 1 ? 's' : ''}`,
        en: `⏳ ${trial ? 'Free trial' : 'Subscription'}: ${days} day${days > 1 ? 's' : ''} left`,
      },
      body: { fr: 'Payez maintenant pour continuer à vendre sans interruption.', en: 'Pay now to keep selling without interruption.' },
      url: '/billing',
      tag: 'billing',
    });
  }
}

/** Evening summary of the day's sales for each boutique that sold something. */
export async function sendDailySummaries(): Promise<void> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const rows = await prisma.order.groupBy({
    by: ['tenantId'],
    where: { createdAt: { gte: start }, status: { not: 'CANCELLED' } },
    _sum: { finalAmount: true },
    _count: true,
  });
  for (const r of rows) {
    const n = r._count;
    await pushToTenant(r.tenantId, {
      title: { fr: `📊 Aujourd'hui : ${fcfa(r._sum.finalAmount || 0)}`, en: `📊 Today: ${fcfa(r._sum.finalAmount || 0)}` },
      body: { fr: `${n} vente${n > 1 ? 's' : ''}. Touchez pour voir le tableau de bord.`, en: `${n} sale${n > 1 ? 's' : ''}. Tap to open the dashboard.` },
      url: '/dashboard',
      tag: 'daily-summary',
    });
  }
}

/** Morning alert for stock that expired this week or expires within 7 days, so it is sold or removed in time. */
export async function sendExpiryReminders(): Promise<void> {
  const now = Date.now();
  const products = await prisma.product.findMany({
    where: { isActive: true, isService: false, totalStock: { gt: 0 }, expiryDate: { gte: new Date(now - 7 * DAY), lte: new Date(now + 7 * DAY) } },
    select: { tenantId: true, name: true, expiryDate: true },
    orderBy: { expiryDate: 'asc' },
  });
  const byTenant = new Map<string, typeof products>();
  for (const p of products) byTenant.set(p.tenantId, [...(byTenant.get(p.tenantId) || []), p]);
  for (const [tenantId, list] of byTenant) {
    const n = list.length;
    const when = (d: Date, fr: boolean) => {
      const days = Math.ceil((d.getTime() - now) / DAY);
      if (days < 0) return fr ? 'périmé' : 'expired';
      if (days === 0) return fr ? "aujourd'hui" : 'today';
      return fr ? `dans ${days} j` : `in ${days} d`;
    };
    const names = (fr: boolean) => list.slice(0, 3).map((p) => `${p.name} (${when(p.expiryDate!, fr)})`).join(', ') + (n > 3 ? '…' : '');
    await pushToTenant(tenantId, {
      title: { fr: `⚠️ ${n} produit${n > 1 ? 's' : ''} à péremption proche`, en: `⚠️ ${n} product${n > 1 ? 's' : ''} expiring soon` },
      body: { fr: `${names(true)}. Vendez-les vite ou déclarez-les en perte.`, en: `${names(false)}. Sell them soon or record them as a loss.` },
      url: '/products?expiry=soon',
      tag: 'expiry',
    });
  }
}

export function startPushReminderCron(): void {
  cron.schedule('0 9 * * *', () => { sendSubscriptionReminders().catch(console.error); sendExpiryReminders().catch(console.error); }, { timezone: 'Africa/Douala' });
  cron.schedule('0 20 * * *', () => { sendDailySummaries().catch(console.error); }, { timezone: 'Africa/Douala' });
}
