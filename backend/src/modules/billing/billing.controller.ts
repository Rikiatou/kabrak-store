import { Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { omService } from '../../services/orangeMoneyService';
import { BRANCH_PRICE, PLAN_PRICES, monthlyPrice } from '../../config/pricing';
import { notifyAdmin } from '../../services/telegram';
import { billingTenantId, syncIncludedBranches } from '../../utils/branches';

export const getSubscription = async (req: Request, res: Response): Promise<void> => {
  try {
    const tid = await billingTenantId(req.user!.tenantId);
    const subscription = await prisma.subscription.findUnique({
      where: { tenantId: tid },
      include: { tenant: { select: { name: true, plan: true, parentTenantId: true, includedInParent: true } } },
    });

    if (!subscription) {
      res.status(404).json({ success: false, message: 'Aucun abonnement trouvé' });
      return;
    }

    const isExpired = new Date() > subscription.endDate;
    const daysRemaining = Math.max(
      0,
      Math.ceil((subscription.endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    );

    res.json({
      success: true,
      data: { ...subscription, isExpired, daysRemaining, isBranch: !!subscription.tenant.parentTenantId && !subscription.tenant.includedInParent, branchPrice: BRANCH_PRICE },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch subscription';
    res.status(500).json({ success: false, message });
  }
};

export const getPricing = (_req: Request, res: Response): void => {
  res.json({ success: true, data: omService.getPricing() });
};

export const changePlan = async (req: Request, res: Response): Promise<void> => {
  try {
    const tid = await billingTenantId(req.user!.tenantId);
    const { plan } = req.body;
    const price = PLAN_PRICES[plan as string];
    if (!price) {
      res.status(400).json({ success: false, message: 'Plan invalide' });
      return;
    }

    // A paid upgrade goes through payment (initiatePayment); here only a trial or a downgrade.
    const current = await prisma.subscription.findUnique({ where: { tenantId: tid }, select: { status: true, plan: true } });
    const isTrial = current?.status === 'TRIAL';
    if (!current || (!isTrial && price > (PLAN_PRICES[current.plan] ?? 0))) {
      res.status(402).json({ success: false, code: 'PAYMENT_REQUIRED', message: 'Payez la nouvelle offre pour en profiter' });
      return;
    }

    await prisma.$transaction([
      prisma.subscription.update({
        where: { tenantId: tid },
        data: { plan, priceMonthly: price },
      }),
      prisma.tenant.update({
        where: { id: tid },
        data: { plan },
      }),
    ]);

    res.json({ success: true, message: 'Plan mis à jour' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to change plan';
    res.status(500).json({ success: false, message });
  }
};

export const initiatePayment = async (req: Request, res: Response): Promise<void> => {
  try {
    const tid = await billingTenantId(req.user!.tenantId);
    const { months = 1 } = req.body;
    let { plan } = req.body;
    if (!PLAN_PRICES[plan as string]) {
      res.status(400).json({ success: false, message: 'Plan invalide' });
      return;
    }

    let { total, planName } = omService.calculateTotal(plan as string, months as number);
    const payer = await prisma.tenant.findUnique({ where: { id: tid }, select: { parentTenantId: true, includedInParent: true } });
    if (payer?.parentTenantId && !payer.includedInParent) {
      plan = 'BUSINESS';
      total = BRANCH_PRICE * (months as number);
      planName = 'KABRAK BUSINESS - boutique supplémentaire';
    }

    // Repeated clicks on "Pay" reuse the same pending request instead of creating duplicates.
    const reused = omService.isConfigured() ? null : await prisma.billingPayment.findFirst({
      where: {
        tenantId: tid,
        plan: plan as string,
        months: months as number,
        amountXAF: total,
        status: 'PENDING',
        mode: 'manual',
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
    });
    const orderId = reused?.omOrderId || `KBS-${Date.now()}-${tid.slice(0, 8)}`;

    const billing = reused ?? await prisma.billingPayment.create({
      data: {
        tenantId: tid,
        plan: plan as string,
        months: months as number,
        amountXAF: total,
        omOrderId: orderId,
        status: 'PENDING',
        mode: 'manual',
      },
    });

    if (omService.isConfigured()) {
      try {
        const omRes = await omService.initiatePayment({
          orderId,
          amountXAF: total,
          description: `${planName} - ${months} mois - KABRAK Store`,
        });
        await prisma.billingPayment.update({
          where: { id: billing.id },
          data: { payToken: omRes.pay_token, mode: 'redirect' },
        });
        res.json({
          success: true,
          data: {
            paymentId: billing.id,
            mode: 'redirect',
            paymentUrl: omRes.payment_url,
            amountXAF: total,
          },
        });
        return;
      } catch (omErr) {
        console.error('OM API error, fallback to manual:', (omErr as Error).message);
      }
    }

    const tenant = reused ? null : await prisma.tenant.findUnique({ where: { id: tid }, select: { name: true } });
    if (!reused) notifyAdmin(
      `💰 Nouveau paiement à valider\n${tenant?.name || tid}\n${planName} · ${months} mois · ${total.toLocaleString('fr-FR')} FCFA\nRéf : ${orderId}\nhttps://admin.kabrakeng.com/payments`,
    );

    res.json({
      success: true,
      data: {
        paymentId: billing.id,
        mode: 'manual',
        amountXAF: total,
        months,
        plan,
        planName,
        instructions: {
          number: process.env.OM_MERCHANT_NUMBER || '+237 655 806 851',
          ussd: process.env.OM_USSD_CODE || '#150*46*1341156#',
          reference: orderId,
          steps: [
            `Composez ${process.env.OM_USSD_CODE || '#150*46*1341156#'} depuis votre téléphone Orange`,
            `Entrez le montant : ${total.toLocaleString()} FCFA`,
            `Mettez la référence : ${orderId}`,
            'Entrez votre code secret Orange Money',
            'Validez et attendez le SMS de confirmation',
            'Envoyez la capture du SMS sur WhatsApp pour confirmation rapide',
          ],
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur lors du paiement';
    res.status(500).json({ success: false, message });
  }
};

export const getPaymentStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const tid = await billingTenantId(req.user!.tenantId);
    const paymentId = req.params.paymentId as string;
    const billing = await prisma.billingPayment.findFirst({
      where: { id: paymentId, tenantId: tid },
    });
    if (!billing) {
      res.status(404).json({ success: false, message: 'Paiement introuvable' });
      return;
    }

    if (billing.mode === 'redirect' && billing.payToken && billing.status === 'PENDING') {
      try {
        const omStatus = await omService.checkStatus(billing.payToken);
        if (omStatus.status === 'SUCCESS') {
          await confirmBillingPayment(billing.id);
          res.json({ success: true, data: { status: 'SUCCEEDED' } });
          return;
        }
      } catch {
        // silent
      }
    }

    res.json({
      success: true,
      data: { status: billing.status, amountXAF: billing.amountXAF },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur';
    res.status(500).json({ success: false, message });
  }
};

export const webhook = async (req: Request, res: Response): Promise<void> => {
  try {
    const sig = req.headers['x-orange-signature'] as string | undefined;
    if (!omService.verifyWebhook(req.body, sig)) {
      res.status(401).json({ success: false, message: 'Signature invalide' });
      return;
    }

    const { order_id, status } = req.body as { order_id?: string; status?: string };

    if (status === 'SUCCESS' && order_id) {
      const billing = await prisma.billingPayment.findFirst({
        where: { omOrderId: order_id },
      });
      if (billing && billing.status === 'PENDING') {
        await confirmBillingPayment(billing.id);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ success: false, message: 'Erreur webhook' });
  }
};

export const getHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const tid = await billingTenantId(req.user!.tenantId);
    const payments = await prisma.billingPayment.findMany({
      where: { tenantId: tid },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ success: true, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur' });
  }
};

async function confirmBillingPayment(billingId: string): Promise<void> {
  // Use a transaction with conditional update for idempotency.
  // Only update if status is still PENDING — concurrent callers will see SUCCEEDED and skip.
  const result = await prisma.billingPayment.updateMany({
    where: { id: billingId, status: 'PENDING' },
    data: { status: 'SUCCEEDED', confirmedAt: new Date() },
  });

  // If no row was updated, another caller already confirmed — skip subscription extension
  if (result.count === 0) {
    console.log(`[BILLING] Payment ${billingId} already confirmed — skipping`);
    return;
  }

  const billing = await prisma.billingPayment.findUnique({ where: { id: billingId } });
  if (!billing) return;

  const sub = await prisma.subscription.findUnique({
    where: { tenantId: billing.tenantId },
  });
  if (!sub) return;

  const now = new Date();
  const start = sub.endDate > now ? sub.endDate : now;
  const end = new Date(start);
  end.setMonth(end.getMonth() + billing.months);

  const planKey = billing.plan as keyof typeof PLAN_PRICES;
  const payer = await prisma.tenant.findUnique({ where: { id: billing.tenantId }, select: { parentTenantId: true, includedInParent: true } });

  await prisma.subscription.update({
    where: { tenantId: billing.tenantId },
    data: {
      plan: planKey as 'STORE' | 'SHOP' | 'BUSINESS',
      status: 'ACTIVE',
      priceMonthly: monthlyPrice(planKey, payer) || 4900,
      startDate: start,
      endDate: end,
    },
  });

  await prisma.tenant.update({
    where: { id: billing.tenantId },
    data: { plan: planKey as 'STORE' | 'SHOP' | 'BUSINESS' },
  });
  await syncIncludedBranches(billing.tenantId, planKey as 'STORE' | 'SHOP' | 'BUSINESS');
}
