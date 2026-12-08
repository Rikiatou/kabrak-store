import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// KABRAK ENG business profile on Google Maps (Limbe)
const GOOGLE_REVIEW_URL = (import.meta.env.VITE_GOOGLE_REVIEW_URL as string | undefined) || 'https://www.google.com/maps?cid=4865741573352839527';
const HIDE_KEY = 'kabrak_review_hidden';

interface Review { rating: number; message: string; authorName: string; city: string | null; consent: boolean; status: string }

export function Stars({ value, onChange, size = 'w-5 h-5' }: { value: number; onChange?: (v: number) => void; size?: string }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n}`}
          className={onChange ? 'p-0.5' : 'cursor-default'}>
          <Star className={`${size} ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
        </button>
      ))}
    </div>
  );
}

/** Owner-only dashboard card: real customer reviews, published on the site only with consent and after KABRAK approval. */
export function ReviewCard() {
  const user = useAuthStore((s) => s.user);
  const { language } = useAuthStore();
  const fr = language === 'fr';
  const [mine, setMine] = useState<Review | null | undefined>(undefined);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [form, setForm] = useState({ rating: 0, message: '', authorName: '', city: '', consent: true });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.role !== 'OWNER') return;
    let alive = true;
    api.get('/testimonials/mine').then(({ data }) => { if (alive) setMine(data.data); }).catch(() => { if (alive) setMine(null); });
    return () => { alive = false; };
  }, [user?.role]);

  if (user?.role !== 'OWNER' || mine === undefined) return null;
  if (!open && (hidden || mine)) return null;

  const start = () => {
    setForm((f) => ({ ...f, authorName: f.authorName || [user.firstName, user.lastName].filter(Boolean).join(' ') }));
    setOpen(true);
  };

  const submit = async () => {
    if (saving) return;
    if (!form.rating) { toast.error(fr ? 'Choisissez une note' : 'Pick a rating'); return; }
    setSaving(true);
    try {
      const { data } = await api.post('/testimonials', { ...form, city: form.city || undefined, language });
      setMine(data.data);
      setDone(true);
    } catch (err) { toast.error(getApiErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const close = () => { setOpen(false); setDone(false); };

  return (
    <>
      {!mine && !hidden && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-3">
          <Star className="w-5 h-5 text-amber-500 shrink-0" />
          <p className="flex-1 text-sm text-gray-700 dark:text-gray-200">{fr ? 'KABRAK vous aide ? Donnez votre avis en 1 minute.' : 'Is KABRAK helping you? Share your opinion in 1 minute.'}</p>
          <Button size="sm" onClick={start}>{fr ? 'Donner mon avis' : 'Give feedback'}</Button>
          <button type="button" aria-label={fr ? 'Masquer' : 'Hide'} className="text-gray-400" onClick={() => { localStorage.setItem(HIDE_KEY, '1'); setHidden(true); }}><X className="w-4 h-4" /></button>
        </div>
      )}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onClick={close}>
          <div className="bg-white dark:bg-gray-800 rounded-t-2xl sm:rounded-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900 dark:text-white">{fr ? 'Votre avis sur KABRAK' : 'Your opinion of KABRAK'}</h3>
              <Button variant="ghost" size="icon" onClick={close}><X className="w-4 h-4" /></Button>
            </div>
            {done ? (
              <div className="space-y-3 text-sm text-gray-700 dark:text-gray-200">
                <p>{fr ? 'Merci ! Votre avis sera publié sur notre site après vérification.' : 'Thank you! Your review will be published on our website after review.'}</p>
                {form.rating >= 4 && GOOGLE_REVIEW_URL && (
                  <>
                    <p>{fr ? 'Pouvez-vous aussi le laisser sur Google ? Ça aide d\'autres commerçants à nous trouver.' : 'Could you also leave it on Google? It helps other merchants find us.'}</p>
                    <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noreferrer" className="block w-full text-center rounded-lg bg-blue-600 text-white font-semibold py-2.5">{fr ? 'Laisser un avis Google' : 'Leave a Google review'}</a>
                  </>
                )}
                <Button variant="outline" className="w-full" onClick={close}>{fr ? 'Fermer' : 'Close'}</Button>
              </div>
            ) : (
              <>
                <Stars value={form.rating} onChange={(rating) => setForm({ ...form, rating })} size="w-8 h-8" />
                <textarea
                  className="w-full min-h-[96px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  maxLength={600}
                  placeholder={fr ? 'Qu\'est-ce que KABRAK a changé pour votre commerce ?' : 'What has KABRAK changed for your business?'}
                  value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
                <Input placeholder={fr ? 'Votre nom (affiché)' : 'Your name (shown)'} value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} />
                <Input placeholder={fr ? 'Ville (ex. Douala)' : 'City (e.g. Lagos)'} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                <label className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                  <input type="checkbox" className="mt-0.5" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                  {fr
                    ? 'J\'accepte que KABRAK publie mon avis, mon nom, ma ville et le nom de mon commerce sur ses sites.'
                    : 'I agree that KABRAK may publish my review, name, city and business name on its websites.'}
                </label>
                <Button className="w-full" disabled={saving} onClick={submit}>{fr ? 'Envoyer mon avis' : 'Send my review'}</Button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export interface PublicReview { id: string; rating: number; message: string; authorName: string; businessName: string; city: string | null }

/** Approved reviews for the landing page; renders nothing until there is at least one real review. */
export function TestimonialsSection({ fr }: { fr: boolean }) {
  const [items, setItems] = useState<PublicReview[]>([]);
  useEffect(() => {
    let alive = true;
    api.get('/public/testimonials').then(({ data }) => { if (alive) setItems(data.data || []); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (items.length === 0) return null;
  return (
    <section className="py-16 px-5">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-2xl sm:text-3xl font-bold">{fr ? 'Ils utilisent KABRAK' : 'They use KABRAK'}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((r) => (
            <figure key={r.id} className="rounded-xl border border-gray-200 p-5 bg-white">
              <Stars value={r.rating} size="w-4 h-4" />
              <blockquote className="mt-3 text-gray-700 text-sm leading-relaxed">« {r.message} »</blockquote>
              <figcaption className="mt-4 text-sm">
                <span className="font-semibold text-gray-900">{r.authorName}</span>
                <span className="text-gray-500"> · {r.businessName}{r.city ? `, ${r.city}` : ''}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
