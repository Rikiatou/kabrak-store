import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { CreateProductInput, UpdateProductInput } from './products.schema';
import { StockError, STOCK_SELECT, lowStockLines, moveStock, notifyLowStock, readVariants, readTiers } from '../../utils/stock';
import { canSeeCosts, hideProductCost } from '../../utils/costs';
import { logActivity } from '../../utils/activity';
import { effectivePlan } from '../../utils/plan';

const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'ORANGE_MONEY', 'MTN_MOMO', 'BANK_TRANSFER', 'OTHER'];
export const EXPIRY_SOON_DAYS = 30;
export const expirySoonLimit = (days = EXPIRY_SOON_DAYS) => new Date(Date.now() + days * 24 * 3600 * 1000);

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = '1', limit = '20', search, categoryId, businessType } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: Record<string, unknown> = { tenantId: req.user!.tenantId };
    if (req.query.includeInactive !== 'true') where.isActive = true;
    // Ingredients stay out of the till, orders and storefront unless asked for
    if (req.query.ingredients === 'only') where.isIngredient = true;
    else if (req.query.ingredients !== 'include') where.isIngredient = false;
    if (search) {
      const q = (search as string).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { barcode: q },
        { sku: q },
      ];
    }
    if (categoryId) where.categoryId = categoryId as string;
    if (businessType) where.businessType = businessType as string;
    const expiringOnly = req.query.expiry === 'soon';
    if (expiringOnly) {
      where.expiryDate = { not: null, lte: expirySoonLimit() };
      where.totalStock = { gt: 0 };
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { category: true },
        skip,
        take: parseInt(limit as string),
        orderBy: expiringOnly ? { expiryDate: 'asc' } : { createdAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      success: true,
      data: canSeeCosts(req.user!.role) ? products : products.map(hideProductCost),
      pagination: {
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        pages: Math.ceil(total / parseInt(limit as string)),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch products';
    res.status(500).json({ success: false, message });
  }
};

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const product = await prisma.product.findFirst({
      where: { id, tenantId: req.user!.tenantId },
      include: { category: true },
    });

    if (!product) {
      res.status(404).json({ success: false, message: 'Produit non trouvé' });
      return;
    }

    res.json({ success: true, data: canSeeCosts(req.user!.role) ? product : hideProductCost(product) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch product';
    res.status(500).json({ success: false, message });
  }
};

const normalizeBarcode = (value: unknown): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const code = String(value).trim();
  return code || null;
};

// A barcode must point to a single product (or variant) of the shop, otherwise scanning would add the wrong item.
const barcodeTakenBy = async (tenantId: string, barcode: string | null | undefined, excludeId?: string) => {
  if (!barcode) return null;
  return prisma.product.findFirst({
    where: {
      tenantId, isActive: true, ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [{ barcode }, { variants: { array_contains: [{ barcode }] } }],
    },
    select: { name: true },
  });
};

type VariantInput = { variants?: unknown; totalStock?: number; packSize?: number | null; packPrice?: number | null; priceTiers?: unknown };

/** Cleans variants (unique names, stock as integers) and keeps totalStock = sum of variant stock. Returns an error message or null. */
const prepareVariants = (data: VariantInput): string | null => {
  if (data.priceTiers !== undefined) {
    const tiers = readTiers(data.priceTiers);
    data.priceTiers = tiers.length ? tiers : Prisma.DbNull;
  }
  if (data.variants === undefined) return null;
  const variants = readVariants(data.variants);
  const names = new Set<string>();
  for (const v of variants) {
    const key = v.name.toLowerCase();
    if (names.has(key)) return `La variante « ${v.name} » existe deux fois`;
    names.add(key);
  }
  const codes = variants.map((v) => v.barcode).filter(Boolean);
  if (new Set(codes).size !== codes.length) return 'Deux variantes ont le même code-barres';
  data.variants = variants.length ? variants : Prisma.DbNull;
  if (variants.length) data.totalStock = variants.reduce((sum, v) => sum + v.stock, 0);
  if (!data.packSize) { data.packSize = null; data.packPrice = null; }
  return null;
};

const variantBarcodeTaken = async (tenantId: string, variants: unknown, excludeId?: string) => {
  for (const v of readVariants(variants)) {
    if (!v.barcode) continue;
    const taken = await barcodeTakenBy(tenantId, v.barcode, excludeId);
    if (taken) return { code: v.barcode, name: taken.name };
  }
  return null;
};

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const data = req.body as CreateProductInput;
    if (data.recipe && !(await hasRecipes(req.user!.tenantId))) { res.status(403).json(RECIPES_LOCKED); return; }
    data.barcode = normalizeBarcode(data.barcode);
    const invalid = prepareVariants(data);
    if (invalid) { res.status(400).json({ success: false, code: 'INVALID_VARIANTS', message: invalid }); return; }
    const taken = await barcodeTakenBy(req.user!.tenantId, data.barcode) || await variantBarcodeTaken(req.user!.tenantId, data.variants);
    if (taken) {
      res.status(409).json({ success: false, message: `Ce code-barres est déjà utilisé par « ${taken.name} »` });
      return;
    }

    const product = await prisma.product.create({
      data: {
        ...data,
        variants: data.variants as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined, priceTiers: data.priceTiers as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined, recipe: data.recipe as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined,
        tenantId: req.user!.tenantId,
      },
      include: { category: true },
    });

    res.status(201).json({ success: true, data: product });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create product';
    res.status(500).json({ success: false, message });
  }
};

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const data = req.body as UpdateProductInput;
    if (data.recipe && !(await hasRecipes(req.user!.tenantId))) { res.status(403).json(RECIPES_LOCKED); return; }

    const existing = await prisma.product.findFirst({
      where: { id, tenantId: req.user!.tenantId },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Produit non trouvé' });
      return;
    }

    data.barcode = normalizeBarcode(data.barcode);
    const invalid = prepareVariants(data);
    if (invalid) { res.status(400).json({ success: false, code: 'INVALID_VARIANTS', message: invalid }); return; }
    const taken = await barcodeTakenBy(req.user!.tenantId, data.barcode, id) || await variantBarcodeTaken(req.user!.tenantId, data.variants, id);
    if (taken) {
      res.status(409).json({ success: false, message: `Ce code-barres est déjà utilisé par « ${taken.name} »` });
      return;
    }

    const product = await prisma.product.update({
      where: { id },
      data: { ...data, variants: data.variants as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined, priceTiers: data.priceTiers as Prisma.InputJsonValue | typeof Prisma.DbNull | undefined, recipe: data.recipe === null ? Prisma.DbNull : data.recipe as Prisma.InputJsonValue | undefined },
      include: { category: true },
    });

    const changes: string[] = [];
    if (existing.sellingPrice !== product.sellingPrice) changes.push(`prix de vente ${existing.sellingPrice} → ${product.sellingPrice} F`);
    if (existing.costPrice !== product.costPrice) changes.push(`prix d'achat ${existing.costPrice ?? 0} → ${product.costPrice ?? 0} F`);
    if (existing.totalStock !== product.totalStock) changes.push(`stock ${existing.totalStock} → ${product.totalStock}`);
    if (JSON.stringify(existing.variants ?? null) !== JSON.stringify(product.variants ?? null)) changes.push('variantes modifiées');
    if (changes.length) logActivity(req, 'PRODUCT_UPDATE', `${product.name} : ${changes.join(', ')}`, { type: 'product', id });

    res.json({ success: true, data: product });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update product';
    res.status(500).json({ success: false, message });
  }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.product.findFirst({
      where: { id, tenantId: req.user!.tenantId },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Produit non trouvé' });
      return;
    }

    const soldCount = await prisma.orderItem.count({ where: { productId: id } });
    if (soldCount > 0) {
      await prisma.product.update({ where: { id }, data: { isActive: false } });
      logActivity(req, 'PRODUCT_DELETE', `${existing.name} retiré (archivé, déjà vendu)`, { type: 'product', id });
      res.json({ success: true, archived: true, message: 'Produit archivé (déjà vendu)' });
      return;
    }

    await prisma.product.delete({ where: { id } });
    logActivity(req, 'PRODUCT_DELETE', `${existing.name} supprimé`, { type: 'product', id });
    res.json({ success: true, message: 'Produit supprimé' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete product';
    res.status(500).json({ success: false, message });
  }
};

export const findByBarcode = async (req: Request, res: Response): Promise<void> => {
  try {
    const code = req.params.code as string;
    const product = await prisma.product.findFirst({
      where: {
        tenantId: req.user!.tenantId,
        isActive: true,
        OR: [{ barcode: code.trim() }, { sku: code.trim() }, { variants: { array_contains: [{ barcode: code.trim() }] } }],
      },
      include: { category: true },
    });

    if (!product) {
      res.status(404).json({ success: false, message: 'Produit non trouvé avec ce code' });
      return;
    }

    const variant = readVariants(product.variants).find((v) => v.barcode === code.trim());
    res.json({ success: true, data: canSeeCosts(req.user!.role) ? product : hideProductCost(product), variant: variant?.name ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur recherche code-barres';
    res.status(500).json({ success: false, message });
  }
};

// Shop's own codes: EAN-13 starting with 2 (range reserved for in-store use), so any scanner reads them.
const ean13 = (body12: string) => {
  const sum = body12.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return body12 + ((10 - (sum % 10)) % 10);
};

const tenantCodes = async (tenantId: string): Promise<Set<string>> => {
  const rows = await prisma.product.findMany({ where: { tenantId }, select: { barcode: true, sku: true, variants: true } });
  const codes = new Set<string>();
  for (const r of rows) {
    if (r.barcode) codes.add(r.barcode);
    if (r.sku) codes.add(r.sku);
    for (const v of readVariants(r.variants)) if (v.barcode) codes.add(v.barcode);
  }
  return codes;
};

const newShopCode = (taken: Set<string>): string => {
  for (;;) {
    const code = ean13('2' + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join(''));
    if (!taken.has(code)) { taken.add(code); return code; }
  }
};

export const generateBarcode = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, data: { code: newShopCode(await tenantCodes(req.user!.tenantId)) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error instanceof Error ? error.message : 'Erreur génération code-barres' });
  }
};

/** Gives a code to every active product (and variant) that has none, so all items can get a label. */
export const assignBarcodes = async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = req.user!.tenantId;
    const taken = await tenantCodes(tenantId);
    const products = await prisma.product.findMany({ where: { tenantId, isActive: true }, select: { id: true, barcode: true, variants: true } });
    let assigned = 0;
    for (const p of products) {
      const variants = readVariants(p.variants);
      if (variants.length) {
        if (variants.every((v) => v.barcode)) continue;
        const next = variants.map((v) => (v.barcode ? v : { ...v, barcode: newShopCode(taken) }));
        assigned += next.length - variants.filter((v) => v.barcode).length;
        await prisma.product.update({ where: { id: p.id }, data: { variants: next as unknown as Prisma.InputJsonValue } });
      } else if (!p.barcode) {
        await prisma.product.update({ where: { id: p.id }, data: { barcode: newShopCode(taken) } });
        assigned += 1;
      }
    }
    res.json({ success: true, data: { assigned } });
  } catch (error) {
    res.status(500).json({ success: false, message: error instanceof Error ? error.message : 'Erreur attribution codes-barres' });
  }
};

export const getLowStock = async (req: Request, res: Response): Promise<void> => {
  try {
    const products = await prisma.product.findMany({
      where: { tenantId: req.user!.tenantId, isActive: true, isService: false },
      include: { category: true },
      orderBy: { totalStock: 'asc' },
    });
    const low = products.filter((p) => lowStockLines(p).length > 0);
    res.json({ success: true, data: canSeeCosts(req.user!.role) ? low : low.map(hideProductCost) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch low stock products';
    res.status(500).json({ success: false, message });
  }
};

/** Products still in stock that are expired or expire within `days` (default 30), soonest first. */
export const getExpiring = async (req: Request, res: Response): Promise<void> => {
  try {
    const days = Math.min(365, Math.max(1, parseInt(String(req.query.days ?? EXPIRY_SOON_DAYS)) || EXPIRY_SOON_DAYS));
    const products = await prisma.product.findMany({
      where: { tenantId: req.user!.tenantId, isActive: true, isService: false, totalStock: { gt: 0 }, expiryDate: { not: null, lte: expirySoonLimit(days) } },
      select: { id: true, name: true, totalStock: true, expiryDate: true, packSize: true, packName: true },
      orderBy: { expiryDate: 'asc' },
      take: 200,
    });
    res.json({ success: true, data: products });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch expiring products';
    res.status(500).json({ success: false, message });
  }
};

export const restock = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const tenantId = req.user!.tenantId;
    const quantity = Math.floor(Number(req.body.quantity));
    const unitCost = req.body.unitCost === undefined || req.body.unitCost === '' ? null : Number(req.body.unitCost);
    const variant = typeof req.body.variant === 'string' && req.body.variant.trim() ? req.body.variant.trim() : null;
    const supplierId = typeof req.body.supplierId === 'string' && req.body.supplierId ? req.body.supplierId : null;
    const recordExpense = req.body.recordExpense !== false;
    const paymentMethod = PAYMENT_METHODS.includes(req.body.paymentMethod) ? req.body.paymentMethod : 'CASH';
    const expiryDate = typeof req.body.expiryDate === 'string' && req.body.expiryDate ? new Date(req.body.expiryDate) : null;

    if (!Number.isFinite(quantity) || quantity <= 0) {
      res.status(400).json({ success: false, code: 'INVALID_QUANTITY', message: 'Quantité invalide' });
      return;
    }
    if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      res.status(400).json({ success: false, code: 'INVALID_COST', message: "Prix d'achat invalide" });
      return;
    }
    if (expiryDate && Number.isNaN(expiryDate.getTime())) {
      res.status(400).json({ success: false, code: 'INVALID_DATE', message: 'Date de péremption invalide' });
      return;
    }

    const product = await prisma.product.findFirst({ where: { id, tenantId }, select: { ...STOCK_SELECT, expiryDate: true } });
    if (!product) {
      res.status(404).json({ success: false, message: 'Produit introuvable' });
      return;
    }
    if (supplierId && !(await prisma.supplier.findFirst({ where: { id: supplierId, tenantId } }))) {
      res.status(404).json({ success: false, message: 'Fournisseur introuvable' });
      return;
    }

    const variants = readVariants(product.variants);
    const v = variants.find((x) => x.name.toLowerCase() === (variant || '').toLowerCase());
    if (variants.length > 0 && !v) {
      res.status(400).json({ success: false, code: 'UNKNOWN_VARIANT', message: variant ? `Variante inconnue : ${variant}` : 'Choisissez la variante' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      // With variants, the purchase price is the variant's own; otherwise the product's.
      await moveStock(tx, product, variant, quantity, true, v && unitCost !== null ? { costPrice: unitCost } : undefined);
      const data: Prisma.ProductUpdateInput = {};
      if (unitCost !== null && !v) data.costPrice = unitCost;
      // Items already on the shelf expire first: keep their date while some are left.
      if (expiryDate) {
        const keepOld = product.totalStock > 0 && product.expiryDate && product.expiryDate < expiryDate;
        if (!keepOld) data.expiryDate = expiryDate;
      }
      const p = Object.keys(data).length
        ? await tx.product.update({ where: { id }, data })
        : await tx.product.findUniqueOrThrow({ where: { id } });
      const cost = unitCost ?? v?.costPrice ?? product.costPrice ?? 0;
      if (recordExpense && cost > 0) {
        await tx.expense.create({
          data: {
            amount: cost * quantity,
            category: 'STOCK',
            description: `${product.name}${variant ? ` · ${variant}` : ''} × ${quantity}`,
            paymentMethod,
            supplierId,
            tenantId,
            createdById: req.user!.id,
          },
        });
      }
      return p;
    });

    await notifyLowStock(tenantId, [id]).catch((e) => console.error('low stock alert', e));
    logActivity(req, 'PRODUCT_RESTOCK', `${product.name}${variant ? ` · ${variant}` : ''} : +${quantity} en stock${unitCost !== null ? ` (achat ${unitCost} F)` : ''}`, { type: 'product', id });
    res.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof StockError) {
      res.status(400).json({ success: false, code: 'UNKNOWN_VARIANT', message: error.message });
      return;
    }
    const message = error instanceof Error ? error.message : 'Failed to restock product';
    res.status(500).json({ success: false, message });
  }
};

const LOSS_REASONS = ['UNSOLD', 'EXPIRED', 'DAMAGED', 'OTHER'];
const LOSS_LABELS: Record<string, string> = { UNSOLD: 'Invendus', EXPIRED: 'Périmés', DAMAGED: 'Abîmés / cassés', OTHER: 'Autre perte' };

/** Unsold bread, expired or broken items: removed from stock, cost counted as a loss in the profit. */
export const recordLosses = async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = req.user!.tenantId;
    const reason = LOSS_REASONS.includes(req.body.reason) ? req.body.reason as string : 'UNSOLD';
    const note = typeof req.body.note === 'string' && req.body.note.trim() ? req.body.note.trim().slice(0, 300) : null;
    const raw: unknown[] = Array.isArray(req.body.items) ? req.body.items : [];
    const items = raw
      .map((x) => {
        const r = (x || {}) as Record<string, unknown>;
        return {
          productId: typeof r.productId === 'string' ? r.productId : '',
          variant: typeof r.variant === 'string' && r.variant.trim() ? r.variant.trim() : null,
          quantity: Math.floor(Number(r.quantity)),
        };
      })
      .filter((x) => x.productId && Number.isFinite(x.quantity) && x.quantity > 0);
    if (items.length === 0 || items.length > 200) {
      res.status(400).json({ success: false, code: 'INVALID_QUANTITY', message: 'Indiquez au moins une quantité' });
      return;
    }

    const ids = [...new Set(items.map((x) => x.productId))];
    const found = await prisma.product.count({ where: { id: { in: ids }, tenantId } });
    if (found !== ids.length) {
      res.status(404).json({ success: false, message: 'Produit introuvable' });
      return;
    }

    const lines = await prisma.$transaction(async (tx) => {
      const out: Array<{ name: string; quantity: number; amount: number }> = [];
      for (const it of items) {
        // Re-read each time: two lines may touch different variants of the same product.
        const product = await tx.product.findFirstOrThrow({ where: { id: it.productId, tenantId }, select: STOCK_SELECT });
        const variants = readVariants(product.variants);
        const v = variants.find((x) => x.name.toLowerCase() === (it.variant || '').toLowerCase());
        if (variants.length > 0 && !v) throw new StockError(`Choisissez la variante de "${product.name}"`);
        await moveStock(tx, product, it.variant, -it.quantity, true);
        const unitCost = v?.costPrice ?? product.costPrice ?? 0;
        const name = it.variant ? `${product.name} · ${it.variant}` : product.name;
        await tx.stockLoss.create({
          data: {
            tenantId, productId: product.id, productName: product.name, variant: it.variant,
            quantity: it.quantity, unitCost, amount: unitCost * it.quantity, reason, note, createdById: req.user!.id,
          },
        });
        out.push({ name, quantity: it.quantity, amount: unitCost * it.quantity });
      }
      return out;
    });

    const total = lines.reduce((s, l) => s + l.amount, 0);
    logActivity(
      req,
      'STOCK_LOSS',
      `${LOSS_LABELS[reason]} : ${lines.map((l) => `${l.name} × ${l.quantity}`).join(', ')}`,
      { type: 'stock_loss' },
      { reason, note, total, lines },
    );
    res.json({ success: true, data: { count: lines.length, amount: canSeeCosts(req.user!.role) ? total : undefined } });
  } catch (error) {
    if (error instanceof StockError) {
      res.status(400).json({ success: false, code: 'STOCK', message: error.message });
      return;
    }
    const message = error instanceof Error ? error.message : 'Failed to record losses';
    res.status(500).json({ success: false, message });
  }
};

export const getLosses = async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = req.user!.tenantId;
    const from = typeof req.query.from === 'string' ? new Date(`${req.query.from}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0));
    const to = typeof req.query.to === 'string' ? new Date(new Date(`${req.query.to}T00:00:00`).getTime() + 24 * 3600 * 1000) : new Date(from.getTime() + 24 * 3600 * 1000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      res.status(400).json({ success: false, message: 'Date invalide' });
      return;
    }
    const where = { tenantId, createdAt: { gte: from, lt: to } };
    const [rows, sum] = await Promise.all([
      prisma.stockLoss.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 }),
      prisma.stockLoss.aggregate({ where, _sum: { amount: true, quantity: true } }),
    ]);
    const showCosts = canSeeCosts(req.user!.role);
    res.json({
      success: true,
      data: {
        items: rows.map((r) => (showCosts ? r : { ...r, unitCost: undefined, amount: undefined })),
        quantity: sum._sum.quantity || 0,
        amount: showCosts ? sum._sum.amount || 0 : undefined,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load losses';
    res.status(500).json({ success: false, message });
  }
};

const hasRecipes = async (tenantId: string) => {
  const plan = await effectivePlan(tenantId);
  return plan === 'SHOP' || plan === 'BUSINESS';
};
const RECIPES_LOCKED = { success: false, code: 'PLAN_REQUIRED', requiredPlans: ['SHOP', 'BUSINESS'], message: 'Les recettes sont incluses dans les offres SHOP et BUSINESS.' };

interface Recipe { yield: number; items: Array<{ productId: string; quantity: number }> }
const readRecipe = (raw: unknown): Recipe | null => {
  const r = raw as Recipe | null;
  if (!r || typeof r !== 'object' || !(Number(r.yield) > 0) || !Array.isArray(r.items) || r.items.length === 0) return null;
  return { yield: Number(r.yield), items: r.items.filter((i) => i && typeof i.productId === 'string' && Number(i.quantity) > 0) };
};
const round2 = (x: number) => Math.round(x * 100) / 100;

/** Morning production: adds what was baked to stock and, for products with a recipe, uses up the ingredients. */
export const recordProduction = async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = req.user!.tenantId;
    // Recipes come with SHOP and BUSINESS
    const useRecipes = req.body.useRecipes !== false && (await hasRecipes(tenantId));
    const raw: unknown[] = Array.isArray(req.body.items) ? req.body.items : [];
    const items = raw
      .map((x) => {
        const r = (x || {}) as Record<string, unknown>;
        return {
          productId: typeof r.productId === 'string' ? r.productId : '',
          variant: typeof r.variant === 'string' && r.variant.trim() ? r.variant.trim() : null,
          quantity: Math.floor(Number(r.quantity)),
        };
      })
      .filter((x) => x.productId && Number.isFinite(x.quantity) && x.quantity > 0 && x.quantity <= 1000000);
    if (items.length === 0 || items.length > 200) {
      res.status(400).json({ success: false, code: 'INVALID_QUANTITY', message: 'Indiquez au moins une quantité produite' });
      return;
    }
    const ids = [...new Set(items.map((x) => x.productId))];
    const found = await prisma.product.count({ where: { id: { in: ids }, tenantId, isService: false } });
    if (found !== ids.length) {
      res.status(404).json({ success: false, message: 'Produit introuvable' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const lines: Array<{ name: string; quantity: number; unitCost: number | null }> = [];
      const used = new Map<string, { name: string; used: number; left: number }>();
      for (const it of items) {
        const product = await tx.product.findFirstOrThrow({ where: { id: it.productId, tenantId }, select: { ...STOCK_SELECT, recipe: true } });
        await moveStock(tx, product, it.variant, it.quantity, true);
        const recipe = useRecipes ? readRecipe(product.recipe) : null;
        let unitCost: number | null = null;
        if (recipe) {
          let batchCost = 0;
          for (const ing of recipe.items) {
            const ingredient = await tx.product.findFirst({ where: { id: ing.productId, tenantId }, select: STOCK_SELECT });
            if (!ingredient) continue;
            batchCost += (ingredient.costPrice || 0) * ing.quantity;
            const units = Math.round((ing.quantity * it.quantity) / recipe.yield);
            if (units > 0) await moveStock(tx, ingredient, null, -units, false);
            const left = await tx.product.findUnique({ where: { id: ingredient.id }, select: { totalStock: true } });
            const u = used.get(ingredient.id) ?? { name: ingredient.name, used: 0, left: 0 };
            u.used += units;
            u.left = left?.totalStock ?? 0;
            used.set(ingredient.id, u);
          }
          unitCost = round2(batchCost / recipe.yield);
          // Cost price follows the recipe so profit uses the real cost of what was baked
          if (unitCost > 0 && readVariants(product.variants).length === 0) {
            await tx.product.update({ where: { id: product.id }, data: { costPrice: unitCost } });
          }
        }
        lines.push({ name: it.variant ? `${product.name} · ${it.variant}` : product.name, quantity: it.quantity, unitCost });
      }
      return { lines, ingredients: [...used.values()] };
    });

    await notifyLowStock(tenantId, [...new Set(items.map((i) => i.productId))]).catch((e) => console.error('low stock alert', e));
    logActivity(
      req,
      'PRODUCTION',
      `Production : ${result.lines.map((l) => `${l.name} × ${l.quantity}`).join(', ')}`,
      { type: 'production' },
      { lines: result.lines, ingredients: result.ingredients },
    );
    const showCosts = canSeeCosts(req.user!.role);
    res.json({
      success: true,
      data: {
        lines: result.lines.map((l) => (showCosts ? l : { ...l, unitCost: undefined })),
        ingredients: result.ingredients,
        shortages: result.ingredients.filter((i) => i.left < 0).map((i) => i.name),
      },
    });
  } catch (error) {
    if (error instanceof StockError) {
      res.status(400).json({ success: false, code: 'STOCK', message: error.message });
      return;
    }
    const message = error instanceof Error ? error.message : 'Failed to record production';
    res.status(500).json({ success: false, message });
  }
};

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** How much to bake tomorrow: average sold on the same weekday (or on recent open days), minus what is still in stock. */
export const getProductionPlan = async (req: Request, res: Response): Promise<void> => {
  try {
    const tenantId = req.user!.tenantId;
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - 28);
    const [products, items, losses] = await Promise.all([
      prisma.product.findMany({
        where: { tenantId, isActive: true, isService: false, isIngredient: false },
        select: { id: true, name: true, totalStock: true, variants: true },
        orderBy: { name: 'asc' },
        take: 300,
      }),
      prisma.orderItem.findMany({
        where: { order: { tenantId, status: { not: 'CANCELLED' }, createdAt: { gte: since } } },
        select: { productId: true, variant: true, quantity: true, packSize: true, order: { select: { createdAt: true } } },
      }),
      prisma.stockLoss.findMany({ where: { tenantId, createdAt: { gte: since } }, select: { productId: true, variant: true, quantity: true, createdAt: true } }),
    ]);

    const key = (productId: string | null, variant: string | null) => `${productId}::${(variant || '').toLowerCase()}`;
    const openDays = new Set<string>();
    const sold = new Map<string, Map<string, number>>();
    for (const it of items) {
      const day = dayKey(it.order.createdAt);
      openDays.add(day);
      const k = key(it.productId, it.variant);
      const m = sold.get(k) ?? new Map<string, number>();
      m.set(day, (m.get(day) ?? 0) + it.quantity * (it.packSize || 1));
      sold.set(k, m);
    }
    const lost = new Map<string, Map<string, number>>();
    for (const l of losses) {
      const day = dayKey(l.createdAt);
      const k = key(l.productId, l.variant);
      const m = lost.get(k) ?? new Map<string, number>();
      m.set(day, (m.get(day) ?? 0) + l.quantity);
      lost.set(k, m);
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sameWeekday = [...openDays].filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === tomorrow.getDay());
    const recent = [...openDays].sort().slice(-14);
    const basis: 'weekday' | 'recent' = sameWeekday.length >= 2 ? 'weekday' : 'recent';
    const days = basis === 'weekday' ? sameWeekday : recent;
    const avg = (m: Map<string, number> | undefined) => (m && days.length ? days.reduce((s, d) => s + (m.get(d) ?? 0), 0) / days.length : 0);

    const rows = products.flatMap((p) => {
      const variants = readVariants(p.variants);
      const entries = variants.length
        ? variants.map((v) => ({ variant: v.name as string | null, stock: Number(v.stock) || 0 }))
        : [{ variant: null as string | null, stock: p.totalStock }];
      return entries.map(({ variant, stock }) => {
        const k = key(p.id, variant);
        const avgSold = avg(sold.get(k));
        const avgUnsold = avg(lost.get(k));
        const target = Math.ceil(avgSold);
        return {
          productId: p.id,
          variant,
          name: variant ? `${p.name} · ${variant}` : p.name,
          stock,
          avgSold: Math.round(avgSold * 10) / 10,
          avgUnsold: Math.round(avgUnsold * 10) / 10,
          suggested: Math.max(0, target - Math.max(0, stock)),
        };
      });
    });
    rows.sort((a, b) => b.avgSold - a.avgSold || a.name.localeCompare(b.name));
    res.json({ success: true, data: { basis, days: days.length, rows } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to compute production plan';
    res.status(500).json({ success: false, message });
  }
};
