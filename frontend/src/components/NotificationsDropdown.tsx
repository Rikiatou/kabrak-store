import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { NEW_ORDER_EVENT, playOrderAlert } from '@/lib/orderAlert';
import { Bell, Check, AlertTriangle, ShoppingCart, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n/useTranslation';
import api from '@/lib/api';
import { PushToggle } from '@/components/PushToggle';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export function NotificationsDropdown() {
  const { t, language } = useTranslation();
  const fr = language === 'fr';
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const mountedRef = useRef(true);
  const seenRef = useRef<Set<string> | null>(null);
  const navigate = useNavigate();

  const orderIdOf = (n: Notification) => (typeof n.metadata?.orderId === 'string' ? n.metadata.orderId : null);

  const openOrder = (orderId: string) => {
    setOpen(false);
    navigate(`/orders?order=${orderId}`);
  };

  useEffect(() => {
    mountedRef.current = true;
    const load = async () => {
      try {
        const { data } = await api.get('/notifications');
        if (!mountedRef.current) return;
        const list: Notification[] = data.data;
        // Ring for storefront orders that arrived since the last check (not for old ones on first load).
        if (seenRef.current) {
          const fresh = list.filter((n) => n.type === 'NEW_ORDER' && !n.isRead && !seenRef.current!.has(n.id));
          if (fresh.length) {
            playOrderAlert();
            window.dispatchEvent(new Event(NEW_ORDER_EVENT));
            const first = fresh[0];
            const orderId = orderIdOf(first);
            toast((tt) => (
              <button
                type="button"
                className="text-left"
                onClick={() => { toast.dismiss(tt.id); if (orderId) openOrder(orderId); }}
              >
                <p className="font-semibold text-sm">🛒 {first.title}</p>
                <p className="text-xs text-gray-600">{first.message}</p>
                {orderId && <p className="text-xs text-blue-600 font-medium mt-1">{fr ? 'Voir la commande' : 'View order'} →</p>}
              </button>
            ), { duration: 15000 });
          }
        }
        seenRef.current = new Set(list.map((n) => n.id));
        setNotifications(list);
        setUnreadCount(data.unreadCount);
      } catch { /* silent */ }
    };
    load();
    api.post('/notifications/check-stock').catch(() => {});

    const interval = setInterval(() => {
      load();
      setNow(Date.now());
    }, 20000);
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, []);

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch { /* silent */ }
  };

  const clickNotification = async (notif: Notification) => {
    if (!notif.isRead) {
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      api.put(`/notifications/${notif.id}/read`).catch(() => {});
    }
    const orderId = orderIdOf(notif);
    if (orderId) openOrder(orderId);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'STOCK_ALERT':
        return <AlertTriangle className="w-4 h-4 text-amber-500" />;
      case 'NEW_ORDER':
        return <ShoppingCart className="w-4 h-4 text-blue-600" />;
      default:
        return <Package className="w-4 h-4 text-gray-500" />;
    }
  };

  const timeAgo = (date: string) => {
    const diff = now - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return fr ? 'À l\'instant' : 'Just now';
    if (mins < 60) return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}${fr ? 'j' : 'd'}`;
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(!open)}
        className="relative"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
              <span className="text-sm font-bold">{fr ? 'Notifications' : 'Notifications'}</span>
              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Check className="w-3 h-3" /> {fr ? 'Tout lire' : 'Mark all read'}
                </button>
              )}
            </div>

            <PushToggle />

            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  {t('common.noResults')}
                </div>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => clickNotification(notif)}
                    onKeyDown={(e) => { if (e.key === 'Enter') clickNotification(notif); }}
                    className={`flex gap-3 px-4 py-3 border-b border-gray-50 dark:border-gray-700 last:border-0 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40 ${
                      !notif.isRead ? 'bg-blue-50 dark:bg-blue-900/10' : ''
                    }`}
                  >
                    <div className="mt-0.5">{getIcon(notif.type)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{notif.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2">{notif.message}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {timeAgo(notif.createdAt)}
                        {orderIdOf(notif) && <span className="ml-2 text-blue-600 font-medium">{fr ? 'Ouvrir la commande →' : 'Open order →'}</span>}
                      </p>
                    </div>
                    {!notif.isRead && (
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 shrink-0" />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
