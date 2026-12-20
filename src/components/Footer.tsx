import { Phone, MessageCircle, MapPin, Play, Film } from 'lucide-react';
import { BUSINESS, buildTelUrl, buildWhatsAppUrl } from '../constants/business';
import { PageRoute } from '../types/domain';

interface FooterProps {
  onNavigate: (page: PageRoute) => void;
  onReplayIntro: () => void;
  onOpenVeoGuide: () => void;
}

export function Footer({ onNavigate, onReplayIntro, onOpenVeoGuide }: FooterProps) {
  const go = (page: PageRoute) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="no-print bg-[#080a09] border-t border-[#d4a948]/20 text-[#b8b09c]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={BUSINESS.assets.logo}
                alt="Adarsh Traders Official Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-contain bg-white p-1"
              />
              <div>
                <p className="font-display text-lg text-[#f5efe2] font-semibold">
                  {BUSINESS.name}
                </p>
                <p className="text-xs text-[#d4a948]">{BUSINESS.gujaratiName}</p>
              </div>
            </div>
            <p className="text-sm text-[#d4cbb8] font-medium">{BUSINESS.slogan}</p>
            <p className="text-xs leading-relaxed">
              {BUSINESS.commoditiesLine}. Direct procurement from farmers and mills with reliable wholesale supply across Gujarat and India.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onReplayIntro}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d4a948]/35 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Replay Intro
              </button>
              <button
                type="button"
                onClick={onOpenVeoGuide}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-xs text-[#d4cbb8] hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                Veo Video Guide
              </button>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm text-[#f5efe2] tracking-wider mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm">
              {[
                ['home', 'Home'],
                ['products', 'Commodities & Products'],
                ['live-market', 'Live Market Rates'],
                ['intelligence', 'Market Intelligence'],
                ['about', 'About Adarsh Traders'],
                ['contact', 'Contact'],
              ].map(([id, label]) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go(id as PageRoute)}
                    className="hover:text-[#ecc86e] transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm text-[#f5efe2] tracking-wider mb-4">Trading Portals</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => go('sell')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Farmer — Sell Your Produce
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('sell')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Mill Owner — Bulk Selling
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('visit')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Request a Site Visit
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('products')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Wholesale Buyer Quotes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('portal')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Customer Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('admin')} className="hover:text-[#ecc86e] transition-colors cursor-pointer">
                  Author / Admin Panel
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm text-[#f5efe2] tracking-wider mb-4">Official Contacts</h3>
            {BUSINESS.contacts.map((contact) => (
              <div key={contact.phone} className="pb-2.5 border-b border-white/10 last:border-0">
                <p className="text-sm text-[#f5efe2] font-medium">{contact.name}</p>
                <div className="flex items-center gap-3 mt-1">
                  <a
                    href={buildTelUrl(contact.phone)}
                    className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#ecc86e] hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {contact.displayPhone}
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      contact.waNumber,
                      `Namaste ${contact.name}, I would like to inquire about agricultural commodities with Adarsh Traders.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                </div>
              </div>
            ))}
            <a
              href={BUSINESS.mapsSearchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-start gap-2 text-xs text-[#d4cbb8] hover:text-[#ecc86e] pt-1"
            >
              <MapPin className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
              <span>{BUSINESS.locationFull}</span>
            </a>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8f8774]">
          <p>© {new Date().getFullYear()} {BUSINESS.name}. All rights reserved.</p>
          <p>Jam Rozivada · Bhanvad · Devbhumi Dwarka · Gujarat</p>
        </div>
      </div>
    </footer>
  );
}
