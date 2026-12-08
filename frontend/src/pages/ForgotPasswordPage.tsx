import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '@/lib/api';
import { ArrowLeft, Mail, Phone, CheckCircle, MessageCircle } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

export function ForgotPasswordPage() {
  const { language } = useAuthStore();
  const fr = language === 'fr';
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = method === 'email' ? { email } : { phone };
      await api.post('/auth/forgot-password', payload);
      setSent(true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || (fr ? 'Une erreur est survenue' : 'An error occurred'));
    } finally {
      setLoading(false);
    }
  };

  const account = method === 'email' ? email : phone;
  const supportLink = `https://wa.me/237653561862?text=${encodeURIComponent(fr
    ? `Bonjour, j'ai oublié mon mot de passe KABRAK Store. Mon compte : ${account}`
    : `Hello, I forgot my KABRAK Store password. My account: ${account}`)}`;

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f5f3ff 50%, #fefce8 100%)' }}
    >
      <Link
        to="/login"
        className="fixed top-5 left-5 z-10 flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 font-medium transition-colors bg-white/80 backdrop-blur-sm px-3 py-2 rounded-xl shadow-sm"
      >
        <ArrowLeft className="w-4 h-4" /> {fr ? 'Retour' : 'Back'}
      </Link>

      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/logo.png" alt="KABRAK Store" className="mx-auto h-20 sm:h-24 object-contain mb-2" />
        </div>

        <div className="bg-white rounded-2xl shadow-xl shadow-blue-100/50 p-8 border border-gray-100">
          {sent ? (
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-900">{fr ? 'Email envoyé !' : 'Email sent!'}</h2>
              <p className="text-sm text-gray-500 leading-relaxed">
                {fr
                  ? `Si un compte existe pour ${account}, un lien de réinitialisation est envoyé à son adresse email. Il expire dans 1 heure. Vérifiez aussi vos spams.`
                  : `If an account exists for ${account}, a reset link is sent to its email address. It expires in 1 hour. Check your spam folder too.`}
              </p>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs text-gray-600 text-left space-y-2">
                <p>{fr ? 'Employé ? Le propriétaire peut changer votre mot de passe dans Employés.' : 'Employee? The owner can change your password in Employees.'}</p>
                <p>{fr ? 'Pas reçu après 5 minutes ? Écrivez-nous :' : 'Nothing after 5 minutes? Message us:'}</p>
                <a
                  href={supportLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  {fr ? 'Support WhatsApp' : 'WhatsApp support'}
                </a>
              </div>
              <Link
                to="/login"
                className="inline-block mt-4 text-blue-600 font-medium hover:underline text-sm"
              >
                {fr ? 'Retour à la connexion' : 'Back to login'}
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-gray-900">
                  {fr ? 'Mot de passe oublié ?' : 'Forgot your password?'}
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  {fr
                    ? 'Entrez l\'email ou le téléphone du compte : le lien est envoyé à l\'adresse email du compte.'
                    : 'Enter the account email or phone: the link is sent to the account email address.'}
                </p>
              </div>

              <div className="flex gap-2 mb-6">
                <button
                  type="button"
                  onClick={() => setMethod('email')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    method === 'email'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <Mail className="w-4 h-4 inline mr-1" /> Email
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('phone')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    method === 'phone'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <Phone className="w-4 h-4 inline mr-1" /> {fr ? 'Téléphone' : 'Phone'}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div className="bg-red-50 text-red-600 text-sm p-3 rounded-xl border border-red-100">{error}</div>
                )}
                {method === 'email' ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {fr ? 'Adresse email' : 'Email address'}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={fr ? 'vous@exemple.com' : 'you@example.com'}
                        required
                        className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition-all bg-gray-50/50"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      {fr ? 'Numéro de téléphone' : 'Phone number'}
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={fr ? '+237 6XX XXX XXX' : '+237 6XX XXX XXX'}
                        required
                        className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition-all bg-gray-50/50"
                      />
                    </div>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-white font-bold text-sm hover:opacity-90 transition-all shadow-lg shadow-blue-200 disabled:opacity-60"
                >
                  {loading
                    ? (fr ? 'Traitement...' : 'Processing...')
                    : (fr ? 'Envoyer le lien' : 'Send reset link')}
                </button>
              </form>

              <p className="text-center text-sm text-gray-400 mt-6">
                <Link to="/login" className="text-blue-600 font-medium hover:underline">
                  {fr ? 'Retour à la connexion' : 'Back to login'}
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
