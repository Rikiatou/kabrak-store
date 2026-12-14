import webpush from 'web-push';
import { prisma } from '../config/prisma';

const enabled = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (enabled) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contact@kabrakeng.com', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

export const pushPublicKey = (): string | null => (enabled ? process.env.VAPID_PUBLIC_KEY! : null);

export interface PushMessage {
  /** French and English text: the boutique's language picks one. */
  title: { fr: string; en: string };
  body: { fr: string; en: string };
  url?: string;
  tag?: string;
}

/**
 * Sends a phone notification to the boutique's owners and managers, on every device where they turned it on.
 * The owner of the main boutique also gets her extra boutiques' notifications. Never throws.
 */
export async function pushToTenant(tenantId: string, msg: PushMessage, exceptUserId?: string): Promise<void> {
  if (!enabled) return;
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, language: true, parentTenantId: true, _count: { select: { branches: true } } },
    });
    if (!tenant) return;
    const subs = await prisma.pushSubscription.findMany({
      where: {
        AND: [
          {
            OR: [
              { tenantId, user: { role: { in: ['OWNER', 'MANAGER'] } } },
              ...(tenant.parentTenantId ? [{ tenantId: tenant.parentTenantId, user: { role: 'OWNER' as const } }] : []),
            ],
          },
          { user: { isActive: true } },
          ...(exceptUserId ? [{ userId: { not: exceptUserId } }] : []),
        ],
      },
    });
    if (!subs.length) return;
    const lang = tenant.language === 'en' ? 'en' : 'fr';
    const multi = !!tenant.parentTenantId || tenant._count.branches > 0;
    const payload = JSON.stringify({
      title: multi ? `${tenant.name} · ${msg.title[lang]}` : msg.title[lang],
      body: msg.body[lang],
      url: msg.url || '/dashboard',
      tag: msg.tag,
    });
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.error('[push] send failed', code, (err as Error).message);
      }
    }));
  } catch (err) {
    console.error('[push]', (err as Error).message);
  }
}

export const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
