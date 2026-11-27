import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import {
  completeRegistration,
  requestRegistrationOtp,
  verifyRegistrationOtp,
} from '../services/authService';
import { extractApiError } from '../services/api';
import ErrorMessage from '../components/common/ErrorMessage';
import LoadingSpinner from '../components/common/LoadingSpinner';

const STEPS = [
  { id: 1, label: 'Account Details' },
  { id: 2, label: 'Verify Email OTP' },
  { id: 3, label: 'Set Password' },
];

export default function Signup() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!/^[a-zA-Z0-9_.]{3,50}$/.test(cleanUsername)) {
      setError('Username must be 3–50 characters using letters, numbers, underscores, or dots.');
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestRegistrationOtp({
        username: cleanUsername,
        email: cleanEmail,
      });
      setInfoMessage(res.message || 'Verification OTP sent to your email.');
      setStep(2);
    } catch (err) {
      setError(extractApiError(err, 'Unable to send verification OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await verifyRegistrationOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      setInfoMessage(res.message || 'Email verified. Set your password to finish.');
      setStep(3);
    } catch (err) {
      setError(extractApiError(err, 'Invalid or expired OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await completeRegistration({
        email: email.trim().toLowerCase(),
        password,
        confirm_password: confirmPassword,
      });
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (err) {
      setError(extractApiError(err, 'Unable to complete registration.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Branding Panel */}
      <section className="flex flex-col justify-between bg-[#0B3558] px-6 py-10 text-white sm:px-10 lg:w-5/12 lg:px-14 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#087E8B] text-white">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                ShopAssist India
              </h1>
              <p className="text-xs text-slate-300">Customer Registration</p>
            </div>
          </div>

          <h2 className="mt-10 text-2xl font-bold leading-snug text-white sm:text-3xl">
            Create your verified customer support account.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Registration uses email OTP verification to keep your orders, shipment tracking,
            and support history secure.
          </p>

          <ol className="mt-10 space-y-4">
            {STEPS.map((item) => {
              const isDone = step > item.id;
              const isCurrent = step === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                    isCurrent
                      ? 'border-[#087E8B] bg-white/10 text-white'
                      : isDone
                      ? 'border-[#16A36A]/40 bg-[#16A36A]/10 text-slate-100'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                      isDone
                        ? 'bg-[#16A36A] text-white'
                        : isCurrent
                        ? 'bg-[#087E8B] text-white'
                        : 'bg-white/15 text-slate-200'
                    }`}
                  >
                    {isDone ? '✓' : item.id}
                  </span>
                  <span className="font-medium">{item.label}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <Link
          to="/login"
          className="mt-10 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </section>

      {/* Right Form Panel */}
      <section className="flex flex-1 items-center justify-center bg-[#F7F9FC] px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="mb-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#087E8B]">
              Step {step} of 3
            </span>
            <h2 className="mt-1 text-xl font-bold text-[#0B3558]">
              {step === 1 && 'Enter username & email'}
              {step === 2 && 'Verify your email OTP'}
              {step === 3 && 'Create your password'}
            </h2>
          </div>

          {infoMessage && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 px-3.5 py-2.5 text-xs font-medium text-[#16A36A]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <ErrorMessage message={error} className="mb-5" />

          {step === 1 && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="signup-username"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. priya_sharma"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-3.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-3.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
              >
                {loading ? (
                  <LoadingSpinner size="sm" label="Sending OTP..." className="[&_span]:text-white [&_svg]:text-white" />
                ) : (
                  'Send Verification OTP'
                )}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-slate-500">
                Enter the 6-digit verification code sent to{' '}
                <strong className="text-[#0B3558]">{email}</strong>.
              </p>

              <div>
                <label
                  htmlFor="signup-otp"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                >
                  6-Digit OTP
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-3.5 text-sm tracking-widest text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError('');
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-[#263445] hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex flex-1 items-center justify-center rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
                >
                  {loading ? (
                    <LoadingSpinner size="sm" label="Verifying..." className="[&_span]:text-white [&_svg]:text-white" />
                  ) : (
                    'Verify OTP'
                  )}
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                >
                  Password (min 8 characters)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-10 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#0B3558]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-confirm-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-3.5 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center rounded-lg bg-[#16A36A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#138A59] disabled:opacity-60"
              >
                {loading ? (
                  <LoadingSpinner size="sm" label="Creating account..." className="[&_span]:text-white [&_svg]:text-white" />
                ) : (
                  'Complete Registration'
                )}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#087E8B] hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
