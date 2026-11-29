import { useEffect, useState, useRef, useCallback } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n/useTranslation';
import { useAuthStore } from '@/stores/authStore';
import { formatCurrency, formatDate } from '@/lib/utils';
import { FileText, MessageCircle, Eye, Download, Plus, Trash2, X, DollarSign, RotateCcw } from 'lucide-react';
import { InvoiceModal } from '@/components/InvoiceModal';
import api, { getApiErrorMessage } from '@/lib/api';
import { useDebounce } from '@/hooks/useDebounce';
import { usePagination } from '@/hooks/usePagination';
import toast from 'react-hot-toast';
import { Pagination } from '@/components/Pagination';

interface InvoiceItem {
  id?: string;
  variant?: string | null;
  packSize?: number | null;
  returnedQty?: number;
  product: { name: string };
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  paymentStatus: string;
  createdAt: string;
  client?: { name: string; phone?: string } | null;
  order?: {
    id?: string;
    reference: string;
    paymentMethod: string;
    items: InvoiceItem[];
  };
  lineItems?: { description: string; quantity: number; unitPrice: number; totalPrice: number }[];
}

interface Client {
  id: string;
  name: string;
  phone?: string;
}

const statusColors: Record<string, 'success' | 'warning' | 'default'> = {
  PAID: 'success',
  PARTIAL: 'warning',
  PENDING: 'default',
};

export function InvoicesPage() {
  const { t, language } = useTranslation();
  const tenant = useAuthStore((s) => s.tenant);
  const isService = tenant?.businessMode === 'SERVICE';

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [addingPayment, setAddingPayment] = useState(false);
  const mountedRef = useRef(true);

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterPayment, setFilterPayment] = useState('');

  const debouncedSearch = useDebounce(searchQuery);

  const {
    paginatedData: paginatedInvoices,
    currentPage: invPage,
    totalPages: invTotalPages,
    pageSize: invPageSize,
    hasPrev: invHasPrev,
    hasNext: invHasNext,
    totalItems: invTotal,
    nextPage: invNextPage,
    prevPage: invPrevPage,
    goToPage: invGoToPage,
  } = usePagination(invoices, 20);

  // Standalone invoice form state
  const [clients, setClients] = useState<Client[]>([]);
  const [formClientId, setFormClientId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [lineItems, setLineItems] = useState<LineItem[]>([{ description: '', quantity: 1, unitPrice: 0 as number }]);
  const [submitting, setSubmitting] = useState(false);

  const loadInvoices = useCallback(async () => {
    try {
      const params: Record<string, string | number> = { limit: 50 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (dateFrom) params.from = dateFrom;
      if (dateTo) params.to = dateTo;
      if (filterPayment) params.status = filterPayment;
      const { data } = await api.get('/invoices', { params });
      if (mountedRef.current) setInvoices(data.data);
    } catch (err) {
      console.error(err);
      if (mountedRef.current) { setError(true); toast.error(getApiErrorMessage(err)); }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [debouncedSearch, dateFrom, dateTo, filterPayment]);

  useEffect(() => {
    mountedRef.current = true;
    loadInvoices();
    if (isService) {
      api.get('/clients?limit=200').then(({ data }) => {
        if (mountedRef.current) setClients(data.data || []);
      }).catch((err) => { console.error(err); toast.error(getApiErrorMessage(err)); });
    }
    return () => { mountedRef.current = false; };
  }, [isService, loadInvoices]);

  const handleExport = async () => {
    try {
      const res = await api.get('/exports/invoices', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `factures-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Erreur lors de l\'export' : 'Export failed'));
    }
  };

  const addLineItem = () => {
    setLineItems([...lineItems, { description: '', quantity: 1, unitPrice: 0 }]);
  };

  const removeLineItem = (index: number) => {
    if (lineItems.length <= 1) return;
    setLineItems(lineItems.filter((_, i) => i !== index));
  };

  const updateLineItem = (index: number, field: keyof LineItem, value: string | number) => {
    const updated = [...lineItems];
    updated[index] = { ...updated[index], [field]: value };
    setLineItems(updated);
  };

  const formTotal = lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const handleCreateStandalone = async () => {
    if (submitting) return;
    const validItems = lineItems.filter((li) => li.description.trim() && li.unitPrice > 0);
    if (validItems.length === 0) return;

    setSubmitting(true);
    try {
      await api.post('/invoices/standalone', {
        clientId: formClientId || undefined,
        notes: formNotes || undefined,
        dueDate: formDueDate || undefined,
        items: validItems.map((li) => ({
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
        })),
      });
      setShowForm(false);
      setFormClientId('');
      setFormNotes('');
      setFormDueDate('');
      setLineItems([{ description: '', quantity: 1, unitPrice: 0 }]);
      setLoading(true);
      loadInvoices();
      toast.success(language === 'fr' ? 'Facture créée' : 'Invoice created');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPayment = async () => {
    if (addingPayment) return;
    if (!paymentInvoice || !paymentAmount || parseFloat(paymentAmount) <= 0) return;

    setAddingPayment(true);
    try {
      await api.post(`/invoices/${paymentInvoice.id}/payments`, {
        amount: parseFloat(paymentAmount),
        method: paymentMethod,
        reference: paymentReference || undefined,
        notes: paymentNotes || undefined,
      });
      setShowPaymentModal(false);
      setPaymentInvoice(null);
      setPaymentAmount('');
      setPaymentMethod('CASH');
      setPaymentReference('');
      setPaymentNotes('');
      setLoading(true);
      loadInvoices();
      toast.success(language === 'fr' ? 'Paiement ajouté' : 'Payment added');
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, language === 'fr' ? 'Erreur lors du paiement' : 'Failed to add payment'));
    } finally {
      setAddingPayment(false);
    }
  };

  const openPaymentModal = (invoice: Invoice) => {
    if (invoice.paymentStatus === 'PAID') return;
    setPaymentInvoice(invoice);
    setPaymentAmount(invoice.amountDue > 0 ? invoice.amountDue.toString() : '');
    setShowPaymentModal(true);
  };

  const fr = language === 'fr';
  const [returnInv, setReturnInv] = useState<Invoice | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, string>>({});
  const [returnMethod, setReturnMethod] = useState('CASH');
  const [returning, setReturning] = useState(false);
  const openReturn = (inv: Invoice) => { setReturnInv(inv); setReturnQty({}); setReturnMethod('CASH'); };
  const returnLines = (returnInv?.order?.items || [])
    .filter((i) => i.id)
    .map((i) => ({ item: i, quantity: Math.min(i.quantity, Math.max(0, parseInt(returnQty[i.id!] || '') || 0)) }))
    .filter((l) => l.quantity > 0);
  const returnValue = returnLines.reduce((n, l) => n + l.item.unitPrice * l.quantity, 0);
  const submitReturn = async () => {
    if (!returnInv?.order?.id || !returnLines.length) return;
    setReturning(true);
    try {
      const { data } = await api.post(`/orders/${returnInv.order.id}/return`, {
        items: returnLines.map((l) => ({ itemId: l.item.id, quantity: l.quantity })),
        method: returnMethod,
      });
      const refund = data?.data?.refund ?? 0;
      toast.success(refund > 0 ? (fr ? `Retour enregistré · rendez ${formatCurrency(refund)} à la cliente` : `Return saved · give back ${formatCurrency(refund)}`) : (fr ? 'Retour enregistré · stock remis' : 'Return saved · stock restored'));
      setReturnInv(null);
      loadInvoices();
    } catch (err) {
      toast.error(getApiErrorMessage(err, fr ? 'Échec du retour' : 'Return failed'));
    } finally {
      setReturning(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold dark:text-white">{t('invoices.title')}</h1>
        <div className="flex gap-2">
          {isService && (
            <Button size="sm" onClick={() => setShowForm(!showForm)}>
              <Plus className="w-4 h-4 mr-1" />
              {language === 'fr' ? 'Nouvelle Facture' : 'New Invoice'}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" /> {t('common.export')} CSV
          </Button>
        </div>
      </div>

      {/* Payment status quick filters */}
      <div className="flex gap-2 flex-wrap">
        {[
          { v: '', l: language === 'fr' ? 'Toutes' : 'All' },
          { v: 'PAID', l: language === 'fr' ? 'Payées' : 'Paid' },
          { v: 'PARTIAL', l: language === 'fr' ? 'Partielles' : 'Partial' },
          { v: 'PENDING', l: language === 'fr' ? 'Impayées' : 'Unpaid' },
        ].map(({ v, l }) => (
          <button key={v} onClick={() => setFilterPayment(v)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filterPayment === v ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-400 hover:border-blue-300'
            }`}>{l}</button>
        ))}
      </div>

      {/* Search and Filter Bar */}
      <div className="flex flex-wrap gap-3 items-end bg-gray-50 dark:bg-gray-800 p-3 rounded-lg">
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder={language === 'fr' ? 'Rechercher par nom client, numéro facture...' : 'Search by client name, invoice number...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{language === 'fr' ? 'Du' : 'From'}</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="appearance-none h-10 rounded-lg border bg-white px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{language === 'fr' ? 'Au' : 'To'}</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="appearance-none h-10 rounded-lg border bg-white px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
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
            {language === 'fr' ? 'Effacer' : 'Clear'}
          </Button>
        )}
      </div>

      {/* Standalone Invoice Creation Form (SERVICE mode only) */}
      {showForm && isService && (
        <Card className="border-2 border-violet-200 dark:border-violet-800">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold dark:text-white">
                {language === 'fr' ? 'Créer une facture' : 'Create Invoice'}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Client' : 'Client'}
                </label>
                <select
                  value={formClientId}
                  onChange={(e) => setFormClientId(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                >
                  <option value="">{language === 'fr' ? '-- Sélectionner --' : '-- Select --'}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Date limite' : 'Due Date'}
                </label>
                <input
                  type="date"
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Notes' : 'Notes'}
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={language === 'fr' ? 'Ex: Gestion réseaux sociaux mars' : 'E.g. Social media management March'}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                />
              </div>
            </div>

            {/* Line Items */}
            <div>
              <label className="block text-sm font-medium mb-2 dark:text-gray-300">
                {language === 'fr' ? 'Lignes de facture' : 'Line Items'}
              </label>
              <div className="space-y-2">
                {lineItems.map((item, index) => (
                  <div key={index} className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateLineItem(index, 'description', e.target.value)}
                      placeholder={language === 'fr' ? 'Description du service' : 'Service description'}
                      className="flex-1 rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                    />
                    <input
                      type="number"
                      value={item.quantity}
                      min={1}
                      onChange={(e) => updateLineItem(index, 'quantity', parseInt(e.target.value) || 1)}
                      className="w-20 rounded-lg border px-3 py-2 text-sm text-center dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                      placeholder="Qté"
                    />
                    <input
                      type="number"
                      value={item.unitPrice === null || item.unitPrice === undefined ? '' : item.unitPrice}
                      min={0}
                      onChange={(e) => updateLineItem(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                      className="w-32 rounded-lg border px-3 py-2 text-sm text-right dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                      placeholder="Prix (FCFA)"
                    />
                    <span className="w-28 text-sm font-medium text-right dark:text-gray-300">
                      {formatCurrency(item.quantity * item.unitPrice)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeLineItem(index)}
                      disabled={lineItems.length <= 1}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={addLineItem} className="mt-2">
                <Plus className="w-4 h-4 mr-1" /> {language === 'fr' ? 'Ajouter ligne' : 'Add line'}
              </Button>
            </div>

            {/* Total + Submit */}
            <div className="flex items-center justify-between pt-4 border-t dark:border-gray-700">
              <div className="text-lg font-bold dark:text-white">
                Total: {formatCurrency(formTotal)}
              </div>
              <Button
                onClick={handleCreateStandalone}
                disabled={submitting || formTotal === 0}
                className="bg-violet-600 hover:bg-violet-700 text-white"
              >
                {submitting
                  ? (language === 'fr' ? 'Création...' : 'Creating...')
                  : (language === 'fr' ? 'Créer la facture' : 'Create Invoice')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <p className="text-red-500 mb-2">{language === 'fr' ? 'Erreur de chargement' : 'Failed to load'}</p>
          <Button variant="outline" onClick={() => { setError(false); loadInvoices(); }}>
            {language === 'fr' ? 'Réessayer' : 'Retry'}
          </Button>
        </div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="w-16 h-16 mx-auto text-muted-foreground/50 mb-4" />
          <p className="text-muted-foreground dark:text-gray-400">{t('common.noResults')}</p>
          {isService && (
            <Button className="mt-4" onClick={() => setShowForm(true)}>
              <Plus className="w-4 h-4 mr-2" />
              {language === 'fr' ? 'Créer votre première facture' : 'Create your first invoice'}
            </Button>
          )}
        </div>
      ) : (
        <>
        <div className="space-y-3">
          {paginatedInvoices.map((inv) => (
            <Card key={inv.id} className="hover:shadow-md transition-shadow dark:bg-gray-800">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-bold dark:text-white">{inv.invoiceNumber}</p>
                  <p className="text-xs text-muted-foreground dark:text-gray-400">
                    {inv.client?.name || (language === 'fr' ? 'Client de passage' : 'Walk-in customer')} · {formatDate(inv.createdAt)}
                  </p>
                  {inv.lineItems && inv.lineItems.length > 0 && !inv.order && (
                    <p className="text-xs text-violet-600 dark:text-violet-400 mt-0.5">
                      {inv.lineItems.map((li) => li.description).join(', ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right mr-2">
                    <p className="font-bold dark:text-white">{formatCurrency(inv.totalAmount)}</p>
                    <Badge variant={statusColors[inv.paymentStatus]}>
                      {t(`status.${inv.paymentStatus.toLowerCase()}`)}
                    </Badge>
                    {inv.paymentStatus === 'PARTIAL' && (
                      <p className="text-xs text-muted-foreground dark:text-gray-400">
                        {formatCurrency(inv.amountPaid)} / {formatCurrency(inv.totalAmount)}
                      </p>
                    )}
                  </div>
                  {inv.paymentStatus !== 'PAID' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openPaymentModal(inv)}
                      className="text-violet-600 dark:text-violet-400"
                      title="Ajouter paiement"
                    >
                      <DollarSign className="w-4 h-4" />
                    </Button>
                  )}
                  {inv.order?.id && inv.order.items.some((i) => i.quantity > 0) && (
                    <Button variant="outline" size="sm" onClick={() => openReturn(inv)} title={language === 'fr' ? 'Retour / remboursement' : 'Return / refund'}>
                      <RotateCcw className="w-4 h-4" />
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setSelectedInvoice(inv)} title="Voir">
                    <Eye className="w-4 h-4" />
                  </Button>
                  {inv.client?.phone && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedInvoice(inv)}
                      className="text-green-500"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Pagination
          currentPage={invPage}
          totalPages={invTotalPages}
          totalItems={invTotal}
          pageSize={invPageSize}
          hasPrev={invHasPrev}
          hasNext={invHasNext}
          onPrev={invPrevPage}
          onNext={invNextPage}
          onGoToPage={invGoToPage}
        />
        </>
      )}

      {selectedInvoice && (
        <InvoiceModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
      )}

      {/* Return / refund modal */}
      {returnInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <Card className="w-full max-w-md bg-white dark:bg-gray-800 max-h-[90vh] overflow-y-auto">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold dark:text-white">{fr ? 'Retour d’articles' : 'Return items'}</h2>
                <Button variant="ghost" size="sm" onClick={() => setReturnInv(null)}><X className="w-4 h-4" /></Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {fr ? 'Indiquez combien la cliente rapporte. Chaque article repart dans son stock (même variante, à l’unité ou en paquet comme vendu).' : 'Enter how many the client brings back. Each item goes back to its own stock (same variant, unit or pack as sold).'}
              </p>
              <div className="space-y-2">
                {(returnInv.order?.items || []).filter((i) => i.id && i.quantity > 0).map((i) => (
                  <div key={i.id} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 text-sm dark:text-white">
                      <p className="truncate font-medium">{[i.product.name, i.variant, i.packSize && i.packSize > 1 ? `${fr ? 'paquet' : 'pack'} ×${i.packSize}` : ''].filter(Boolean).join(' · ')}</p>
                      <p className="text-xs text-muted-foreground">{fr ? 'Acheté' : 'Bought'} : {i.quantity} × {formatCurrency(i.unitPrice)}</p>
                    </div>
                    <Input className="w-20 h-9" type="number" min={0} max={i.quantity} placeholder="0" value={returnQty[i.id!] ?? ''} onChange={(e) => setReturnQty({ ...returnQty, [i.id!]: e.target.value })} />
                  </div>
                ))}
              </div>
              <div>
                <label className="text-sm font-medium dark:text-white">{fr ? 'Rembourser en' : 'Refund by'}</label>
                <select className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm" value={returnMethod} onChange={(e) => setReturnMethod(e.target.value)}>
                  <option value="CASH">{fr ? 'Espèces' : 'Cash'}</option>
                  <option value="ORANGE_MONEY">Orange Money</option>
                  <option value="MTN_MOMO">MTN MoMo</option>
                  <option value="MOBILE_MONEY">Mobile Money</option>
                  <option value="BANK_TRANSFER">{fr ? 'Virement' : 'Bank transfer'}</option>
                </select>
              </div>
              <div className="flex justify-between text-sm bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                <span className="text-muted-foreground">{fr ? 'Valeur rendue' : 'Returned value'}</span>
                <span className="font-bold dark:text-white">{formatCurrency(returnValue)}</span>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setReturnInv(null)}>{fr ? 'Annuler' : 'Cancel'}</Button>
                <Button className="flex-1" disabled={returning || returnValue <= 0} onClick={submitReturn}>
                  {returning ? '…' : fr ? 'Valider le retour' : 'Confirm return'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Payment Modal */}
      {showPaymentModal && paymentInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <Card className="w-full max-w-md bg-white dark:bg-gray-800">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold dark:text-white">
                  {language === 'fr' ? 'Ajouter un paiement' : 'Add Payment'}
                </h2>
                <Button variant="ghost" size="sm" onClick={() => setShowPaymentModal(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3 space-y-2">
                <p className="text-sm font-medium dark:text-white">{paymentInvoice.invoiceNumber}</p>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground dark:text-gray-400">
                    {language === 'fr' ? 'Total' : 'Total'}
                  </span>
                  <span className="font-bold dark:text-white">{formatCurrency(paymentInvoice.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground dark:text-gray-400">
                    {language === 'fr' ? 'Déjà payé' : 'Already paid'}
                  </span>
                  <span className="font-bold dark:text-white">{formatCurrency(paymentInvoice.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground dark:text-gray-400">
                    {language === 'fr' ? 'Reste à payer' : 'Amount due'}
                  </span>
                  <span className="font-bold text-violet-600 dark:text-violet-400">
                    {formatCurrency(paymentInvoice.amountDue)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Montant du paiement' : 'Payment amount'}
                </label>
                <input
                  type="number"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                  placeholder={language === 'fr' ? 'Montant en FCFA' : 'Amount in FCFA'}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Méthode de paiement' : 'Payment method'}
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                >
                  <option value="CASH">{language === 'fr' ? 'Espèces' : 'Cash'}</option>
                  <option value="ORANGE_MONEY">Orange Money</option>
                  <option value="MTN_MOMO">MTN Mobile Money</option>
                  <option value="BANK_TRANSFER">{language === 'fr' ? 'Virement bancaire' : 'Bank transfer'}</option>
                  <option value="OTHER">{language === 'fr' ? 'Autre' : 'Other'}</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Référence (optionnel)' : 'Reference (optional)'}
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                  placeholder={language === 'fr' ? 'Numéro de transaction' : 'Transaction number'}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                  {language === 'fr' ? 'Notes (optionnel)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                  placeholder={language === 'fr' ? 'Détails du paiement' : 'Payment details'}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowPaymentModal(false)}
                >
                  {language === 'fr' ? 'Annuler' : 'Cancel'}
                </Button>
                <Button
                  className="flex-1 bg-violet-600 hover:bg-violet-700 text-white"
                  onClick={handleAddPayment}
                  disabled={addingPayment || !paymentAmount || parseFloat(paymentAmount) <= 0}
                >
                  {addingPayment
                    ? (language === 'fr' ? 'Ajout...' : 'Adding...')
                    : (language === 'fr' ? 'Ajouter' : 'Add')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
