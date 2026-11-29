import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { NEW_ORDER_EVENT } from '@/lib/orderAlert';
import { type Sellable, hasPack, isMainMode, packLabel, priceOf, tieredPrice, variantsOf } from '@/lib/variants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n/useTranslation';
import { useAuthStore } from '@/stores/authStore';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { Plus, ShoppingCart, X, MessageCircle } from 'lucide-react';
import api, { getApiErrorMessage } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { usePagination } from '@/hooks/usePagination';
import toast from 'react-hot-toast';
import { Pagination } from '@/components/Pagination';

interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  variant?: string;
  product: { id: string; name: string };
}

interface Order {
  id: string;
  reference: string;
  status: string;
  totalAmount: number;
  discount?: number;
  finalAmount: number;
  notes?: string;
  createdAt: string;
  client?: { id: string; name: string; phone?: string } | null;
  items: OrderItem[];
  createdBy: { firstName: string; lastName: string };
  invoice?: {
    id: string;
    invoiceNumber: string;
    totalAmount: number;
    amountPaid: number;
    amountDue: number;
    paymentStatus: string;
  };
}

interface Product extends Sellable {
  id: string;
  name: string;
  sellingPrice: number;
  totalStock: number;
  image?: string;
}

interface Client {
  id: string;
  name: string;
  phone?: string;
}

const statusColors: Record<string, 'default' | 'success' | 'warning' | 'destructive'> = {
  PENDING: 'warning', CONFIRMED: 'default', PREPARING: 'default',
  READY: 'success', DELIVERING: 'default', DELIVERED: 'success', CANCELLED: 'destructive',
  PAID: 'success', PARTIAL: 'warning',
};

interface CartItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  variant?: string;
  pack?: boolean;
}

const ORDER_BASED_CATS = new Set([
  'CAKES', 'FOOD_BUSINESS',
]);

export function OrdersPage() {
  const { t, language } = useTranslation();
  const tenant = useAuthStore((s) => s.tenant);
  const canFix = ['OWNER', 'MANAGER'].includes(useAuthStore((s) => s.user?.role) || '');
  const [fix, setFix] = useState<{ id: string; discount: number | ''; paid: number | ''; method: string } | null>(null);
  const [fixing, setFixing] = useState(false);
  const businessCategories = tenant?.businessCategories || [];
  const isOrderBased = !!(businessCategories.length &&
    businessCategories.every((cat) => ORDER_BASED_CATS.has(cat)));

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState('');
  const [discount, setDiscount] = useState<number | ''>('');
  const [deliveryDate, setDeliveryDate] = useState('');
  // Initial payment (optional, goes to invoice)
  const [initialPaymentMethod, setInitialPaymentMethod] = useState('CASH');
  const [initialAmountPaid, setInitialAmountPaid] = useState<number | ''>('');

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterPayment, setFilterPayment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const debouncedSearch = useDebounce(searchQuery);
  const [searchParams] = useSearchParams();
  const focusId = searchParams.get('order');

  const filteredOrders = orders
    .filter(o => !filterPayment || o.invoice?.paymentStatus === filterPayment)
    .sort((a, b) => Number(b.id === focusId) - Number(a.id === focusId));
  const {
    paginatedData: paginatedOrders,
    currentPage: ordersPage,
    totalPages: ordersTotalPages,
    pageSize: ordersPageSize,
    hasPrev: ordersHasPrev,
    hasNext: ordersHasNext,
    totalItems: ordersTotal,
    nextPage: ordersNextPage,
    prevPage: ordersPrevPage,
    goToPage: ordersGoToPage,
  } = usePagination(filteredOrders, 20);

  const fetchOrders = useCallback(async () => {
    try {
      const params: Record<string, string | number> = { limit: 50 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (dateFrom) params.from = dateFrom;
      if (dateTo) params.to = dateTo;
      const { data } = await api.get('/orders', { params });
      setOrders(data.data);
    } catch (err) { console.error(err); toast.error(getApiErrorMessage(err)); }
    finally { setLoading(false); }
  }, [debouncedSearch, dateFrom, dateTo]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // New storefront orders show up without reloading the page.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') fetchOrders(); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener(NEW_ORDER_EVENT, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NEW_ORDER_EVENT, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [fetchOrders]);

  // Opened from a notification: show that order first and highlight it.
  useEffect(() => {
    if (!focusId || !orders.some((o) => o.id === focusId)) return;
    document.getElementById(`order-${focusId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, orders]);

  const openNewOrder = async () => {
    try {
      const [prodRes, clientRes] = await Promise.all([
        api.get('/products', { params: { limit: 200 } }),
        api.get('/clients', { params: { limit: 200 } }),
      ]);
      setProducts(prodRes.data.data);
      setClients(clientRes.data.data);
      setCart([]);
      setSelectedClient('');
      setInitialAmountPaid('');
      setDiscount('');
      setDeliveryDate('');
      setInitialPaymentMethod('CASH');
      setShowForm(true);
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Erreur lors du chargement' : 'Failed to load data'));
    }
  };

  const addToCart = (product: Product) => {
    const variant = variantsOf(product).find((v) => v.stock > 0)?.name ?? variantsOf(product)[0]?.name;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id && !variant);
      if (existing) {
        return prev.map((i) => i === existing ? { ...i, quantity: i.quantity + 1 } : i);
      }
      const pack = hasPack(product);
      return [...prev, { productId: product.id, name: product.name, quantity: 1, variant, pack: pack || undefined, unitPrice: priceOf(product, variant, pack) }];
    });
  };
  const productOf = (id: string) => products.find((p) => p.id === id);
  const updateLine = (i: number, patch: Partial<CartItem>) => setCart((prev) => prev.map((ci, j) => {
    if (j !== i) return ci;
    const next = { ...ci, ...patch };
    const p = productOf(ci.productId);
    return p ? { ...next, unitPrice: priceOf(p, next.variant, next.pack) } : next;
  }));

  const priceFor = (i: CartItem) => {
    const p = productOf(i.productId);
    if (!p) return i.unitPrice;
    const qty = cart.filter((c) => c.productId === i.productId && isMainMode(p, c.pack)).reduce((n, c) => n + c.quantity, 0);
    return tieredPrice(p, i.variant, i.pack, qty);
  };
  const cartTotal = cart.reduce((sum, i) => sum + priceFor(i) * i.quantity, 0);
  const finalTotal = cartTotal - (Number(discount) || 0);

  const handleCreateOrder = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.post('/orders', {
        clientId: selectedClient || undefined,
        items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: priceFor(i), variant: i.variant, pack: i.pack || undefined })),
        discount: Number(discount) || 0,
        paymentMethod: initialPaymentMethod,
        amountPaid: Number(initialAmountPaid) || 0,
        deliveryDate: isOrderBased ? deliveryDate : undefined,
      });
      toast.success(t('common.saved') || 'Saved');
      setShowForm(false);
      fetchOrders();
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Erreur lors de la création de la commande' : 'Error creating order'));
    } finally { setSubmitting(false); }
  };

  const handleWhatsApp = (order: Order) => {
    const phone = order.client?.phone?.replace(/\s+/g, '').replace('+', '');
    if (!phone) return;
    const items = order.items.map((i) => `${i.product.name} x${i.quantity} = ${formatCurrency(i.totalPrice)}`).join('\n');
    const storeName = tenant?.name || 'KABRAK';
    const invoice = order.invoice;
    const message = encodeURIComponent(
      `*${storeName} - ${t('orders.whatsappMessage.invoice')}*\n\n${t('orders.whatsappMessage.ref')}: ${order.reference}\n\n${items}\n\n` +
      `${t('orders.whatsappMessage.total')}: ${formatCurrency(order.finalAmount)}\n` +
      (invoice ? `${t('orders.whatsappMessage.paid')}: ${formatCurrency(invoice.amountPaid)}\n${t('orders.whatsappMessage.remaining')}: ${formatCurrency(invoice.amountDue)}\n` : '') +
      `\n${t('orders.whatsappMessage.thanks')}`
    );
    window.open(`https://wa.me/${phone}?text=${message}`, '_blank');
  };

  const openFix = (order: Order) => {
    setFix({ id: order.id, discount: 0, paid: Math.max(0, order.totalAmount - (order.invoice?.amountPaid || 0)), method: 'CASH' });
  };

  const saveFix = async () => {
    if (!fix || fixing) return;
    setFixing(true);
    try {
      await api.post(`/orders/${fix.id}/fix-discount`, { discount: Number(fix.discount) || 0, amountPaid: Number(fix.paid) || 0, method: fix.method });
      toast.success(language === 'fr' ? 'Vente corrigée' : 'Sale fixed');
      setFix(null);
      fetchOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Correction impossible' : 'Could not fix the sale'));
    } finally {
      setFixing(false);
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status: newStatus });
      toast.success(language === 'fr' ? 'Statut mis à jour' : 'Status updated');
      fetchOrders();
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Erreur lors de la mise à jour du statut' : 'Error updating status'));
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-bold">{t('orders.title')}</h1>
        <Button size="sm" onClick={openNewOrder}>
          <Plus className="w-4 h-4 mr-1" /> {t('orders.newOrder')}
        </Button>
      </div>

      {/* Payment filter chips */}
      <div className="flex gap-2 flex-wrap">
        {[{ v: '', l: language === 'fr' ? 'Toutes' : 'All' }, { v: 'PAID', l: language === 'fr' ? 'Payées' : 'Paid' }, { v: 'PARTIAL', l: language === 'fr' ? 'Partielles' : 'Partial' }, { v: 'PENDING', l: language === 'fr' ? 'Impayées' : 'Unpaid' }].map(({ v, l }) => (
          <button key={v} onClick={() => setFilterPayment(v)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filterPayment === v ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-400 hover:border-blue-300'
            }`}>{l}</button>
        ))}
      </div>

      {/* Search and Filter Bar */}
      <div className="flex flex-wrap gap-3 items-end bg-gray-50 dark:bg-gray-800 p-3 rounded-lg">
        <div className="flex-1 min-w-[200px]">
          <Input
            placeholder={t('common.search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{t('common.from')}</label>
          <Input
            type="date"
            placeholder={t('common.from')}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{t('common.to')}</label>
          <Input
            type="date"
            placeholder={t('common.to')}
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
        {(searchQuery || dateFrom || dateTo) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
            className="text-red-500"
          >
            <X className="w-4 h-4 mr-1" />
            {t('common.clear')}
          </Button>
        )}
      </div>

      {/* New Order Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t('orders.newOrder')}</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setShowForm(false)}><X className="w-4 h-4" /></Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Client Selection */}
              <div>
                <label className="text-sm font-medium mb-1 block">{t('clients.title')}</label>
                <select className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  value={selectedClient} onChange={(e) => setSelectedClient(e.target.value)}>
                  <option value="">-- {language === 'fr' ? 'Client de passage' : 'Walk-in customer'} --</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>)}
                </select>
              </div>

              {/* Product selection */}
              <div>
                <label className="text-sm font-medium mb-1 block">{t('products.title')}</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {products.map((p) => (
                    <button key={p.id} onClick={() => addToCart(p)} type="button"
                      className="text-left border rounded-lg hover:border-kabrak-500 transition-colors cursor-pointer text-xs overflow-hidden">
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="w-full h-16 object-cover" />
                      ) : (
                        <div className="w-full h-16 bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                          <ShoppingCart className="w-5 h-5 text-muted-foreground/30" />
                        </div>
                      )}
                      <div className="p-1.5">
                        <p className="font-medium truncate">{p.name}</p>
                        <p className="text-muted-foreground">{formatCurrency(p.sellingPrice)} · {p.totalStock}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Cart */}
              {cart.length > 0 && (
                <div className="border rounded-lg p-3 space-y-2">
                  {cart.map((item, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <div className="min-w-0 flex-1 mr-2">
                        <span className="font-medium">{item.name}</span>
                        {(() => {
                          const p = productOf(item.productId);
                          if (!p) return null;
                          return (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {variantsOf(p).length > 0 && (
                                <select className="h-7 rounded border border-input bg-background px-1 text-xs" value={item.variant || ''} onChange={(e) => updateLine(i, { variant: e.target.value })}>
                                  {variantsOf(p).map((v) => <option key={v.name} value={v.name}>{v.name} ({v.stock})</option>)}
                                </select>
                              )}
                              {hasPack(p) && (
                                <select className="h-7 rounded border border-input bg-background px-1 text-xs" value={item.pack ? 'pack' : 'unit'} onChange={(e) => updateLine(i, { pack: e.target.value === 'pack' })}>
                                  <option value="unit">{language === 'fr' ? "À l'unité" : 'Single'}</option>
                                  <option value="pack">{packLabel(p, language === 'fr')}</option>
                                </select>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input type="number" className="w-16 h-8 text-center" min={1} value={item.quantity}
                          onChange={(e) => setCart((prev) => prev.map((ci, ci2) => ci2 === i ? { ...ci, quantity: Math.max(1, +e.target.value || 1) } : ci))} />
                        <span className="w-24 text-right">{formatCurrency(priceFor(item) * item.quantity)}</span>
                        <Button variant="ghost" size="sm" onClick={() => setCart((prev) => prev.filter((_, ci2) => ci2 !== i))}>
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="border-t pt-2 space-y-1">
                    <div className="flex justify-between text-sm"><span>Sous-total</span><span>{formatCurrency(cartTotal)}</span></div>
                    <div className="flex justify-between items-center text-sm">
                      <span>Remise</span>
                      <Input type="number" className="w-24 h-8 text-right" value={discount} placeholder="0" onChange={(e) => setDiscount(e.target.value === '' ? '' : +e.target.value)} />
                    </div>
                    <div className="flex justify-between font-bold"><span>Total</span><span>{formatCurrency(finalTotal)}</span></div>
                  </div>
                </div>
              )}

              {isOrderBased && (
                <div>
                  <label className="text-sm font-medium mb-1 block">{t('delivery.deliveryDate')}</label>
                  <Input type="date" placeholder="YYYY-MM-DD" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">{t('orders.paymentMethod')}</label>
                  <select className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={initialPaymentMethod} onChange={(e) => setInitialPaymentMethod(e.target.value)}>
                    <option value="CASH">Cash</option>
                    <option value="MOBILE_MONEY">Mobile Money</option>
                    <option value="BANK_TRANSFER">Virement bancaire</option>
                    <option value="OTHER">Autre</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">{t('orders.paid')} (FCFA)</label>
                  <Input type="number" value={initialAmountPaid} placeholder="0" onChange={(e) => setInitialAmountPaid(e.target.value === '' ? '' : +e.target.value)} />
                </div>
              </div>

              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1">{t('common.cancel')}</Button>
                <Button onClick={handleCreateOrder} className="flex-1" disabled={cart.length === 0 || submitting}>{submitting ? '...' : t('common.save')}</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Orders List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-kabrak-500" />
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-12">
          <ShoppingCart className="w-16 h-16 mx-auto text-muted-foreground/50 mb-4" />
          <p className="text-muted-foreground">{t('common.noResults')}</p>
        </div>
      ) : (
        <>
        <div className="space-y-2 sm:space-y-3">
          {paginatedOrders.map((order) => (
            <Card key={order.id} id={`order-${order.id}`} className={`hover:shadow-md transition-shadow ${order.id === focusId ? 'ring-2 ring-blue-500' : ''}`}>
              <CardContent className="p-3 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm sm:text-base">{order.reference}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {order.client?.name || (language === 'fr' ? 'Client de passage' : 'Walk-in customer')} · {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3">
                    <div className="sm:text-right">
                      <p className="font-bold text-sm sm:text-base">{formatCurrency(order.finalAmount)}</p>
                      <div className="flex gap-1">
                        <Badge variant={statusColors[order.status]} className="text-[10px]">{t(`status.${order.status.toLowerCase()}`)}</Badge>
                        {order.invoice && (
                          <Badge variant={statusColors[order.invoice.paymentStatus]} className="text-[10px]">{t(`status.${order.invoice.paymentStatus.toLowerCase()}`)}</Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <select
                        value={order.status}
                        onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                        className="text-xs border rounded px-1 py-1 bg-background"
                      >
                        <option value="PENDING">{t('status.pending')}</option>
                        <option value="CONFIRMED">{t('status.confirmed')}</option>
                        <option value="PREPARING">{t('status.preparing')}</option>
                        <option value="READY">{t('status.ready')}</option>
                        <option value="DELIVERING">{t('status.delivering')}</option>
                        <option value="DELIVERED">{t('status.delivered')}</option>
                        <option value="CANCELLED">{t('status.cancelled')}</option>
                      </select>
                      {order.client?.phone && (
                        <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => handleWhatsApp(order)} title={t('orders.sendWhatsApp')}>
                          <MessageCircle className="w-4 h-4 text-green-500" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {order.items.map((item) => (
                    <span key={item.id} className="text-[10px] sm:text-xs bg-muted px-1.5 sm:px-2 py-0.5 sm:py-1 rounded">
                      {item.product.name} x{item.quantity}
                    </span>
                  ))}
                </div>
                {(order.discount ?? 0) > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-red-600">
                      {language === 'fr' ? 'Remise' : 'Discount'} −{formatCurrency(order.discount ?? 0)} · {language === 'fr' ? 'vendu par' : 'sold by'} {`${order.createdBy.firstName} ${order.createdBy.lastName}`.trim()}
                    </span>
                    {canFix && order.status !== 'CANCELLED' && fix?.id !== order.id && (
                      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openFix(order)}>
                        {language === 'fr' ? 'Corriger la remise' : 'Fix discount'}
                      </Button>
                    )}
                  </div>
                )}
                {fix?.id === order.id && (() => {
                  const newTotal = Math.max(0, order.totalAmount - (Number(fix.discount) || 0));
                  return (
                    <div className="mt-3 rounded-lg border p-3 space-y-2 text-sm">
                      <p className="text-xs text-muted-foreground">
                        {language === 'fr'
                          ? `Prix des articles : ${formatCurrency(order.totalAmount)} · déjà payé : ${formatCurrency(order.invoice?.amountPaid || 0)}. La vente garde sa date, et l'argent reçu compte pour ce jour-là.`
                          : `Items price: ${formatCurrency(order.totalAmount)} · already paid: ${formatCurrency(order.invoice?.amountPaid || 0)}. The sale keeps its date and the money counts for that day.`}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <label className="text-xs space-y-1">
                          <span>{language === 'fr' ? 'Vraie remise' : 'Real discount'}</span>
                          <Input type="number" min={0} value={fix.discount === null || fix.discount === undefined ? '' : fix.discount}
                            onChange={(e) => setFix({ ...fix, discount: e.target.value === '' ? '' : Math.max(0, +e.target.value) })} />
                        </label>
                        <label className="text-xs space-y-1">
                          <span>{language === 'fr' ? 'Argent reçu en plus' : 'Extra money received'}</span>
                          <Input type="number" min={0} value={fix.paid === null || fix.paid === undefined ? '' : fix.paid}
                            onChange={(e) => setFix({ ...fix, paid: e.target.value === '' ? '' : Math.max(0, +e.target.value) })} />
                        </label>
                        <label className="text-xs space-y-1">
                          <span>{language === 'fr' ? 'Moyen' : 'Method'}</span>
                          <select value={fix.method} onChange={(e) => setFix({ ...fix, method: e.target.value })} className="w-full h-9 border rounded-md px-2 bg-background">
                            <option value="CASH">{language === 'fr' ? 'Espèces' : 'Cash'}</option>
                            <option value="ORANGE_MONEY">Orange Money</option>
                            <option value="MTN_MOMO">MTN MoMo</option>
                            <option value="BANK_TRANSFER">{language === 'fr' ? 'Virement' : 'Transfer'}</option>
                          </select>
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{language === 'fr' ? 'Nouveau total' : 'New total'} : {formatCurrency(newTotal)}</span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => setFix(null)}>{language === 'fr' ? 'Annuler' : 'Cancel'}</Button>
                          <Button size="sm" disabled={fixing} onClick={saveFix}>{language === 'fr' ? 'Enregistrer' : 'Save'}</Button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          ))}
        </div>
        <Pagination
          currentPage={ordersPage}
          totalPages={ordersTotalPages}
          totalItems={ordersTotal}
          pageSize={ordersPageSize}
          hasPrev={ordersHasPrev}
          hasNext={ordersHasNext}
          onPrev={ordersPrevPage}
          onNext={ordersNextPage}
          onGoToPage={ordersGoToPage}
        />
        </>
      )}
    </div>
  );
}
