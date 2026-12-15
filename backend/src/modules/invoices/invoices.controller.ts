import { refsInTenant, FOREIGN_REF } from '../../utils/tenantRefs';
import { Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { pushToTenant, fcfa } from '../../services/push';
import { generateInvoiceNumber } from '../../utils/invoiceNumber';


export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = '1', limit = '20', status, search, from, to } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: Record<string, unknown> = { tenantId: req.user!.tenantId };
    if (status) where.paymentStatus = status as string;

    // Search by client name or invoice number
    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search as string, mode: 'insensitive' } },
        { client: { name: { contains: search as string, mode: 'insensitive' } } },
      ];
    }

    // Date range filter
    if (from || to) {
      const createdAtFilter: Record<string, unknown> = {};
      if (from) createdAtFilter.gte = new Date(from as string);
      if (to) {
        const toDate = new Date(to as string);
        toDate.setHours(23, 59, 59, 999);
        createdAtFilter.lte = toDate;
      }
      where.createdAt = createdAtFilter;
    }

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          client: true,
          order: { include: { items: { include: { product: true } } } },
          lineItems: true,
          payments: true,
          createdBy: { select: { id: true, firstName: true, lastName: true } },
        },
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.count({ where }),
    ]);

    res.json({
      success: true,
      data: invoices,
      pagination: { total, page: parseInt(page as string), limit: parseInt(limit as string), pages: Math.ceil(total / parseInt(limit as string)) },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch invoices';
    res.status(500).json({ success: false, message });
  }
};

export const createFromOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderId } = req.body;

    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId: req.user!.tenantId },
      include: { invoice: true },
    });

    if (!order) {
      res.status(404).json({ success: false, message: 'Commande non trouvée' });
      return;
    }

    if (order.invoice) {
      res.status(400).json({ success: false, message: 'Facture déjà créée pour cette commande' });
      return;
    }

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: await generateInvoiceNumber(req.user!.tenantId),
        totalAmount: order.finalAmount,
        amountPaid: 0,
        amountDue: order.finalAmount,
        paymentStatus: 'PENDING',
        tenantId: req.user!.tenantId,
        orderId: order.id,
        clientId: order.clientId,
        createdById: req.user!.id,
      },
      include: {
        client: true,
        order: { include: { items: { include: { product: true } } } },
        payments: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    // Note: Loyalty points are now handled when invoice is paid, not here
    // Orders no longer have payment status - Invoice is the source of truth

    // Create stock alert notifications for low stock
    try {
      const orderWithItems = await prisma.order.findUnique({
        where: { id: order.id },
        include: { items: { include: { product: true } } },
      });
      if (orderWithItems?.items) {
        for (const item of orderWithItems.items) {
          if (item.product.totalStock <= item.product.lowStockAlert) {
            const existing = await prisma.notification.findFirst({
              where: {
                tenantId: req.user!.tenantId,
                type: 'STOCK_ALERT',
                metadata: { path: ['productId'], equals: item.productId },
                isRead: false,
              },
            });
            if (!existing) {
              await prisma.notification.create({
                data: {
                  type: 'STOCK_ALERT',
                  title: 'Stock faible',
                  message: `${item.product.name}: ${item.product.totalStock} en stock (seuil: ${item.product.lowStockAlert})`,
                  tenantId: req.user!.tenantId,
                  metadata: { productId: item.productId, stock: item.product.totalStock },
                },
              });
            }
          }
        }
      }
    } catch (notifErr) {
      console.warn('Notification creation skipped:', (notifErr as Error).message);
    }

    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create invoice';
    res.status(500).json({ success: false, message });
  }
};

export const createStandalone = async (req: Request, res: Response): Promise<void> => {
  try {
    const { clientId, projectId, items, notes, dueDate } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: 'At least one line item is required' });
      return;
    }

    if (!(await refsInTenant(req.user!.tenantId, { clientId, projectId }))) {
      res.status(400).json(FOREIGN_REF);
      return;
    }

    const totalAmount = items.reduce((sum: number, item: { quantity: number; unitPrice: number }) => {
      return sum + (item.quantity * item.unitPrice);
    }, 0);

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: await generateInvoiceNumber(req.user!.tenantId),
        totalAmount,
        amountPaid: 0,
        amountDue: totalAmount,
        paymentStatus: 'PENDING',
        notes: notes || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        tenantId: req.user!.tenantId,
        clientId: clientId || null,
        projectId: projectId || null,
        createdById: req.user!.id,
        lineItems: {
          create: items.map((item: { description: string; quantity: number; unitPrice: number }) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.quantity * item.unitPrice,
          })),
        },
      },
      include: {
        client: true,
        lineItems: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create standalone invoice';
    res.status(500).json({ success: false, message });
  }
};

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const invoice = await prisma.invoice.findFirst({
      where: { id, tenantId: req.user!.tenantId },
      include: {
        client: true,
        order: { include: { items: { include: { product: true } } } },
        lineItems: true,
        payments: true,
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!invoice) {
      res.status(404).json({ success: false, message: 'Facture non trouvée' });
      return;
    }

    res.json({ success: true, data: invoice });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch invoice';
    res.status(500).json({ success: false, message });
  }
};

export const addPayment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { method, reference, notes } = req.body;
    const amount = Number(req.body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ success: false, message: 'Montant invalide' });
      return;
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: id as string, tenantId: req.user!.tenantId },
      include: { payments: true },
    });

    if (!invoice) {
      res.status(404).json({ success: false, message: 'Facture non trouvée' });
      return;
    }

    if (invoice.paymentStatus === 'PAID') {
      res.status(400).json({ success: false, message: 'Facture déjà payée' });
      return;
    }

    const newAmountPaid = invoice.amountPaid + amount;
    const amountDue = invoice.totalAmount - newAmountPaid;
    const paymentStatus = amountDue <= 0 ? 'PAID' : 'PARTIAL';

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.update({
        where: { id: id as string },
        data: {
          amountPaid: newAmountPaid,
          amountDue: Math.max(0, amountDue),
          paymentStatus,
          paidAt: paymentStatus === 'PAID' ? new Date() : undefined,
          payments: {
            create: {
              amount,
              method: method || 'CASH',
              reference: reference || null,
              notes: notes || null,
            },
          },
        },
        include: {
          client: true,
          order: { include: { items: { include: { product: true } } } },
          lineItems: true,
          payments: true,
          createdBy: { select: { id: true, firstName: true, lastName: true } },
        },
      });

      // Credit only this payment (order creation already credited the initial payment)
      if (invoice.clientId) {
        try {
          const pointsPerXFCFA = parseInt(process.env.LOYALTY_POINTS_PER_FCFA || '1000');
          const credited = Math.min(amount, Math.max(0, invoice.totalAmount - invoice.amountPaid));
          const pointsEarned =
            Math.floor(Math.min(newAmountPaid, invoice.totalAmount) / pointsPerXFCFA) -
            Math.floor(invoice.amountPaid / pointsPerXFCFA);
          const client = await tx.client.update({
            where: { id: invoice.clientId },
            data: {
              loyaltyPoints: { increment: Math.max(0, pointsEarned) },
              totalSpent: { increment: credited },
              ...(paymentStatus === 'PAID' && !invoice.orderId ? { totalOrders: { increment: 1 } } : {}),
              lastVisit: new Date(),
            },
          });
          const TIERS = [
            { name: 'PLATINUM', min: 1000 },
            { name: 'GOLD', min: 500 },
            { name: 'SILVER', min: 100 },
            { name: 'BRONZE', min: 0 },
          ];
          const newTier = TIERS.find((t) => client.loyaltyPoints >= t.min)?.name || 'BRONZE';
          if (newTier !== client.loyaltyTier) {
            await tx.client.update({
              where: { id: invoice.clientId },
              data: { loyaltyTier: newTier },
            });
          }
        } catch (loyaltyErr) {
          console.warn('Loyalty update skipped:', (loyaltyErr as Error).message);
        }
      }

      return inv;
    });

    void pushToTenant(req.user!.tenantId, {
      title: { fr: `💵 Paiement reçu ${fcfa(amount)}`, en: `💵 Payment received ${fcfa(amount)}` },
      body: {
        fr: `${updatedInvoice.client?.name || 'Client de passage'} · facture ${updatedInvoice.invoiceNumber}${updatedInvoice.amountDue > 0 ? ` · reste ${fcfa(updatedInvoice.amountDue)}` : ' · soldée'}`,
        en: `${updatedInvoice.client?.name || 'Walk-in client'} · invoice ${updatedInvoice.invoiceNumber}${updatedInvoice.amountDue > 0 ? ` · ${fcfa(updatedInvoice.amountDue)} left` : ' · paid'}`,
      },
      url: '/invoices',
      tag: `invoice-${updatedInvoice.id}`,
    }, req.user!.id);
    res.json({ success: true, data: updatedInvoice });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to add payment';
    res.status(500).json({ success: false, message });
  }
};
