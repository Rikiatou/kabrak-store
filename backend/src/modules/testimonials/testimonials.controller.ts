import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'] as const;

const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Choisissez une note de 1 à 5').max(5, 'Choisissez une note de 1 à 5'),
  message: z.string().trim().min(10, 'Écrivez au moins 10 caractères').max(600),
  authorName: z.string().trim().min(2, 'Indiquez votre nom').max(80),
  businessName: z.string().trim().min(2).max(100).optional(),
  city: z.string().trim().max(60).optional(),
  consent: z.boolean(),
  language: z.enum(['fr', 'en']).default('fr'),
});

const PUBLIC_SELECT = { id: true, rating: true, message: true, authorName: true, businessName: true, city: true, language: true, createdAt: true } as const;

/** One review per business; editing it sends it back for approval. */
export const submitReview = async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Avis invalide' });
      return;
    }
    const tenantId = req.user!.tenantId;
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
    const { businessName, city, ...rest } = parsed.data;
    const data = {
      ...rest,
      businessName: businessName || tenant?.name || '',
      city: city || null,
      userId: req.user!.id,
      status: 'PENDING',
      reviewedAt: null,
    };
    const review = await prisma.testimonial.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
    res.json({ success: true, data: review });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save review';
    res.status(500).json({ success: false, message });
  }
};

export const getMyReview = async (req: Request, res: Response): Promise<void> => {
  try {
    const review = await prisma.testimonial.findUnique({ where: { tenantId: req.user!.tenantId } });
    res.json({ success: true, data: review });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load review';
    res.status(500).json({ success: false, message });
  }
};

/** Marketing sites: approved reviews whose author agreed to publication. */
export const getPublicReviews = async (req: Request, res: Response): Promise<void> => {
  try {
    const rows = await prisma.testimonial.findMany({
      where: { status: 'APPROVED', consent: true },
      orderBy: [{ rating: 'desc' }, { reviewedAt: 'desc' }],
      take: 12,
      select: PUBLIC_SELECT,
    });
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ success: true, data: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load reviews';
    res.status(500).json({ success: false, message });
  }
};

export const adminListReviews = async (req: Request, res: Response): Promise<void> => {
  try {
    const status = typeof req.query.status === 'string' && (STATUSES as readonly string[]).includes(req.query.status) ? req.query.status : undefined;
    const rows = await prisma.testimonial.findMany({ where: status ? { status } : {}, orderBy: { updatedAt: 'desc' }, take: 200 });
    const tenants = await prisma.tenant.findMany({ where: { id: { in: rows.map((r) => r.tenantId) } }, select: { id: true, name: true, phone: true } });
    const byId = new Map(tenants.map((t) => [t.id, t]));
    res.json({ success: true, data: rows.map((r) => ({ ...r, tenant: byId.get(r.tenantId) || null })) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load reviews';
    res.status(500).json({ success: false, message });
  }
};

export const adminSetReviewStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const status = req.body?.status;
    if (!(STATUSES as readonly string[]).includes(status)) {
      res.status(400).json({ success: false, message: 'Statut invalide' });
      return;
    }
    const review = await prisma.testimonial.findUnique({ where: { id } });
    if (!review) {
      res.status(404).json({ success: false, message: 'Avis introuvable' });
      return;
    }
    if (status === 'APPROVED' && !review.consent) {
      res.status(400).json({ success: false, message: 'Le client n\'a pas accepté la publication de son avis' });
      return;
    }
    const updated = await prisma.testimonial.update({ where: { id }, data: { status, reviewedAt: new Date() } });
    res.json({ success: true, data: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update review';
    res.status(500).json({ success: false, message });
  }
};
