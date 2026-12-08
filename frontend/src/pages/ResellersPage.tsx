import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Truck } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useDebounce } from '@/hooks/useDebounce';
import { variantsOf, type Variant } from '@/lib/variants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Reseller { id: string; name: string; phone?: string | null }
interface Product { id: string; name: string; sellingPrice: number; totalStock: number; variants?: Variant[] | null }
interface OrderItem { id: string; productId: string; quantity: number; returnedQty: number; unitPrice: number; variant?: string | null; product: { name: string } }
interface Order { id: string; reference: string; createdAt: string; status: string; finalAmount: number; items: OrderItem[]; invoice?: { id: string; amountDue: number; amountPaid: number } | null }

const METHODS = [
  ['CASH', 'Espèces', 'Cash'],
  ['ORANGE_MONEY', 'Orange Money', 'Orange Money'],
  ['MTN_MOMO', 'MTN MoMo', 'MTN MoMo'],
] as const;

/** Goods left with kiosks in the morning; returns and payment in the evening. Built on orders, returns and invoices. */
export function ResellersPage() {
  const { language } = useAuthStore();
  const fr = language === 'fr';
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [selected, setSelected] = useState('');
  const [adding, setAdding] = useState<{ name: string; phone: string } | null>(null);
  const [tab, setTab] = useState<'out' | 'back'>('out');

  const loadResellers = useCallback(async () => {
    try {
      const { data } = await api.get('/clients', { params: { resellers: 'true', limit: 100 } });
      setResellers(data.data);
      if (data.data.length && !selected) setSelected(data.data[0].id);
    } catch (err) { toast.error(getApiErrorMessage(err)); }
  }, [selected]);
  useEffect(() => { loadResellers(); }, [loadResellers]);

  const addReseller = async () => {
    if (!adding || adding.name.trim().length < 2) return;
    try {
      const { data } = await api.post('/clients', { name: adding.name.trim(), phone: adding.phone.trim() || undefined, isReseller: true });
      setResellers((r) => [data.data, ...r]);
      setSelected(data.data.id);
      setAdding(null);
    } catch (err) { toast.error(getApiErrorMessage(err)); }
  };

  const reseller = resellers.find((r) => r.id === selected);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2"><Truck className="w-6 h-6" /> {fr ? 'Revendeurs' : 'Resellers'}</h1>
        <p className="text-sm text-gray-500">{fr
          ? 'Le matin, notez ce que chaque kiosque ou boutique emporte. Le soir, notez ce qu\'il rapporte et ce qu\'il paie. Le reste dû va dans Dettes.'
          : 'In the morning, record what each kiosk or shop takes. In the evening, record what it brings back and pays. The balance goes to Debts.'}</p>
      </div>

      <div className="flex gap-2">
        <select className="flex-1 h-10 rounded-md border border-input bg-background px-3 text-sm" value={selected} onChange={(e) => setSelected(e.target.value)}>
          {resellers.length === 0 && <option value="">{fr ? 'Aucun revendeur' : 'No reseller'}</option>}
          {resellers.map((r) => <option key={r.id} value={r.id}>{r.name}{r.phone ? ` · ${r.phone}` : ''}</option>)}
        </select>
        <Button variant="outline" onClick={() => setAdding({ name: '', phone: '' })}><Plus className="w-4 h-4 mr-1" /> {fr ? 'Revendeur' : 'Reseller'}</Button>
      </div>
      {adding && (
        <div className="rounded-xl border border-border p-3 space-y-2 bg-white dark:bg-gray-800">
          <Input placeholder={fr ? 'Nom (ex. Kiosque Mama Rose)' : 'Name (e.g. Mama Rose kiosk)'} value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
          <Input type="tel" placeholder={fr ? 'Téléphone' : 'Phone'} value={adding.phone} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} />
          <div className="flex gap-2">
            <Button size="sm" onClick={addReseller}>{fr ? 'Ajouter' : 'Add'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(null)}>{fr ? 'Annuler' : 'Cancel'}</Button>
          </div>
        </div>
      )}

      {reseller && (
        <>
          <div className="flex gap-2">
            {([['out', fr ? 'Dépôt du matin' : 'Morning drop-off'], ['back', fr ? 'Retours et paiement' : 'Returns and payment']] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium ${tab === k ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200'}`}>{label}</button>
            ))}
          </div>
          {tab === 'out'
            ? <DropOff key={reseller.id} fr={fr} reseller={reseller} onDone={() => setTab('back')} />
            : <Returns key={reseller.id} fr={fr} reseller={reseller} />}
        </>
      )}
    </div>
  );
}

function DropOff({ fr, reseller, onDone }: { fr: boolean; reseller: Reseller; onDone: () => void }) {
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [list, setList] = useState<Product[]>([]);
  const [lines, setLines] = useState<Record<string, { name: string; quantity: string; price: string }>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/products', { params: { search: debounced, limit: 40, isService: false } })
      .then(({ data }) => { if (alive) setList(data.data); })
      .catch((err) => toast.error(getApiErrorMessage(err)));
    return () => { alive = false; };
  }, [debounced]);

  const rows = list.flatMap((p) => {
    const vs = variantsOf(p);
    return vs.length
      ? vs.map((v) => ({ key: `${p.id}::${v.name}`, label: `${p.name} · ${v.name}`, stock: v.stock, price: v.sellingPrice }))
      : [{ key: `${p.id}::`, label: p.name, stock: p.totalStock, price: p.sellingPrice }];
  });
  const chosen = Object.entries(lines).filter(([, l]) => Number(l.quantity) > 0);
  const total = chosen.reduce((s, [, l]) => s + Number(l.quantity) * (Number(l.price) || 0), 0);

  const setLine = (key: string, label: string, defPrice: number, patch: Partial<{ quantity: string; price: string }>) =>
    setLines((ls) => ({ ...ls, [key]: { name: label, quantity: ls[key]?.quantity ?? '', price: ls[key]?.price ?? String(defPrice), ...patch } }));

  const submit = async () => {
    if (saving || chosen.length === 0) return;
    setSaving(true);
    try {
      await api.post('/orders', {
        clientId: reseller.id,
        items: chosen.map(([k, l]) => {
          const [productId, variant] = k.split('::');
          return { productId, variant: variant || undefined, quantity: Number(l.quantity), unitPrice: Number(l.price) || 0 };
        }),
        amountPaid: 0,
        paymentMethod: 'CASH',
        notes: fr ? `Dépôt revendeur · ${reseller.name}` : `Reseller drop-off · ${reseller.name}`,
      });
      toast.success(fr ? 'Dépôt enregistré, stock mis à jour' : 'Drop-off saved, stock updated');
      setLines({});
      onDone();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input className="pl-9" placeholder={fr ? 'Chercher un produit' : 'Search a product'} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-2 rounded-lg border border-border bg-white dark:bg-gray-800 p-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{r.label}</p>
              <p className="text-xs text-gray-500">{fr ? 'Stock' : 'Stock'} {r.stock}</p>
            </div>
            <Input type="number" min={0} inputMode="numeric" className="w-16 text-center" placeholder={fr ? 'Qté' : 'Qty'}
              value={lines[r.key]?.quantity ?? ''} onChange={(e) => setLine(r.key, r.label, r.price, { quantity: e.target.value })} />
            <Input type="number" min={0} inputMode="numeric" className="w-24" title={fr ? 'Prix revendeur' : 'Reseller price'}
              value={lines[r.key]?.price ?? String(r.price)} onChange={(e) => setLine(r.key, r.label, r.price, { price: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="sticky bottom-0 bg-gray-50 dark:bg-gray-900 py-2 space-y-1">
        {chosen.length > 0 && <p className="text-sm">{chosen.map(([, l]) => `${l.name} × ${l.quantity}`).join(', ')} · <b>{formatCurrency(total)}</b></p>}
        <Button className="w-full" disabled={saving || chosen.length === 0} onClick={submit}>{fr ? `Enregistrer le dépôt pour ${reseller.name}` : `Save drop-off for ${reseller.name}`}</Button>
      </div>
    </div>
  );
}

function Returns({ fr, reseller }: { fr: boolean; reseller: Reseller }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/orders', { params: { clientId: reseller.id, limit: 6 } });
      const open = (data.data as Order[]).filter((o) => o.status !== 'CANCELLED');
      const full = await Promise.all(open.map((o) => api.get(`/orders/${o.id}`).then((r) => r.data.data as Order)));
      setOrders(full.filter((o) => (o.invoice?.amountDue ?? 0) > 0 || Date.now() - new Date(o.createdAt).getTime() < 2 * 86400000));
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setLoading(false); }
  }, [reseller.id]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <p className="text-sm text-gray-500">{fr ? 'Chargement…' : 'Loading…'}</p>;
  if (orders.length === 0) return <p className="text-sm text-gray-500">{fr ? 'Aucun dépôt en cours pour ce revendeur.' : 'No open drop-off for this reseller.'}</p>;
  return <div className="space-y-3">{orders.map((o) => <ReturnCard key={o.id} fr={fr} order={o} reseller={reseller} onChanged={load} />)}</div>;
}

function ReturnCard({ fr, order, reseller, onChanged }: { fr: boolean; order: Order; reseller: Reseller; onChanged: () => void }) {
  const [back, setBack] = useState<Record<string, string>>({});
  const [asLoss, setAsLoss] = useState(true);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('CASH');
  const [busy, setBusy] = useState(false);
  const returned = order.items.filter((it) => Number(back[it.id]) > 0);
  const due = order.invoice?.amountDue ?? 0;

  const saveReturns = async () => {
    if (busy || returned.length === 0) return;
    setBusy(true);
    try {
      await api.post(`/orders/${order.id}/return`, { items: returned.map((it) => ({ itemId: it.id, quantity: Number(back[it.id]) })), method: 'CASH', note: fr ? 'Retour revendeur' : 'Reseller return' });
      if (asLoss) {
        await api.post('/products/losses', {
          reason: 'UNSOLD',
          note: `${fr ? 'Retour revendeur' : 'Reseller return'} · ${reseller.name}`,
          items: returned.map((it) => ({ productId: it.productId, variant: it.variant || undefined, quantity: Number(back[it.id]) })),
        });
      }
      toast.success(fr ? 'Retours enregistrés' : 'Returns saved');
      setBack({});
      onChanged();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const pay = async () => {
    const value = Number(amount);
    if (busy || !order.invoice || !(value > 0)) return;
    setBusy(true);
    try {
      await api.post(`/invoices/${order.invoice.id}/payments`, { amount: Math.min(value, due), method });
      toast.success(fr ? 'Paiement enregistré' : 'Payment saved');
      setAmount('');
      onChanged();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-xl border border-border bg-white dark:bg-gray-800 p-3 space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{new Date(order.createdAt).toLocaleDateString(fr ? 'fr-FR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {order.reference}</span>
        <span className={due > 0 ? 'text-red-600 font-semibold' : 'text-emerald-600 font-semibold'}>{due > 0 ? `${fr ? 'Doit' : 'Owes'} ${formatCurrency(due)}` : (fr ? 'Payé' : 'Paid')}</span>
      </div>
      <div className="space-y-2">
        {order.items.map((it) => (
          <div key={it.id} className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm truncate">{[it.product.name, it.variant].filter(Boolean).join(' · ')}</p>
              <p className="text-xs text-gray-500">{fr ? 'Pris' : 'Taken'} {it.quantity + it.returnedQty}{it.returnedQty ? ` · ${fr ? 'rendus' : 'returned'} ${it.returnedQty}` : ''} · {formatCurrency(it.unitPrice)}</p>
            </div>
            {it.quantity > 0 && (
              <Input type="number" min={0} max={it.quantity} inputMode="numeric" className="w-20 text-center" placeholder={fr ? 'Rendus' : 'Back'}
                value={back[it.id] ?? ''} onChange={(e) => setBack({ ...back, [it.id]: e.target.value })} />
            )}
          </div>
        ))}
      </div>
      {returned.length > 0 && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={asLoss} onChange={(e) => setAsLoss(e.target.checked)} />
            {fr ? 'Ce qui revient n\'est plus vendable (compté en invendus)' : 'Returned goods cannot be sold again (count as unsold)'}
          </label>
          <Button variant="outline" className="w-full" disabled={busy} onClick={saveReturns}>{fr ? 'Enregistrer les retours' : 'Save returns'}</Button>
        </div>
      )}
      {due > 0 && order.invoice && (
        <div className="flex gap-2">
          <Input type="number" min={0} inputMode="numeric" placeholder={fr ? 'Montant payé' : 'Amount paid'} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([v, f, e]) => <option key={v} value={v}>{fr ? f : e}</option>)}
          </select>
          <Button disabled={busy || !(Number(amount) > 0)} onClick={pay}>{fr ? 'Encaisser' : 'Collect'}</Button>
        </div>
      )}
    </div>
  );
}
