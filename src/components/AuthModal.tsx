import React, { useState } from 'react';
import { X, LogIn, ShieldCheck, Sprout, Factory, ShoppingBag } from 'lucide-react';
import { BUSINESS } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { CustomerRole } from '../types/domain';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    signInWithGoogle,
    authError,
    user,
    needsOnboarding,
    completeOnboarding,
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

  if (!isOpen) return null;

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!displayName.trim() || phone.trim().length < 6) {
      setFormError('Please enter your full name and a valid mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      await completeOnboarding({
        displayName,
        phone,
        role,
        village,
        district,
        address,
        companyName,
        gstNumber,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="relative w-full max-w-lg bg-[#121614] border border-[#d4a948]/30 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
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
          <div className="flex items-center gap-3 mb-5">
            <img
              src={BUSINESS.assets.logo}
              alt="Adarsh Traders official AT logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-contain bg-white p-1 shrink-0"
            />
            <div>
              <h2 className="font-display text-xl text-[#f5efe2] leading-tight">
                {showOnboarding ? 'Complete Your Trading Profile' : 'Sign In to Adarsh Traders'}
              </h2>
              <p className="text-xs text-[#b8b09c] mt-0.5">{BUSINESS.gujaratiName} · {BUSINESS.locationShort}</p>
            </div>
          </div>

          {!showOnboarding ? (
            <div>
              <p className="text-sm text-[#d4cbb8] leading-relaxed mb-6">
                Access your private Farmer selling portal, Mill Owner bulk inquiries, Wholesale Buyer quotations, Visit tracking, and price alerts.
              </p>

              {authError && (
                <div className="mb-4 p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={signInWithGoogle}
                className="gold-button w-full py-3 px-5 rounded-lg font-semibold text-sm flex items-center justify-center gap-2.5 transition-transform active:scale-[0.99] cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Continue with Google Account
              </button>

              <div className="mt-6 pt-5 border-t border-white/10 text-xs text-[#b8b09c] space-y-2">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
                  <span>
                    Verified Google sign-in protects your private inquiries, quotes, orders, and business contact details.
                  </span>
                </div>
                <p className="text-[11px] text-[#8f8774]">
                  Business owners and authorized staff are routed automatically to the Admin Console after signing in.
                </p>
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
