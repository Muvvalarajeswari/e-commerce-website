import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Headphones,
  Lock,
  Mail,
  MessageSquare,
  PackageSearch,
  Shield,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ErrorMessage from '../components/common/ErrorMessage';
import LoadingSpinner from '../components/common/LoadingSpinner';

const SUPPORT_FEATURES = [
  {
    icon: MessageSquare,
    title: 'AI Customer Support',
    desc: 'Instant answers grounded in live store records and verified policy documents.',
  },
  {
    icon: Truck,
    title: 'Real-Time Order Tracking',
    desc: 'Inspect order statuses, courier tracking numbers, and delivery milestones.',
  },
  {
    icon: PackageSearch,
    title: 'Live Product Catalogue',
    desc: 'Check real-time INR pricing, stock availability, and product specifications.',
  },
  {
    icon: FileCheck2,
    title: 'Source-Verified Policies',
    desc: 'Transparent warranty, return, refund, and exchange answers with citations.',
  },
];

export default function Login() {
  const { signInCustomer, signInAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginMode, setLoginMode] = useState(
    location.state?.mode === 'admin' ? 'admin' : 'customer'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setError('Please enter your email or username and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (loginMode === 'admin') {
        await signInAdmin({ identifier: trimmedId, password, rememberMe });
        navigate('/admin/documents', { replace: true });
      } else {
        await signInCustomer({ identifier: trimmedId, password, rememberMe });
        const from = location.state?.from?.pathname;
        navigate(from && from !== '/login' ? from : '/chat', { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign in. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Branding & Support Features Section */}
      <section className="flex flex-col justify-between bg-[#0B3558] px-6 py-10 text-white sm:px-10 lg:w-1/2 lg:px-14 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#087E8B] text-white">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                ShopAssist India
              </h1>
              <p className="text-xs text-slate-300">
                Enterprise E-Commerce Customer Support
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-lg">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" />
              RAG-Powered Support Platform
            </span>
            <h2 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
              Reliable customer care backed by live records and verified policies.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Sign in to track orders, verify product pricing and stock, and get accurate
              policy answers with document source references.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {SUPPORT_FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-lg border border-white/10 bg-white/5 p-4"
              >
                <Icon className="h-5 w-5 text-[#087E8B]" />
                <h3 className="mt-2.5 text-sm font-semibold text-white">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-10 text-xs text-slate-400">
          Indian E-Commerce Support Chatbot · Secure JWT &amp; OTP Authentication
        </p>
      </section>

      {/* Right Login Form Section */}
      <section className="flex flex-1 items-center justify-center bg-[#F7F9FC] px-4 py-10 sm:px-8 lg:w-1/2">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#0B3558] sm:text-2xl">
              Sign in to your account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Access customer support or administrator document tools.
            </p>
          </div>

          {/* Account Role Toggle */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-[#F7F9FC] p-1">
            <button
              type="button"
              onClick={() => {
                setLoginMode('customer');
                setError('');
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition ${
                loginMode === 'customer'
                  ? 'bg-[#0B3558] text-white shadow-sm'
                  : 'text-[#263445] hover:bg-white'
              }`}
            >
              Customer Login
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('admin');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                loginMode === 'admin'
                  ? 'bg-[#0B3558] text-white shadow-sm'
                  : 'text-[#263445] hover:bg-white'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Admin Login
            </button>
          </div>

          {location.state?.registered && (
            <div className="mb-5 flex items-center gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-3.5 py-2.5 text-xs font-medium text-[#16A36A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Registration completed. You can now sign in.
            </div>
          )}

          {location.state?.passwordReset && (
            <div className="mb-5 flex items-center gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-3.5 py-2.5 text-xs font-medium text-[#16A36A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Password reset successful. Sign in with your new password.
            </div>
          )}

          <ErrorMessage message={error} className="mb-5" />

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                Email or Username
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    loginMode === 'admin' ? 'admin@example.com or admin' : 'you@example.com'
                  }
                  required
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-3.5 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-10 text-sm text-[#263445] placeholder:text-slate-400 focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-[#0B3558]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#263445]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#087E8B] focus:ring-[#087E8B]"
                />
                Remember me
              </label>

              {loginMode === 'customer' && (
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#087E8B] hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] focus:outline-none focus:ring-2 focus:ring-[#087E8B] focus:ring-offset-2 disabled:opacity-60"
            >
              {submitting ? (
                <LoadingSpinner size="sm" label="Signing in..." className="text-white [&_span]:text-white [&_svg]:text-white" />
              ) : loginMode === 'admin' ? (
                'Sign In as Admin'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {loginMode === 'customer' && (
            <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
              Don&apos;t have an account?{' '}
              <Link
                to="/signup"
                className="font-semibold text-[#087E8B] hover:underline"
              >
                Create an account
              </Link>
            </div>
          )}

          <div className="mt-4 text-center">
            <Link
              to="/products"
              className="text-xs font-medium text-slate-500 hover:text-[#0B3558]"
            >
              Browse public product catalogue &rarr;
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
