import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, X, Wand2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { canSeeCosts } from '@/lib/modules';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface PlanRow { productId: string; variant: string | null; name: string; stock: number; avgSold: number; avgUnsold: number; suggested: number }
interface Plan { basis: 'weekday' | 'recent'; days: number; rows: PlanRow[] }
interface Item { id: string; name: string; costPrice?: number; sellingPrice: number; totalStock: number; isIngredient?: boolean; variants?: unknown[] | null; recipe?: { yield: number; items: Array<{ productId: string; quantity: number }> } | null }
interface RecipeRow { productId: string; quantity: string }

const keyOf = (r: { productId: string; variant: string | null }) => `${r.productId}::${r.variant || ''}`;

/** Morning production (with suggested quantities) and recipes that use up ingredients. */
export function ProductionModal({ fr, onClose, onSaved }: { fr: boolean; onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<'today' | 'recipes'>('today');
  // Suggestions and recipes come with SHOP and BUSINESS
  const premium = (useAuthStore((s) => s.tenant?.plan) || 'STORE') !== 'STORE';
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 pb-2 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900 dark:text-white">{fr ? 'Production' : 'Production'}</h3>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>
        <div className="px-4 flex gap-2">
          {([['today', fr ? 'Production du jour' : "Today's production"], ['recipes', fr ? 'Recettes' : 'Recipes']] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium ${tab === k ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200'}`}>{label}</button>
          ))}
        </div>
        {tab === 'today' ? <TodayTab fr={fr} premium={premium} onDone={() => { onSaved(); onClose(); }} /> : premium ? <RecipesTab fr={fr} onSaved={onSaved} /> : <UpgradeNote fr={fr} />}
      </div>
    </div>
  );
}

function UpgradeNote({ fr }: { fr: boolean }) {
  return (
    <div className="p-4 space-y-3 text-sm text-gray-700 dark:text-gray-200">
      <p>{fr
        ? 'Les recettes (ingrédients retirés à chaque production, vrai prix de revient) et la quantité conseillée pour demain sont incluses dans les offres SHOP et BUSINESS.'
        : 'Recipes (ingredients used up at each production, real unit cost) and tomorrow’s suggested quantity come with the SHOP and BUSINESS plans.'}</p>
      <Link to="/billing" className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-white font-medium">{fr ? 'Voir les offres' : 'See plans'}</Link>
    </div>
  );
}

function TodayTab({ fr, premium, onDone }: { fr: boolean; premium: boolean; onDone: () => void }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [useRecipes, setUseRecipes] = useState(true);
  const [saving, setSaving] = useState(false);
  const [weekday] = useState(() => new Date(Date.now() + 86400000).toLocaleDateString(fr ? 'fr-FR' : 'en-GB', { weekday: 'long' }));

  useEffect(() => {
    let alive = true;
    const load: Promise<Plan> = premium
      ? api.get('/products/production/plan').then(({ data }) => data.data as Plan)
      : api.get('/products', { params: { limit: 300, isService: false } }).then(({ data }) => ({
          basis: 'recent' as const,
          days: 0,
          rows: (data.data as Item[]).flatMap((p): PlanRow[] => {
            const vs = (Array.isArray(p.variants) ? p.variants : []) as Array<{ name: string; stock: number }>;
            const base = { productId: p.id, avgSold: 0, avgUnsold: 0, suggested: 0 };
            return vs.length
              ? vs.map((v) => ({ ...base, variant: v.name, name: `${p.name} · ${v.name}`, stock: Number(v.stock) || 0 }))
              : [{ ...base, variant: null, name: p.name, stock: p.totalStock }];
          }),
        }));
    load.then((p) => { if (alive) setPlan(p); }).catch((err) => toast.error(getApiErrorMessage(err)));
    return () => { alive = false; };
  }, [premium]);

  const chosen = Object.entries(qty).filter(([, q]) => Number(q) > 0);
  const fillSuggested = () => {
    if (!plan) return;
    setQty(Object.fromEntries(plan.rows.filter((r) => r.suggested > 0).map((r) => [keyOf(r), String(r.suggested)])));
  };

  const submit = async () => {
    if (saving || chosen.length === 0) return;
    setSaving(true);
    try {
      const items = chosen.map(([k, q]) => {
        const [productId, variant] = k.split('::');
        return { productId, variant: variant || undefined, quantity: Number(q) };
      });
      const { data } = await api.post('/products/production', { items, useRecipes: premium && useRecipes });
      const shortages: string[] = data.data?.shortages || [];
      toast.success(fr ? 'Production ajoutée au stock' : 'Production added to stock');
      if (shortages.length) toast.error(fr ? `Stock d'ingrédients négatif : ${shortages.join(', ')}. Enregistrez vos achats.` : `Negative ingredient stock: ${shortages.join(', ')}. Record your purchases.`, { duration: 8000 });
      onDone();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const hasHistory = !!plan && plan.days > 0 && plan.rows.some((r) => r.avgSold > 0);

  return (
    <>
      <div className="px-4 pt-3 space-y-2">
        <p className="text-xs text-gray-500">
          {!premium ? (fr ? 'Tapez ce que vous avez produit ce matin. La quantité conseillée pour demain est incluse dans les offres SHOP et BUSINESS.' : 'Type what you made this morning. Tomorrow’s suggested quantity comes with the SHOP and BUSINESS plans.')
            : !plan ? (fr ? 'Chargement…' : 'Loading…')
            : !hasHistory ? (fr ? 'Après quelques jours de ventes, l\'app vous conseillera combien produire.' : 'After a few days of sales, the app will suggest how much to make.')
              : plan.basis === 'weekday'
                ? (fr ? `Conseil pour demain (${weekday}) : moyenne vendue les ${plan.days} derniers ${weekday}s, moins le stock restant.` : `Suggestion for tomorrow (${weekday}): average sold on the last ${plan.days} ${weekday}s, minus stock left.`)
                : (fr ? `Conseil : moyenne vendue sur les ${plan.days} derniers jours d'ouverture, moins le stock restant.` : `Suggestion: average sold over the last ${plan.days} open days, minus stock left.`)}
        </p>
        {hasHistory && (
          <Button variant="outline" size="sm" onClick={fillSuggested}><Wand2 className="w-4 h-4 mr-1" /> {fr ? 'Remplir avec les quantités conseillées' : 'Fill with suggested quantities'}</Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {plan?.rows.length === 0 && <p className="text-sm text-gray-500 text-center py-6">{fr ? 'Aucun produit' : 'No product'}</p>}
        {plan?.rows.map((r) => (
          <div key={keyOf(r)} className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{r.name}</p>
              <p className="text-xs text-gray-500">
                {fr ? 'Stock' : 'Stock'} {r.stock}
                {r.avgSold > 0 && ` · ${fr ? 'vendu' : 'sold'} ~${r.avgSold}/${fr ? 'j' : 'day'}`}
                {r.avgUnsold > 0 && <span className="text-red-600"> · {fr ? 'invendus' : 'unsold'} ~{r.avgUnsold}/{fr ? 'j' : 'day'}</span>}
                {r.suggested > 0 && <span className="text-blue-600"> · {fr ? 'conseil' : 'suggested'} {r.suggested}</span>}
              </p>
            </div>
            <Input type="number" min={0} inputMode="numeric" className="w-20 text-center" placeholder="0"
              value={qty[keyOf(r)] === undefined ? '' : qty[keyOf(r)]}
              onChange={(e) => setQty((q) => ({ ...q, [keyOf(r)]: e.target.value }))} />
          </div>
        ))}
      </div>
      <div className="p-4 space-y-2 border-t dark:border-gray-700">
        {premium && (
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={useRecipes} onChange={(e) => setUseRecipes(e.target.checked)} />
            {fr ? 'Retirer les ingrédients des recettes du stock' : 'Take recipe ingredients out of stock'}
          </label>
        )}
        <Button className="w-full" disabled={saving || chosen.length === 0} onClick={submit}>
          {fr ? `Ajouter au stock (${chosen.length})` : `Add to stock (${chosen.length})`}
        </Button>
      </div>
    </>
  );
}

function RecipesTab({ fr, onSaved }: { fr: boolean; onSaved: () => void }) {
  const tenant = useAuthStore((s) => s.tenant);
  const showCosts = canSeeCosts(useAuthStore((s) => s.user));
  const [products, setProducts] = useState<Item[]>([]);
  const [ingredients, setIngredients] = useState<Item[]>([]);
  const [selected, setSelected] = useState('');
  const [yieldQty, setYieldQty] = useState('');
  const [rows, setRows] = useState<RecipeRow[]>([]);
  const [newIng, setNewIng] = useState<{ name: string; costPrice: string; stock: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, i] = await Promise.all([
        api.get('/products', { params: { limit: 200, isService: false } }),
        api.get('/products', { params: { limit: 200, ingredients: 'only' } }),
      ]);
      setProducts(p.data.data);
      setIngredients(i.data.data);
    } catch (err) { toast.error(getApiErrorMessage(err)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const product = products.find((p) => p.id === selected);
  const pick = (id: string) => {
    setSelected(id);
    const p = products.find((x) => x.id === id);
    setYieldQty(p?.recipe?.yield ? String(p.recipe.yield) : '');
    setRows(p?.recipe?.items?.map((it) => ({ productId: it.productId, quantity: String(it.quantity) })) || []);
  };

  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const filled = rows.filter((r) => r.productId && Number(r.quantity) > 0);
  const batchCost = filled.reduce((s, r) => s + (ingById.get(r.productId)?.costPrice || 0) * Number(r.quantity), 0);
  const unitCost = Number(yieldQty) > 0 ? batchCost / Number(yieldQty) : 0;

  const createIngredient = async () => {
    if (!newIng || newIng.name.trim().length < 2) return;
    try {
      const { data } = await api.post('/products', {
        name: newIng.name.trim(),
        businessType: tenant?.businessCategories?.[0] || 'OTHER',
        costPrice: Number(newIng.costPrice) || 0,
        sellingPrice: 0,
        totalStock: Math.max(0, Math.floor(Number(newIng.stock) || 0)),
        isIngredient: true,
      });
      setIngredients((list) => [...list, data.data]);
      setRows((r) => [...r, { productId: data.data.id, quantity: '' }]);
      setNewIng(null);
    } catch (err) { toast.error(getApiErrorMessage(err)); }
  };

  const save = async (remove = false) => {
    if (!product || saving) return;
    if (!remove && (!(Number(yieldQty) >= 1) || filled.length === 0)) {
      toast.error(fr ? 'Indiquez combien de pièces la recette donne et au moins un ingrédient' : 'Enter how many pieces the recipe makes and at least one ingredient');
      return;
    }
    setSaving(true);
    try {
      const recipe = remove ? null : { yield: Math.floor(Number(yieldQty)), items: filled.map((r) => ({ productId: r.productId, quantity: Number(r.quantity) })) };
      await api.put(`/products/${product.id}`, { recipe });
      setProducts((list) => list.map((p) => (p.id === product.id ? { ...p, recipe } : p)));
      if (remove) { setRows([]); setYieldQty(''); }
      toast.success(remove ? (fr ? 'Recette supprimée' : 'Recipe removed') : (fr ? 'Recette enregistrée' : 'Recipe saved'));
      onSaved();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3">
      <p className="text-xs text-gray-500">{fr
        ? 'Une recette dit ce qu\'il faut pour une fournée. À chaque production, les ingrédients sont retirés du stock et le prix de revient du produit est mis à jour.'
        : 'A recipe says what one batch needs. Each production takes the ingredients out of stock and updates the product cost price.'}</p>
      <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={selected} onChange={(e) => pick(e.target.value)}>
        <option value="">{fr ? 'Choisir un produit' : 'Choose a product'}</option>
        {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.recipe ? ' ✓' : ''}</option>)}
      </select>
      {product && (
        <>
          <label className="block text-sm">
            {fr ? 'Cette recette donne combien de pièces ?' : 'How many pieces does this recipe make?'}
            <Input type="number" min={1} inputMode="numeric" className="mt-1" placeholder={fr ? 'ex. 100 baguettes' : 'e.g. 100 loaves'} value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
          </label>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex gap-2">
                <select className="flex-1 min-w-0 h-9 rounded-md border border-input bg-background px-2 text-sm" value={r.productId}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>
                  <option value="">{fr ? 'Ingrédient' : 'Ingredient'}</option>
                  {ingredients.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
                <Input type="number" min={0} step="any" className="w-24" placeholder={fr ? 'Qté' : 'Qty'} value={r.quantity}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
                <Button variant="ghost" size="icon" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setRows([...rows, { productId: '', quantity: '' }])}><Plus className="w-4 h-4 mr-1" /> {fr ? 'Ingrédient' : 'Ingredient'}</Button>
              <Button variant="outline" size="sm" onClick={() => setNewIng({ name: '', costPrice: '', stock: '' })}><Plus className="w-4 h-4 mr-1" /> {fr ? 'Nouvel ingrédient' : 'New ingredient'}</Button>
            </div>
            {newIng && (
              <div className="rounded-lg border border-border p-3 space-y-2">
                <Input placeholder={fr ? 'Nom et unité, ex. Farine (kg)' : 'Name and unit, e.g. Flour (kg)'} value={newIng.name} onChange={(e) => setNewIng({ ...newIng, name: e.target.value })} />
                <div className="flex gap-2">
                  <Input type="number" min={0} placeholder={fr ? 'Prix d\'achat par unité' : 'Cost per unit'} value={newIng.costPrice} onChange={(e) => setNewIng({ ...newIng, costPrice: e.target.value })} />
                  <Input type="number" min={0} placeholder={fr ? 'Stock actuel' : 'Current stock'} value={newIng.stock} onChange={(e) => setNewIng({ ...newIng, stock: e.target.value })} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={createIngredient}>{fr ? 'Créer' : 'Create'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setNewIng(null)}>{fr ? 'Annuler' : 'Cancel'}</Button>
                </div>
              </div>
            )}
          </div>
          {showCosts && unitCost > 0 && (
            <p className="text-sm text-gray-700 dark:text-gray-200">
              {fr ? 'Prix de revient' : 'Unit cost'} : <b>{formatCurrency(unitCost)}</b> / {fr ? 'pièce' : 'piece'}
              {product.sellingPrice > 0 && <> · {fr ? 'marge' : 'margin'} <b className={product.sellingPrice - unitCost < 0 ? 'text-red-600' : 'text-emerald-600'}>{formatCurrency(product.sellingPrice - unitCost)}</b></>}
            </p>
          )}
          {Array.isArray(product.variants) && product.variants.length > 0 && (
            <p className="text-xs text-amber-600">{fr ? 'Produit à variantes : les ingrédients sont retirés, mais le prix de revient des variantes reste à saisir à la main.' : 'Product with variants: ingredients are used up, but variant cost prices stay manual.'}</p>
          )}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={saving} onClick={() => save(false)}>{fr ? 'Enregistrer la recette' : 'Save recipe'}</Button>
            {product.recipe && <Button variant="outline" disabled={saving} onClick={() => save(true)}>{fr ? 'Supprimer' : 'Remove'}</Button>}
          </div>
        </>
      )}
    </div>
  );
}
