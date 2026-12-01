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
} from 'lucide-react';
import {
  requestPasswordResetOtp,
  resetPassword,
  verifyPasswordResetOtp,
} from '../services/authService';
import { extractApiError } from '../services/api';
import ErrorMessage from '../components/common/ErrorMessage';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordResetOtp({ email: cleanEmail });
      setInfoMessage(
        res.message || 'If an eligible account exists, a password reset OTP has been sent.'
      );
      setStep(2);
    } catch (err) {
      setError(extractApiError(err, 'Unable to request password reset OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Please enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await verifyPasswordResetOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      setInfoMessage(res.message || 'OTP verified. Enter your new password.');
      setStep(3);
    } catch (err) {
      setError(extractApiError(err, 'Invalid or expired OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPassword({
        email: email.trim().toLowerCase(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      navigate('/login', { replace: true, state: { passwordReset: true } });
    } catch (err) {
      setError(extractApiError(err, 'Unable to reset password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC] px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B3558] text-white">
            <Headphones className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#0B3558]">Reset Password</h1>
            <p className="text-xs text-slate-500">Step {step} of 3 · OTP Verification</p>
          </div>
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
                htmlFor="reset-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                Registered Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-email"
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
                'Send Reset OTP'
              )}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label
                htmlFor="reset-otp"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                6-Digit OTP
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-otp"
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

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974] disabled:opacity-60"
            >
              {loading ? (
                <LoadingSpinner size="sm" label="Verifying..." className="[&_span]:text-white [&_svg]:text-white" />
              ) : (
                'Verify OTP'
              )}
            </button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-10 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-[#0B3558]"
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#263445]"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="confirm-new-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                  className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] py-2.5 pl-10 pr-10 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-[#0B3558]"
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-lg bg-[#16A36A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#138A59] disabled:opacity-60"
            >
              {loading ? (
                <LoadingSpinner size="sm" label="Updating..." className="[&_span]:text-white [&_svg]:text-white" />
              ) : (
                'Update Password'
              )}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#087E8B] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
