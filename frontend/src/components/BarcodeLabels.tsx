import { useEffect, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Printer, Search, Wand2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuthStore } from '@/stores/authStore';
import { type Variant, variantsOf } from '@/lib/variants';

interface LabelProduct {
  id: string;
  name: string;
  sellingPrice: number;
  totalStock: number;
  barcode?: string | null;
  sku?: string | null;
  variants?: Variant[] | null;
  isService?: boolean;
}

interface Line { key: string; label: string; code: string | null; price: number }

type Format = 'A4' | 'ROLL';

const isEan13 = (code: string) => /^\d{13}$/.test(code)
  && Number(code[12]) === (10 - (code.slice(0, 12).split('').reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const barcodeSvg = (code: string): string => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svg, code, { format: isEan13(code) ? 'EAN13' : 'CODE128', width: 1.6, height: 40, fontSize: 13, margin: 0, displayValue: true });
  return svg.outerHTML;
};

function printLabels(lines: Array<Line & { qty: number }>, shop: string, format: Format) {
  const cells = lines.flatMap((l) => {
    const cell = `<div class="label"><div class="shop">${escapeHtml(shop)}</div><div class="name">${escapeHtml(l.label)}</div><div class="price">${escapeHtml(formatCurrency(l.price))}</div><div class="code">${barcodeSvg(l.code as string)}</div></div>`;
    return Array.from({ length: l.qty }, () => cell);
  }).join('');
  const css = format === 'A4'
    ? '@page{size:A4;margin:8mm}.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}.label{height:36mm;border:1px dashed #bbb}'
    : '@page{size:50mm 30mm;margin:0}.label{width:50mm;height:30mm;page-break-after:always}';
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
    body{margin:0;font-family:Arial,sans-serif;color:#000}
    .label{box-sizing:border-box;padding:1.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;break-inside:avoid}
    .shop{font-size:7pt;text-transform:uppercase}.name{font-size:8pt;font-weight:bold;text-align:center;max-height:2.4em;overflow:hidden}
    .price{font-size:10pt;font-weight:bold}.code svg{max-width:100%;height:auto;max-height:15mm}
  </style></head><body><div class="sheet">${cells}</div></body></html>`;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const doc = frame.contentWindow!.document;
  doc.open(); doc.write(html); doc.close();
  setTimeout(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  }, 300);
}

/** Pick products, generate codes for those without one, and print barcode labels to stick on them. */
export function BarcodeLabelsModal({ fr, canAssign, onClose, onAssigned }: { fr: boolean; canAssign: boolean; onClose: () => void; onAssigned: () => void }) {
  const shop = useAuthStore((s) => s.tenant?.name) || 'KABRAK';
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [list, setList] = useState<LabelProduct[]>([]);
  const [reload, setReload] = useState(0);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Record<string, Line>>({});
  const [format, setFormat] = useState<Format>('A4');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/products', { params: { search: debounced, limit: 50 } })
      .then(({ data }) => { if (alive) setList((data.data as LabelProduct[]).filter((p) => !p.isService)); })
      .catch((err) => toast.error(getApiErrorMessage(err)));
    return () => { alive = false; };
  }, [debounced, reload]);

  const rows: Line[] = list.flatMap((p) => {
    const vs = variantsOf(p);
    return vs.length
      ? vs.map((v) => ({ key: `${p.id}::${v.name}`, label: `${p.name} · ${v.name}`, code: v.barcode || null, price: v.sellingPrice }))
      : [{ key: `${p.id}::`, label: p.name, code: p.barcode || p.sku || null, price: p.sellingPrice }];
  });
  const missing = rows.filter((r) => !r.code).length;
  const chosen = Object.entries(qty).filter(([k, q]) => Number(q) > 0 && picked[k]?.code);
  const labelCount = chosen.reduce((s, [, q]) => s + Math.min(500, Number(q)), 0);

  const setLine = (r: Line, value: string) => {
    setQty((q) => ({ ...q, [r.key]: value }));
    setPicked((p) => ({ ...p, [r.key]: r }));
  };

  const assign = async () => {
    setAssigning(true);
    try {
      const { data } = await api.post('/products/barcodes/assign');
      const n = data.data?.assigned ?? 0;
      toast.success(fr ? `${n} code(s)-barres créé(s)` : `${n} barcode(s) created`);
      setReload((x) => x + 1);
      onAssigned();
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setAssigning(false); }
  };

  const print = () => {
    if (!labelCount) return;
    printLabels(chosen.map(([k, q]) => ({ ...picked[k], qty: Math.min(500, Number(q)) })), shop, format);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 space-y-3 border-b dark:border-gray-700">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900 dark:text-white">{fr ? 'Étiquettes code-barres' : 'Barcode labels'}</h3>
            <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
          </div>
          <p className="text-xs text-gray-500">{fr
            ? 'Pour les articles sans code-barres : créez leurs codes, choisissez le nombre d\'étiquettes, imprimez et collez-les. La caisse les scanne comme un vrai code-barres.'
            : 'For items without a barcode: create their codes, choose how many labels, print and stick them on. The till scans them like a real barcode.'}</p>
          {canAssign && missing > 0 && (
            <Button variant="secondary" size="sm" className="w-full" disabled={assigning} onClick={assign}>
              <Wand2 className="w-4 h-4 mr-1" /> {fr ? 'Créer les codes manquants (tous les produits)' : 'Create missing codes (all products)'}
            </Button>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input className="pl-9" placeholder={fr ? 'Chercher un produit' : 'Search a product'} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {rows.length === 0 && <p className="text-sm text-gray-500 text-center py-6">{fr ? 'Aucun produit' : 'No product'}</p>}
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{r.label}</p>
                <p className={r.code ? 'text-xs text-gray-500' : 'text-xs text-amber-600'}>{r.code || (fr ? 'Pas de code-barres' : 'No barcode')} · {formatCurrency(r.price)}</p>
              </div>
              <Input
                type="number" min={0} max={500} inputMode="numeric" className="w-20 text-center" disabled={!r.code}
                placeholder="0" value={qty[r.key] === undefined ? '' : qty[r.key]}
                onChange={(e) => setLine(r, e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="p-4 space-y-2 border-t dark:border-gray-700">
          <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
            <option value="A4">{fr ? 'Feuille A4 (3 étiquettes par ligne)' : 'A4 sheet (3 labels per row)'}</option>
            <option value="ROLL">{fr ? 'Imprimante d\'étiquettes (50 × 30 mm)' : 'Label printer (50 × 30 mm)'}</option>
          </select>
          <Button className="w-full" disabled={!labelCount} onClick={print}>
            <Printer className="w-4 h-4 mr-1" /> {fr ? `Imprimer ${labelCount} étiquette(s)` : `Print ${labelCount} label(s)`}
          </Button>
        </div>
      </div>
    </div>
  );
}
