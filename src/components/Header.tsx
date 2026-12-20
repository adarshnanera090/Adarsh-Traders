import { Menu, X, User, Shield, LogOut } from 'lucide-react';
import { useState } from 'react';
import { BUSINESS } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { PageRoute } from '../types/domain';

interface HeaderProps {
  currentPage: PageRoute;
  onNavigate: (page: PageRoute) => void;
}

const PRIMARY_LINKS: { id: PageRoute; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'products', label: 'Products' },
  { id: 'live-market', label: 'Live Market' },
  { id: 'sell', label: 'Sell Produce' },
  { id: 'visit', label: 'Request Visit' },
];

const DRAWER_EXTRA_LINKS: { id: PageRoute; label: string }[] = [
  { id: 'intelligence', label: 'Market Intelligence' },
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact' },
];

export function Header({ currentPage, onNavigate }: HeaderProps) {
  const { user, profile, isOperator, openAuthModal, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateAndClose = (page: PageRoute) => {
    onNavigate(page);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <header className="no-print sticky top-0 z-40 h-16 bg-[#0b0d0c]/95 border-b border-[#d4a948]/20">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          {/* Zone 1: Brand mark + single-line wordmark */}
          <button
            type="button"
            onClick={() => navigateAndClose('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a948] rounded-md"
          >
            <img
              src={BUSINESS.assets.logo}
              alt="Adarsh Traders AT Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-contain bg-white p-0.5 shrink-0"
            />
            <span className="font-display text-base sm:text-lg font-semibold tracking-wide text-[#f5efe2]">
              Adarsh Traders
            </span>
          </button>

          {/* Zone 2: Clean single-line navigation */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#b8b09c]">
            {PRIMARY_LINKS.map((link) => {
              const active = currentPage === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigateAndClose(link.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#ecc86e]' : 'hover:text-[#f5efe2]'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#d4a948]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action + drawer toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigateAndClose(isOperator ? 'admin' : 'portal')}
                className="gold-button px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isOperator ? <Shield className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                <span>{isOperator ? 'Admin Panel' : profile?.displayName?.split(' ')[0] || 'My Portal'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="gold-button px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login / Register
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open full navigation menu"
              className="p-2 rounded-lg text-[#d4cbb8] hover:text-[#f5efe2] hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75">
          <div className="w-full max-w-xs h-full bg-[#121614] border-l border-[#d4a948]/25 flex flex-col">
            <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
              <span className="font-display text-base text-[#ecc86e]">Navigation</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#b8b09c] hover:text-[#f5efe2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-1">
              {[...PRIMARY_LINKS, ...DRAWER_EXTRA_LINKS].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigateAndClose(link.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    currentPage === link.id
                      ? 'bg-[#d4a948]/15 text-[#ecc86e]'
                      : 'text-[#d4cbb8] hover:bg-white/5 hover:text-[#f5efe2]'
                  }`}
                >
                  {link.label}
                </button>
              ))}

              <div className="my-4 border-t border-white/10" />

              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigateAndClose('portal')}
                    className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      currentPage === 'portal'
                        ? 'bg-[#d4a948]/15 text-[#ecc86e]'
                        : 'text-[#d4cbb8] hover:bg-white/5'
                    }`}
                  >
                    Customer Dashboard
                  </button>
                  {isOperator && (
                    <button
                      type="button"
                      onClick={() => navigateAndClose('admin')}
                      className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        currentPage === 'admin'
                          ? 'bg-[#d4a948]/15 text-[#ecc86e]'
                          : 'text-[#d4cbb8] hover:bg-white/5'
                      }`}
                    >
                      Author / Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      setMenuOpen(false);
                      onNavigate('home');
                    }}
                    className="w-full text-left px-4 py-3 rounded-lg text-sm font-medium text-red-300 hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openAuthModal();
                  }}
                  className="gold-button w-full py-3 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Login / Register
                </button>
              )}
            </div>

            <div className="p-5 border-t border-white/10 text-xs text-[#b8b09c] space-y-1">
              <p className="text-[#f5efe2] font-medium">{BUSINESS.gujaratiName}</p>
              <p>{BUSINESS.locationShort}</p>
              <p className="font-mono tabular-nums pt-1">
                {BUSINESS.contacts[0].phone} · {BUSINESS.contacts[1].phone}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
