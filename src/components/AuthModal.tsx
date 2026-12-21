import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Sprout,
  Factory,
  ShoppingBag,
  AlertCircle,
  Loader2,
  Lock,
} from 'lucide-react';
import { BUSINESS } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { CustomerRole } from '../types/domain';

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1F1F1F"
        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.96 3v2.49h3.17c1.86-1.71 2.93-4.23 2.93-7.24 0-.42-.04-.83-.1-1.23Z"
      />
      <path
        fill="#1F1F1F"
        d="M12.17 22c2.66 0 4.89-.88 6.52-2.38l-3.17-2.49c-.88.59-2 .94-3.35.94-2.58 0-4.77-1.74-5.55-4.08H3.34v2.57A9.99 9.99 0 0 0 12.17 22Z"
      />
      <path
        fill="#1F1F1F"
        d="M6.62 13.99a5.98 5.98 0 0 1 0-3.82V7.6H3.34a10 10 0 0 0 0 8.96l3.28-2.57Z"
      />
      <path
        fill="#1F1F1F"
        d="M12.17 6.09c1.45 0 2.75.5 3.77 1.48l2.83-2.83C17.05 3.14 14.83 2.17 12.17 2.17A9.99 9.99 0 0 0 3.34 7.6l3.28 2.57c.78-2.34 2.97-4.08 5.55-4.08Z"
      />
    </svg>
  );
}

export function AuthModal() {
  const {
    authReady,
    authModalOpen,
    closeAuthModal,
    signInWithGoogle,
    signingIn,
    authError,
    user,
    needsOnboarding,
    completeOnboarding,
    signOut,
  } = useAuth();

  const [role, setRole] = useState<CustomerRole>('farmer');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('Devbhumi Dwarka');
  const [address, setAddress] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showOnboarding = Boolean(user && needsOnboarding);
  const isOpen = authModalOpen || showOnboarding;

  useEffect(() => {
    if (showOnboarding && user?.displayName && !displayName) {
      setDisplayName(user.displayName);
    }
  }, [showOnboarding, user?.displayName, displayName]);

  useEffect(() => {
    if (!isOpen || showOnboarding) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showOnboarding, closeAuthModal]);

  if (!isOpen) return null;

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!authReady) {
      setFormError('Authentication is still initializing. Please wait a moment and try again.');
      return;
    }
    if (!user) {
      setFormError('You are not signed in. Please sign in with Google first.');
      return;
    }
    const mobileDigits = phone.replace(/\D/g, '');
    if (!displayName.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^\d{10}$/.test(mobileDigits)) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      await completeOnboarding({
        displayName,
        phone: mobileDigits,
        role,
        village,
        district,
        address,
        companyName,
        gstNumber,
      });
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to save your profile right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
      onClick={(e) => {
        if (!showOnboarding && e.target === e.currentTarget) {
          closeAuthModal();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="relative w-full max-w-lg bg-[#121614] border border-[#d4a948]/30 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#9c7233] via-[#ecc86e] to-[#9c7233]" />

        {!showOnboarding && (
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="absolute top-4 right-4 p-2 rounded-lg text-[#b8b09c] hover:text-[#f5efe2] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3.5 mb-5">
            <img
              src={BUSINESS.assets.logo}
              alt="Adarsh Traders official AT logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-contain bg-white p-1 shrink-0 ring-1 ring-[#d4a948]/40"
            />
            <div>
              <h2 id="auth-modal-title" className="font-display text-xl text-[#f5efe2] leading-tight">
                {showOnboarding ? 'Complete Your Trading Profile' : 'Sign In to Adarsh Traders'}
              </h2>
              <p className="text-xs text-[#d4a948] mt-0.5">
                {BUSINESS.gujaratiName} · {BUSINESS.locationShort}
              </p>
            </div>
          </div>

          {!showOnboarding ? (
            <div>
              <p className="text-sm text-[#d4cbb8] leading-relaxed mb-5">
                Sign in to access your private Farmer Portal, Mill Owner bulk inquiries, Wholesale Buyer quotations, and scheduled visit tracking.
              </p>

              <div className="grid grid-cols-3 gap-2 mb-6">
                {[
                  { label: 'Farmer Portal', Icon: Sprout },
                  { label: 'Mill Inquiries', Icon: Factory },
                  { label: 'Buyer Quotes', Icon: ShoppingBag },
                ].map(({ label, Icon }) => (
                  <div
                    key={label}
                    className="flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-lg bg-[#181d1a] border border-white/10 text-[11px] font-medium text-[#d4cbb8]"
                  >
                    <Icon className="w-4 h-4 text-[#d4a948]" />
                    <span className="text-center leading-tight">{label}</span>
                  </div>
                ))}
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-[#2a2114] border border-[#d4a948]/45 text-xs text-[#f5e3b8] flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-[#ecc86e] shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="gold-button w-full py-3.5 px-5 rounded-lg font-semibold text-sm flex items-center justify-center gap-2.5 transition-transform active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-[#d4a948]/10"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in with Google...
                  </>
                ) : (
                  <>
                    <GoogleMark />
                    Continue with Google
                  </>
                )}
              </button>

              <div className="mt-6 pt-5 border-t border-white/10 text-xs text-[#b8b09c] space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
                  <span>
                    Secured by Google Sign-In. Your profile is created automatically on first sign-in—no separate registration or password required.
                  </span>
                </div>
                <div className="flex items-start gap-2 text-[11px] text-[#8f8774]">
                  <Lock className="w-3.5 h-3.5 text-[#9c7233] shrink-0 mt-0.5" />
                  <span>
                    Your inquiries, quotations, and contact details remain private. Authorized owners and staff are routed automatically to the Admin Console.
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              <p className="text-sm text-[#b8b09c]">
                Choose your account type to tailor your dashboard.
              </p>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'farmer', label: 'Farmer', Icon: Sprout },
                    { id: 'mill_owner', label: 'Mill Owner', Icon: Factory },
                    { id: 'buyer', label: 'Buyer', Icon: ShoppingBag },
                  ] as const
                ).map((item) => {
                  const Icon = item.Icon;
                  const active = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`py-3 px-2 rounded-lg border text-xs font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#f3d68b]'
                          : 'bg-[#181d1a] border-white/10 text-[#b8b09c] hover:border-white/25'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">Full Name *</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Rameshbhai Patel"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">Mobile Number *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
              </div>

              {(role === 'mill_owner' || role === 'buyer') && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#b8b09c] mb-1">Mill / Company Name</label>
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Business name"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#b8b09c] mb-1">GST Number (Optional)</label>
                    <input
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                      placeholder="24AAAAA0000A1Z5"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                    />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">Village / Town</label>
                  <input
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g. Jam Rozivada"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">District</label>
                  <input
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="Devbhumi Dwarka"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#b8b09c] mb-1">Address / Landmark</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Farm road, mill yard, or shop address"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="gold-button w-full py-3 rounded-lg font-semibold text-sm disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Saving Profile...' : 'Save & Open Dashboard'}
              </button>

              <button
                type="button"
                onClick={async () => {
                  setFormError(null);
                  await signOut();
                }}
                className="w-full py-2 text-xs text-[#b8b09c] hover:text-[#ecc86e] transition-colors cursor-pointer"
              >
                Sign out / use a different Google account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
