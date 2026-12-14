import { Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { notifyLowStock } from '../../utils/stock';
import { pushPublicKey } from '../../services/push';

export const pushKey = async (_req: Request, res: Response): Promise<void> => {
  res.json({ success: true, data: { publicKey: pushPublicKey() } });
};

/** Saves this phone for notifications; the home boutique is kept so the owner also gets her extra boutiques'. */
export const pushSubscribe = async (req: Request, res: Response): Promise<void> => {
  try {
    const { endpoint, keys } = req.body as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    if (!endpoint || !/^https:\/\//.test(endpoint) || !keys?.p256dh || !keys?.auth) {
      res.status(400).json({ success: false, message: 'Abonnement invalide' });
      return;
    }
    const data = { p256dh: keys.p256dh, auth: keys.auth, userId: req.user!.id, tenantId: req.user!.homeTenantId };
    await prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur' });
  }
};

export const pushUnsubscribe = async (req: Request, res: Response): Promise<void> => {
  try {
    const { endpoint } = req.body as { endpoint?: string };
    if (endpoint) await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: req.user!.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur' });
  }
};

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const { unreadOnly } = req.query;
    const where: Record<string, unknown> = { tenantId: req.user!.tenantId };
    if (unreadOnly === 'true') where.isRead = false;

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const unreadCount = await prisma.notification.count({
      where: { tenantId: req.user!.tenantId, isRead: false },
    });

    res.json({ success: true, data: notifications, unreadCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur';
    res.status(500).json({ success: false, message });
  }
};

export const markRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const notifId = req.params.id as string;
    await prisma.notification.updateMany({
      where: { id: notifId, tenantId: req.user!.tenantId },
      data: { isRead: true },
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur' });
  }
};

export const markAllRead = async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.notification.updateMany({
      where: { tenantId: req.user!.tenantId, isRead: false },
      data: { isRead: true },
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur' });
  }
};

export const checkStockAlerts = async (req: Request, res: Response): Promise<void> => {
  try {
    const { products, created } = await notifyLowStock(req.user!.tenantId);
    res.json({
      success: true,
      data: { lowStockCount: products.length, newAlerts: created, products },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur';
    res.status(500).json({ success: false, message });
  }
};
