import { MapPin, Phone, MessageCircle, Play, Film, Building2, ShieldCheck } from 'lucide-react';
import { BUSINESS, buildTelUrl, buildWhatsAppUrl } from '../constants/business';
import { useData } from '../contexts/DataContext';
import { PageRoute } from '../types/domain';
import { BrandCard3D } from '../components/BrandCard3D';

interface AboutContactPageProps {
  mode: 'about' | 'contact';
  onNavigate: (page: PageRoute) => void;
  onReplayIntro: () => void;
  onOpenVeoGuide: () => void;
}

export function AboutContactPage({
  mode,
  onNavigate,
  onReplayIntro,
  onOpenVeoGuide,
}: AboutContactPageProps) {
  const { siteSettings } = useData();

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs text-[#d4a948] font-medium">
            {mode === 'about' ? 'About Our Business' : 'Contact Adarsh Traders'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl text-[#f5efe2]">
            {BUSINESS.name} — {BUSINESS.gujaratiName}
          </h1>
          <p className="text-base text-[#ecc86e] font-medium">{BUSINESS.slogan}</p>
          <p className="text-sm text-[#d4cbb8] leading-relaxed">
            Headquartered at {BUSINESS.locationFull}, Adarsh Traders specializes in wholesale agricultural commodity trading of Gram (Chana / Chickpeas), Cumin (Jeera), Groundnut (Peanuts), Pulses, and seasonal oilseeds & grains.
          </p>
          <p className="text-sm text-[#b8b09c] leading-relaxed">
            We partner directly with farmers for fair farm-gate procurement, with dal and oil mills for bulk trade, and with wholesale buyers across India seeking clean, reliably graded agricultural stock.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('visit')}
              className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Request an On-Site Visit
            </button>
            <button
              type="button"
              onClick={onReplayIntro}
              className="px-4 py-2.5 rounded-lg border border-[#d4a948]/40 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Replay 3D Intro
            </button>
            <button
              type="button"
              onClick={onOpenVeoGuide}
              className="px-4 py-2.5 rounded-lg border border-white/15 text-xs text-[#d4cbb8] hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" />
              Veo MP4 Guide
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          <BrandCard3D />
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-xl p-3 flex items-center justify-center border border-[#d4a948]/40">
              <img
                src={BUSINESS.assets.logo}
                alt="Adarsh Traders Official AT Logo"
                referrerPolicy="no-referrer"
                className="max-h-28 w-auto object-contain"
              />
            </div>
            <div className="bg-[#121614] rounded-xl p-2 flex items-center justify-center border border-[#d4a948]/30">
              <img
                src={BUSINESS.assets.businessCard}
                alt="Adarsh Traders Official Business Card"
                referrerPolicy="no-referrer"
                className="max-h-28 w-auto rounded object-contain"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Authoritative Contact Directory */}
      <section className="grid md:grid-cols-3 gap-6">
        {BUSINESS.contacts.map((contact) => (
          <div
            key={contact.phone}
            className="bg-[#121614] border border-[#d4a948]/25 rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#d4a948]">Direct Trading Desk</p>
              <h2 className="font-display text-xl text-[#f5efe2] mt-1">{contact.name}</h2>
              <p className="font-mono tabular-nums text-lg text-[#ecc86e] mt-1">
                {contact.displayPhone}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <a
                href={buildTelUrl(contact.phone)}
                className="gold-button px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                Call Now
              </a>
              <a
                href={buildWhatsAppUrl(
                  contact.waNumber,
                  `Namaste ${contact.name}, I am reaching out from the Adarsh Traders website.`
                )}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg border border-emerald-500/40 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        ))}

        <div className="bg-[#121614] border border-white/10 rounded-xl p-6 space-y-3">
          <p className="text-xs text-[#d4a948]">Business Location</p>
          <h2 className="font-display text-xl text-[#f5efe2]">Jam Rozivada</h2>
          <p className="text-xs text-[#b8b09c] leading-relaxed">{BUSINESS.locationFull}</p>
          <p className="text-xs text-[#d4cbb8]">{siteSettings.businessHours || 'Mon – Sat · 8:30 AM – 7:30 PM IST'}</p>
          <a
            href={BUSINESS.mapsSearchUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#ecc86e] hover:underline pt-1"
          >
            <MapPin className="w-4 h-4" />
            Open in Google Maps
          </a>
        </div>
      </section>

      {/* Trading Values */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="bg-[#123326]/40 border border-[#d4a948]/25 rounded-xl p-6 flex items-start gap-4">
          <Building2 className="w-6 h-6 text-[#d4a948] shrink-0 mt-1" />
          <div>
            <h3 className="font-display text-lg text-[#f5efe2]">Authoritative Brand Assets</h3>
            <p className="text-xs text-[#d4cbb8] mt-1.5 leading-relaxed">
              This platform uses the original Adarsh Traders AT shield logo and official visiting card directly without altering Gujarati branding or inventing extra phone numbers.
            </p>
          </div>
        </div>
        <div className="bg-[#121614] border border-white/10 rounded-xl p-6 flex items-start gap-4">
          <ShieldCheck className="w-6 h-6 text-[#d4a948] shrink-0 mt-1" />
          <div>
            <h3 className="font-display text-lg text-[#f5efe2]">Transparent Procurement Process</h3>
            <p className="text-xs text-[#b8b09c] mt-1.5 leading-relaxed">
              Online valuations act as clear estimates before physical weighment, quality/moisture inspection, and confirmed written quotations.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
