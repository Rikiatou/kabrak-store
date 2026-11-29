import { useState, useRef } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useTranslation } from '@/i18n/useTranslation';
import api, { getApiErrorMessage } from '@/lib/api';
import { User, Lock, Save, CheckCircle, AlertCircle, Store, Palette, Upload, X, Globe, CreditCard } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { storefrontAccess } from '@/lib/storefront';
import { canAccess } from '@/lib/modules';


export function SettingsPage() {
  const { language } = useTranslation();
  const { user, tenant, fetchMe, subscription } = useAuthStore();
  const canEditShop = canAccess(user, 'settings');
  const storefront = storefrontAccess(subscription);
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: user?.email || '',
  });

  const logoInputRef = useRef<HTMLInputElement>(null);

  const [store, setStore] = useState({
    name: tenant?.name || '',
    phone: tenant?.phone || '',
    address: tenant?.address || '',
    logo: tenant?.logo || '',
    invoiceColor: tenant?.invoiceColor || '#2563eb',
    currency: tenant?.currency || 'XAF',
    language: tenant?.language || 'fr',
    maxStaffDiscount: (tenant?.maxStaffDiscount === null || tenant?.maxStaffDiscount === undefined ? '' : tenant.maxStaffDiscount) as number | '',
  });

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [storeMsg, setStoreMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [passMsg, setPassMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [storeLoading, setStoreLoading] = useState(false);
  const [passLoading, setPassLoading] = useState(false);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileLoading(true);
    try {
      await api.put('/auth/profile', profile);
      await fetchMe();
      setProfileMsg({
        type: 'success',
        text: language === 'fr' ? 'Profil mis à jour avec succès' : 'Profile updated successfully',
      });
    } catch (err: unknown) {
      setProfileMsg({
        type: 'error',
        text: getApiErrorMessage(err, language === 'fr' ? 'Erreur de mise à jour' : 'Update failed'),
      });
    } finally {
      setProfileLoading(false);
    }
  };

  const handleStoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoreMsg(null);
    setStoreLoading(true);
    try {
      await api.put('/auth/store', store);
      await fetchMe();
      setStoreMsg({
        type: 'success',
        text: language === 'fr' ? 'Boutique mise à jour avec succès' : 'Store updated successfully',
      });
    } catch (err: unknown) {
      setStoreMsg({
        type: 'error',
        text: getApiErrorMessage(err, language === 'fr' ? 'Erreur de mise à jour' : 'Update failed'),
      });
    } finally {
      setStoreLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);

    if (passwords.newPassword !== passwords.confirmPassword) {
      setPassMsg({
        type: 'error',
        text: language === 'fr' ? 'Les mots de passe ne correspondent pas' : 'Passwords do not match',
      });
      return;
    }

    if (passwords.newPassword.length < 6) {
      setPassMsg({
        type: 'error',
        text: language === 'fr' ? 'Minimum 6 caractères' : 'Minimum 6 characters',
      });
      return;
    }

    setPassLoading(true);
    try {
      await api.put('/auth/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPassMsg({
        type: 'success',
        text: language === 'fr' ? 'Mot de passe modifié avec succès' : 'Password changed successfully',
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: unknown) {
      setPassMsg({
        type: 'error',
        text: getApiErrorMessage(err, language === 'fr' ? 'Erreur' : 'Error'),
      });
    } finally {
      setPassLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-foreground">
        {language === 'fr' ? 'Paramètres' : 'Settings'}
      </h1>

      {/* Subscription quick card */}
      <button
        onClick={() => navigate('/billing')}
        className="w-full flex items-center justify-between bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl px-5 py-4 shadow-lg shadow-blue-200 hover:opacity-90 transition-opacity"
      >
        <div className="flex items-center gap-3">
          <CreditCard className="w-5 h-5" />
          <div className="text-left">
            <p className="font-bold text-sm">{language === 'fr' ? 'Mon abonnement' : 'My Subscription'}</p>
            <p className="text-blue-200 text-xs">
              KABRAK {tenant?.plan} &mdash; {language === 'fr' ? 'Voir & gérer' : 'View & manage'}
            </p>
          </div>
        </div>
        <span className="text-blue-200 text-xs font-medium">{language === 'fr' ? 'Voir →' : 'View →'}</span>
      </button>

      {/* Profile Section */}
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
            <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            {language === 'fr' ? 'Informations personnelles' : 'Personal Information'}
          </h2>
        </div>

        {profileMsg && (
          <div className={`flex items-center gap-2 p-3 rounded-lg mb-4 text-sm ${
            profileMsg.type === 'success'
              ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
              : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
          }`}>
            {profileMsg.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {profileMsg.text}
          </div>
        )}

        <form onSubmit={handleProfileSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Prénom' : 'First Name'}
              </label>
              <input
                type="text"
                value={profile.firstName}
                onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Nom' : 'Last Name'}
              </label>
              <input
                type="text"
                value={profile.lastName}
                onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">
              Email
            </label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
            />
          </div>
          <button
            type="submit"
            disabled={profileLoading}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {profileLoading
              ? (language === 'fr' ? 'Enregistrement...' : 'Saving...')
              : (language === 'fr' ? 'Enregistrer' : 'Save')}
          </button>
        </form>
      </div>

      {canEditShop && (<>
      {/* Store / Boutique Section */}
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2 rounded-lg bg-violet-100 dark:bg-violet-900/30">
            <Store className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            {language === 'fr' ? 'Ma boutique' : 'My Store'}
          </h2>
        </div>

        {storeMsg && (
          <div className={`flex items-center gap-2 p-3 rounded-lg mb-4 text-sm ${
            storeMsg.type === 'success'
              ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
              : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
          }`}>
            {storeMsg.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {storeMsg.text}
          </div>
        )}

        <form onSubmit={handleStoreSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Nom de la boutique' : 'Store Name'}
              </label>
              <input
                type="text"
                value={store.name}
                onChange={(e) => setStore({ ...store, name: e.target.value })}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Téléphone boutique' : 'Store Phone'}
              </label>
              <input
                type="text"
                value={store.phone}
                onChange={(e) => setStore({ ...store, phone: e.target.value })}
                placeholder="+237 6XX XXX XXX"
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-400"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">
              {language === 'fr' ? 'Adresse / Ville' : 'Address / City'}
            </label>
            <input
              type="text"
              value={store.address}
              onChange={(e) => setStore({ ...store, address: e.target.value })}
              placeholder={language === 'fr' ? 'Ex: Yaoundé, Douala...' : 'Ex: Yaounde, Douala...'}
              className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-400"
            />
          </div>

          {/* Public Storefront Link */}
          {tenant?.slug && (
            <div className="rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-100 dark:border-blue-800 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                  {language === 'fr' ? 'Vitrine publique en ligne' : 'Public Online Storefront'}
                </span>
              </div>
              {storefront === 'locked' ? (
                <div className="text-xs text-amber-800 dark:text-amber-300 space-y-2">
                  <p>{language === 'fr'
                    ? 'Votre vitrine en ligne est désactivée : elle est incluse dans les offres SHOP et BUSINESS (gratuite pendant les 7 jours d’essai). Vos clients voient « boutique indisponible ».'
                    : 'Your online storefront is off: it comes with the SHOP and BUSINESS plans (free during the 7-day trial). Customers see “store unavailable”.'}</p>
                  <Link to="/billing" className="inline-block px-3 py-2 bg-amber-500 text-white rounded-lg font-medium hover:bg-amber-600">
                    {language === 'fr' ? 'Passer à SHOP' : 'Upgrade to SHOP'}
                  </Link>
                </div>
              ) : (
              <>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/storefront/${tenant.slug}`}
                  className="flex-1 bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-700 rounded-lg px-3 py-2 text-xs text-gray-700 dark:text-gray-300"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/storefront/${tenant.slug}`);
                    toast.success(language === 'fr' ? 'Lien copié !' : 'Link copied!');
                  }}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition-colors"
                >
                  {language === 'fr' ? 'Copier' : 'Copy'}
                </button>
                <a
                  href={`/storefront/${tenant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 border border-blue-600 text-blue-600 rounded-lg text-xs font-medium hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                >
                  {language === 'fr' ? 'Voir' : 'View'}
                </a>
              </div>
              <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-2">
                {language === 'fr' ? 'Partagez ce lien : vos clients remplissent un panier, la commande arrive dans Commandes et sur votre WhatsApp.' : 'Share this link: customers fill a cart, the order lands in Orders and on your WhatsApp.'}
              </p>
              {storefront === 'trial' && (
                <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                  {language === 'fr' ? 'Offerte pendant l’essai. Ensuite, la vitrine nécessite l’offre SHOP ou BUSINESS.' : 'Free during the trial. Afterwards the storefront requires the SHOP or BUSINESS plan.'}
                </p>
              )}
              </>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" />{language === 'fr' ? 'Devise' : 'Currency'}
              </label>
              <select
                value={store.currency}
                onChange={(e) => setStore({ ...store, currency: e.target.value })}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-violet-200"
              >
                <option value="XAF">FCFA (XAF)</option>
                <option value="EUR">€ Euro</option>
                <option value="USD">$ USD</option>
                <option value="GHS">GHS Cedi</option>
                <option value="NGN">₦ Naira</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" />{language === 'fr' ? 'Langue de l\'app' : 'App Language'}
              </label>
              <select
                value={store.language}
                onChange={(e) => setStore({ ...store, language: e.target.value })}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-violet-200"
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              {language === 'fr' ? 'Logo de la boutique' : 'Store Logo'}
            </label>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 3 * 1024 * 1024) { toast.error(language === 'fr' ? 'Image trop grande (max 3MB)' : 'Image too large (max 3MB)'); return; }
                const reader = new FileReader();
                reader.onloadend = () => setStore({ ...store, logo: reader.result as string });
                reader.readAsDataURL(file);
              }}
            />
            <div className="flex items-center gap-4">
              {store.logo ? (
                <div className="relative">
                  <img src={store.logo} alt="logo" className="w-20 h-20 rounded-xl object-contain border border-border bg-white p-1" />
                  <button type="button" onClick={() => setStore({ ...store, logo: '' })} className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-gray-50 dark:bg-gray-800">
                  <Store className="w-8 h-8 text-muted-foreground/40" />
                </div>
              )}
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <Upload className="w-4 h-4" />
                {language === 'fr' ? 'Choisir un logo' : 'Choose a logo'}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">{language === 'fr' ? 'PNG, JPG ou WEBP — max 3MB' : 'PNG, JPG or WEBP — max 3MB'}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2 flex items-center gap-2">
              <Palette className="w-4 h-4" />
              {language === 'fr' ? 'Couleur des factures' : 'Invoice Color'}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={store.invoiceColor}
                onChange={(e) => setStore({ ...store, invoiceColor: e.target.value })}
                className="w-12 h-12 rounded-xl border border-border cursor-pointer p-0.5"
              />
              <div className="flex gap-2 flex-wrap">
                {['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#1e293b'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setStore({ ...store, invoiceColor: c })}
                    className="w-8 h-8 rounded-full border-2 transition-transform hover:scale-110"
                    style={{ backgroundColor: c, borderColor: store.invoiceColor === c ? '#000' : 'transparent' }}
                  />
                ))}
              </div>
              <span className="text-sm font-mono text-muted-foreground">{store.invoiceColor}</span>
            </div>
            <div className="mt-3 p-3 rounded-xl text-white text-sm font-bold" style={{ background: `linear-gradient(135deg, ${store.invoiceColor}, ${store.invoiceColor}dd)` }}>
              {language === 'fr' ? '✓ Aperçu de la couleur sur facture' : '✓ Color preview on invoice'}
            </div>
          </div>

          {user?.role === 'OWNER' && (
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">
                {language === 'fr' ? 'Remise maximale pour les employés (%)' : 'Maximum staff discount (%)'}
              </label>
              <input
                type="number" min={0} max={100} placeholder={language === 'fr' ? 'Pas de limite' : 'No limit'}
                value={store.maxStaffDiscount === null || store.maxStaffDiscount === undefined ? '' : store.maxStaffDiscount}
                onChange={(e) => setStore({ ...store, maxStaffDiscount: e.target.value === '' ? '' : Math.min(100, Math.max(0, Number(e.target.value))) })}
                className="w-40 px-3 py-2.5 border border-border rounded-lg bg-background text-sm"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {language === 'fr'
                  ? "Au-delà, la caisse refuse la vente d'une caissière ou d'une employée. Vous et vos managers n'avez pas de limite. Les prix d'achat et les bénéfices sont toujours cachés aux caissières et aux employées."
                  : 'Above it, the POS refuses the sale for cashiers and employees. You and managers have no limit. Purchase prices and profits are always hidden from cashiers and employees.'}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={storeLoading}
            className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-medium hover:bg-violet-700 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {storeLoading
              ? (language === 'fr' ? 'Enregistrement...' : 'Saving...')
              : (language === 'fr' ? 'Enregistrer la boutique' : 'Save Store')}
          </button>
        </form>
      </div>

      {/* Categories Section - Simplified */}
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
              <Store className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              {language === 'fr' ? 'Catégories d\'activité' : 'Business Categories'}
            </h2>
          </div>
          <Link to="/categories" className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
            {language === 'fr' ? 'Gérer les catégories produits →' : 'Manage product categories →'}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {(tenant?.businessCategories || []).map((cat) => (
            <span key={cat} className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium border border-emerald-200 dark:border-emerald-800">
              {cat.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          {language === 'fr'
            ? 'Ces catégories définissent votre type d\'activité. Pour gérer les catégories de produits (sous-catégories), utilisez le module Catégories.'
            : 'These categories define your business type. To manage product categories (sub-categories), use the Categories module.'}
        </p>
      </div>
      </>)}

      {/* Password Section */}
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30">
            <Lock className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            {language === 'fr' ? 'Changer le mot de passe' : 'Change Password'}
          </h2>
        </div>

        {passMsg && (
          <div className={`flex items-center gap-2 p-3 rounded-lg mb-4 text-sm ${
            passMsg.type === 'success'
              ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
              : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
          }`}>
            {passMsg.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {passMsg.text}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">
              {language === 'fr' ? 'Mot de passe actuel' : 'Current Password'}
            </label>
            <input
              type="password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              required
              className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Nouveau mot de passe' : 'New Password'}
              </label>
              <input
                type="password"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                required
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-1">
                {language === 'fr' ? 'Confirmer' : 'Confirm'}
              </label>
              <input
                type="password"
                value={passwords.confirmPassword}
                onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                required
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={passLoading}
            className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition-colors disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {passLoading
              ? (language === 'fr' ? 'Modification...' : 'Changing...')
              : (language === 'fr' ? 'Modifier le mot de passe' : 'Change Password')}
          </button>
        </form>
      </div>
    </div>
  );
}
