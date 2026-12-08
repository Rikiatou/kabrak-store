import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import { Toaster } from 'react-hot-toast';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { InstallPrompt } from './components/InstallPrompt';
import { Onboarding } from './components/Onboarding';
import { syncOfflineSales } from '@/lib/offline';
import { useAuthStore } from './stores/authStore';
import { useTranslation } from './i18n/useTranslation';

// Lazy-load authenticated pages to reduce initial bundle size
import { reloadOnStaleChunk } from '@/lib/staleChunk';
const lazyPage: typeof lazy = (load) => lazy(() => load()
  .then((m) => {
    if (!m?.default) throw new Error('Failed to fetch dynamically imported module');
    return m;
  })
  .catch(reloadOnStaleChunk));
const DashboardPage = lazyPage(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ProductsPage = lazyPage(() => import('./pages/ProductsPage').then(m => ({ default: m.ProductsPage })));
const OrdersPage = lazyPage(() => import('./pages/OrdersPage').then(m => ({ default: m.OrdersPage })));
const ClientsPage = lazyPage(() => import('./pages/ClientsPage').then(m => ({ default: m.ClientsPage })));
const InvoicesPage = lazyPage(() => import('./pages/InvoicesPage').then(m => ({ default: m.InvoicesPage })));
const EmployeesPage = lazyPage(() => import('./pages/EmployeesPage').then(m => ({ default: m.EmployeesPage })));
const DeliveriesPage = lazyPage(() => import('./pages/DeliveriesPage').then(m => ({ default: m.DeliveriesPage })));
const CategoriesPage = lazyPage(() => import('./pages/CategoriesPage').then(m => ({ default: m.CategoriesPage })));
const ReportsPage = lazyPage(() => import('./pages/ReportsPage').then(m => ({ default: m.ReportsPage })));
const BillingPage = lazyPage(() => import('./pages/BillingPage').then(m => ({ default: m.BillingPage })));
const LoyaltyPage = lazyPage(() => import('./pages/LoyaltyPage').then(m => ({ default: m.LoyaltyPage })));
const StoresPage = lazyPage(() => import('./pages/StoresPage').then(m => ({ default: m.StoresPage })));
const POSPage = lazyPage(() => import('./pages/POSPage').then(m => ({ default: m.POSPage })));
const ProjectsPage = lazyPage(() => import('./pages/ProjectsPage').then(m => ({ default: m.ProjectsPage })));
const ServicesPage = lazyPage(() => import('./pages/ServicesPage').then(m => ({ default: m.ServicesPage })));
const RecurringPage = lazyPage(() => import('./pages/RecurringPage').then(m => ({ default: m.RecurringPage })));
const SettingsPage = lazyPage(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const ExpensesPage = lazyPage(() => import('./pages/ExpensesPage').then(m => ({ default: m.ExpensesPage })));
const PurchasesPage = lazyPage(() => import('./pages/PurchasesPage').then(m => ({ default: m.PurchasesPage })));
const SuppliersPage = lazyPage(() => import('./pages/SuppliersPage').then(m => ({ default: m.SuppliersPage })));
const StorefrontPage = lazyPage(() => import('./pages/StorefrontPage').then(m => ({ default: m.StorefrontPage })));
const PublicOrderPage = lazyPage(() => import('./pages/PublicOrderPage').then(m => ({ default: m.PublicOrderPage })));
const AIReportsPage = lazyPage(() => import('./pages/AIReportsPage').then(m => ({ default: m.AIReportsPage })));
const ActivityPage = lazyPage(() => import('./pages/ActivityPage').then(m => ({ default: m.ActivityPage })));
const DebtsPage = lazyPage(() => import('./pages/DebtsPage').then(m => ({ default: m.DebtsPage })));
const ClosingPage = lazyPage(() => import('./pages/ClosingPage').then(m => ({ default: m.ClosingPage })));
const AgendaPage = lazyPage(() => import('./pages/AgendaPage').then(m => ({ default: m.AgendaPage })));
const ResellersPage = lazyPage(() => import('./pages/ResellersPage').then(m => ({ default: m.ResellersPage })));
const GuidePage = lazyPage(() => import('./pages/GuidePage').then(m => ({ default: m.GuidePage })));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen text-gray-500">Loading…</div>
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const isLoading = useAuthStore((s) => s.isLoading);
  if (!token) return <Navigate to="/login" replace />;
  if (isLoading) return <div className="flex items-center justify-center min-h-screen text-gray-500">Loading…</div>;
  return <SubscriptionGuard>{children}</SubscriptionGuard>;
}

// Mirrors the server's requireActiveSubscription on the device, so an expired shop is also
// blocked when it opens the app offline (the server can't answer then). Uses the last
// subscription saved by fetchMe; refreshed on every online start.
const SUB_FREE_PATHS = ['/billing', '/guide'];

function SubscriptionGuard({ children }: { children: React.ReactNode }) {
  const subscription = useAuthStore((s) => s.subscription) as
    | { status: string; endDate: string; trialEndsAt?: string | null }
    | null;
  const location = useLocation();
  if (!subscription || SUB_FREE_PATHS.some((p) => location.pathname.startsWith(p))) return <>{children}</>;
  const end = subscription.status === 'TRIAL' ? subscription.trialEndsAt || subscription.endDate : subscription.endDate;
  const expired =
    ['EXPIRED', 'CANCELLED'].includes(subscription.status) || (!!end && new Date(end).getTime() < Date.now());
  if (expired) return <Navigate to="/billing" replace />;
  return <>{children}</>;
}

function ModeGuard({ mode, children }: { mode: 'PRODUCT' | 'SERVICE'; children: React.ReactNode }) {
  const tenant = useAuthStore((s) => s.tenant);
  const isLoading = useAuthStore((s) => s.isLoading);
  if (isLoading) return <div className="flex items-center justify-center min-h-screen text-gray-500">Loading…</div>;
  const businessMode = tenant?.businessMode || 'PRODUCT';
  if (businessMode !== mode) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

const ORDER_BASED_CATS = new Set([
  'CAKES', 'FOOD_BUSINESS',
]);

function DeliveriesGuard({ children }: { children: React.ReactNode }) {
  const tenant = useAuthStore((s) => s.tenant);
  const isOrderBased = !!(tenant?.businessCategories?.length &&
    tenant.businessCategories.every((cat) => ORDER_BASED_CATS.has(cat)));
  if (isOrderBased) return <>{children}</>;
  return <PlanGuard plans={['SHOP', 'BUSINESS']}>{children}</PlanGuard>;
}

function PlanGuard({ plans, children }: { plans: string[]; children: React.ReactNode }) {
  const tenant = useAuthStore((s) => s.tenant);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const plan = tenant?.plan || 'STORE';
  if (plans.includes(plan)) return <>{children}</>;

  const whatsappLink = `https://wa.me/237653561862?text=${encodeURIComponent(fr ? 'Bonjour, je voudrais upgrader mon plan KABRAK Store vers SHOP pour accéder au stock et à la caisse.' : 'Hello, I would like to upgrade my KABRAK Store plan to SHOP to access stock and POS.')}`;

  const featuresMap: Record<string, { fr: string[]; en: string[] }> = {
    '/products': { fr: ['Catalogue produits', 'Gestion stock par taille/couleur', 'Alertes stock faible'], en: ['Product catalog', 'Stock management by size/color', 'Low stock alerts'] },
    '/categories': { fr: ['Catégories de produits', 'Organisation du catalogue'], en: ['Product categories', 'Catalog organization'] },
    '/deliveries': { fr: ['Gestion des livraisons', 'Suivi commandes livrées'], en: ['Delivery management', 'Delivered order tracking'] },
    '/loyalty': { fr: ['Programme fidélité', 'Points & récompenses clients'], en: ['Loyalty program', 'Client points & rewards'] },
    '/pos': { fr: ['Caisse enregistreuse POS', 'Scan produit', 'Ticket immédiat'], en: ['POS cash register', 'Product scanning', 'Instant receipt'] },
    '/employees': { fr: ['Gestion des employés', 'Accès multi-utilisateurs'], en: ['Employee management', 'Multi-user access'] },
    '/resellers': { fr: ['Dépôts chez les revendeurs', 'Retours et paiements du soir', 'Reste dû dans Dettes'], en: ['Reseller drop-offs', 'Evening returns and payments', 'Balance in Debts'] },
    '/reports': { fr: ['Rapports avancés', 'Bénéfice net', 'Top clients & périodes'], en: ['Advanced reports', 'Net profit', 'Top clients & periods'] },
  };

  const path = window.location.pathname;
  const features = featuresMap[path]?.[language as 'fr' | 'en'] || (fr ? ['Cette fonctionnalité avancée'] : ['This advanced feature']);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mb-4">
        <span className="text-3xl">🔒</span>
      </div>
      <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
        {fr ? 'Fonctionnalité KABRAK SHOP' : 'KABRAK SHOP Feature'}
      </h2>
      <p className="text-gray-500 dark:text-gray-400 text-sm mb-6 max-w-xs">
        {fr ? <>Votre plan actuel <span className="font-semibold text-gray-700 dark:text-gray-300">{plan}</span> ne comprend pas cette section. Passez à <span className="font-semibold text-amber-600">KABRAK SHOP</span> pour débloquer :</> : <>Your current plan <span className="font-semibold text-gray-700 dark:text-gray-300">{plan}</span> does not include this section. Upgrade to <span className="font-semibold text-amber-600">KABRAK SHOP</span> to unlock:</>}
      </p>
      <ul className="text-left space-y-2 mb-8">
        {features.map((f) => (
          <li key={f} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 font-bold text-xs">✓</span>
            {f}
          </li>
        ))}
      </ul>
      <div className="space-y-3 w-full max-w-xs">
        <a
          href={whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-green-500 text-white font-bold hover:bg-green-600 transition-colors"
        >
          💬 {fr ? 'Passer à SHOP — 9 900 FCFA/mois' : 'Upgrade to SHOP — 9,900 FCFA/month'}
        </a>
        <a href="/billing" className="block w-full py-2.5 rounded-xl border border-border text-sm text-muted-foreground text-center hover:bg-accent transition-colors">
          {fr ? 'Voir mon abonnement' : 'View my subscription'}
        </a>
      </div>
    </div>
  );
}

/** Customers on a shop's storefront get that shop's install prompt, not the KABRAK back office one. */
function BackOfficeInstallPrompt() {
  const { pathname } = useLocation();
  return pathname.startsWith('/storefront/') ? null : <InstallPrompt />;
}

function App() {
  const { token, fetchMe, theme } = useAuthStore();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (token) fetchMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const sync = () => { syncOfflineSales().catch(() => undefined); };
    sync();
    window.addEventListener('online', sync);
    const timer = window.setInterval(sync, 60_000);
    return () => { window.removeEventListener('online', sync); window.clearInterval(timer); };
  }, [token]);

  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
      <BackOfficeInstallPrompt />
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/storefront/:slug" element={<StorefrontPage />} />
        <Route path="/order/:token" element={<PublicOrderPage />} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
              <Onboarding />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          {/* Product mode routes */}
          <Route path="/products" element={<ModeGuard mode="PRODUCT"><ProductsPage /></ModeGuard>} />
          <Route path="/orders" element={<ModeGuard mode="PRODUCT"><OrdersPage /></ModeGuard>} />
          <Route path="/pos" element={<ModeGuard mode="PRODUCT"><POSPage /></ModeGuard>} />
          {/* SHOP+ only */}
          <Route path="/categories" element={<ModeGuard mode="PRODUCT"><PlanGuard plans={['SHOP','BUSINESS']}><CategoriesPage /></PlanGuard></ModeGuard>} />
          <Route path="/deliveries" element={<ModeGuard mode="PRODUCT"><DeliveriesGuard><DeliveriesPage /></DeliveriesGuard></ModeGuard>} />
          <Route path="/loyalty" element={<ModeGuard mode="PRODUCT"><PlanGuard plans={['SHOP','BUSINESS']}><LoyaltyPage /></PlanGuard></ModeGuard>} />
          {/* Service mode routes */}
          <Route path="/projects" element={<ModeGuard mode="SERVICE"><ProjectsPage /></ModeGuard>} />
          <Route path="/services" element={<ModeGuard mode="SERVICE"><ServicesPage /></ModeGuard>} />
          <Route path="/recurring" element={<ModeGuard mode="SERVICE"><RecurringPage /></ModeGuard>} />
          {/* Shared routes */}
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/invoices" element={<InvoicesPage />} />
          <Route path="/employees" element={<PlanGuard plans={['SHOP','BUSINESS']}><EmployeesPage /></PlanGuard>} />
          <Route path="/reports" element={<PlanGuard plans={['SHOP','BUSINESS']}><ReportsPage /></PlanGuard>} />
          <Route path="/ai-reports" element={<PlanGuard plans={['BUSINESS']}><AIReportsPage /></PlanGuard>} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/debts" element={<DebtsPage />} />
          <Route path="/activity" element={<PlanGuard plans={['SHOP','BUSINESS']}><ActivityPage /></PlanGuard>} />
          <Route path="/closing" element={<ModeGuard mode="PRODUCT"><ClosingPage /></ModeGuard>} />
          <Route path="/agenda" element={<ModeGuard mode="PRODUCT"><AgendaPage /></ModeGuard>} />
          <Route path="/resellers" element={<ModeGuard mode="PRODUCT"><PlanGuard plans={['SHOP','BUSINESS']}><ResellersPage /></PlanGuard></ModeGuard>} />
          <Route path="/purchases" element={<ModeGuard mode="PRODUCT"><PurchasesPage /></ModeGuard>} />
          <Route path="/suppliers" element={<PlanGuard plans={['SHOP','BUSINESS']}><SuppliersPage /></PlanGuard>} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/guide" element={<GuidePage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
