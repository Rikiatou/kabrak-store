import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BellRing, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n/useTranslation';
import { useAuthStore } from '@/stores/authStore';
import { disablePush, enablePush, getPushState, refreshPush, type PushState } from '@/lib/push';

const DISMISS_KEY = 'kabrak_push_prompt_dismissed';
const canReceive = (role?: string) => role === 'OWNER' || role === 'MANAGER';

function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => { getPushState().then(setState).catch(() => setState('unsupported')); }, []);
  return [state, setState] as const;
}

function useEnable(setState: (s: PushState) => void) {
  const { language } = useTranslation();
  const fr = language === 'fr';
  return async () => {
    try {
      const ok = await enablePush();
      setState(ok ? 'on' : await getPushState());
      if (ok) toast.success(fr ? 'Notifications activées sur ce téléphone' : 'Notifications turned on for this phone');
      else toast.error(fr ? 'Notifications refusées' : 'Notifications refused');
    } catch {
      toast.error(fr ? 'Impossible d’activer les notifications. Réessayez avec internet.' : 'Could not turn notifications on. Try again online.');
    }
  };
}

/** Line in the notifications menu: turn phone notifications on or off. */
export function PushToggle() {
  const { language } = useTranslation();
  const fr = language === 'fr';
  const role = useAuthStore((s) => s.user?.role);
  const [state, setState] = usePushState();
  const enable = useEnable(setState);

  useEffect(() => { if (state === 'on') refreshPush(); }, [state]);

  if (!canReceive(role) || !state || state === 'unsupported') return null;
  return (
    <div className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30 text-xs">
      {state === 'on' && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-emerald-600 font-medium flex items-center gap-1"><BellRing className="w-3.5 h-3.5" /> {fr ? 'Activées sur ce téléphone' : 'On for this phone'}</span>
          <button type="button" className="text-gray-500 hover:underline" onClick={async () => { await disablePush(); setState('off'); }}>
            {fr ? 'Désactiver' : 'Turn off'}
          </button>
        </div>
      )}
      {state === 'off' && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-gray-600 dark:text-gray-300">{fr ? 'Recevoir les alertes sur ce téléphone, même app fermée' : 'Get alerts on this phone, even with the app closed'}</span>
          <Button size="sm" className="h-7 px-2 text-xs" onClick={enable}>{fr ? 'Activer' : 'Turn on'}</Button>
        </div>
      )}
      {state === 'denied' && (
        <p className="text-amber-600">{fr ? 'Notifications bloquées : autorisez-les dans les réglages du site (cadenas à côté de l’adresse).' : 'Notifications are blocked: allow them in the site settings (padlock next to the address).'}</p>
      )}
      {state === 'ios-install' && (
        <p className="text-gray-600 dark:text-gray-300">{fr ? 'iPhone : ajoutez d’abord l’app à l’écran d’accueil (Partager → Sur l’écran d’accueil), ouvrez-la depuis l’icône, puis activez ici.' : 'iPhone: first add the app to your home screen (Share → Add to Home Screen), open it from the icon, then turn on here.'}</p>
      )}
    </div>
  );
}

/** Dashboard card inviting owners and managers to turn phone notifications on. */
export function PushPrompt() {
  const { language } = useTranslation();
  const fr = language === 'fr';
  const role = useAuthStore((s) => s.user?.role);
  const [state, setState] = usePushState();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const enable = useEnable(setState);

  if (!canReceive(role) || dismissed || (state !== 'off' && state !== 'ios-install')) return null;
  const close = () => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); };
  return (
    <div className="relative rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-4 flex items-start gap-3">
      <BellRing className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">{fr ? 'Recevez vos ventes sur ce téléphone' : 'Get your sales on this phone'}</p>
        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
          {fr
            ? 'Ventes, commandes en ligne, paiements, stock faible, fin d’abonnement et résumé du soir, même app fermée, comme un message WhatsApp.'
            : 'Sales, online orders, payments, low stock, subscription end and an evening summary, even with the app closed, like a WhatsApp message.'}
        </p>
        {state === 'ios-install' ? (
          <p className="text-xs text-blue-700 dark:text-blue-300 mt-2">
            {fr ? 'Sur iPhone : Partager → Sur l’écran d’accueil, ouvrez l’app depuis l’icône, puis activez dans la cloche 🔔.' : 'On iPhone: Share → Add to Home Screen, open the app from the icon, then turn on in the bell 🔔.'}
          </p>
        ) : (
          <Button size="sm" className="mt-2" onClick={enable}>{fr ? 'Activer les notifications' : 'Turn on notifications'}</Button>
        )}
      </div>
      <button type="button" onClick={close} className="text-gray-400 hover:text-gray-600" aria-label={fr ? 'Fermer' : 'Close'}><X className="w-4 h-4" /></button>
    </div>
  );
}
