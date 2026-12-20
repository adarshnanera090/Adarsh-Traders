import {
  ArrowRight,
  Phone,
  MessageCircle,
  TrendingUp,
  TrendingDown,
  Sprout,
  Factory,
  ShoppingBag,
  MapPin,
  ShieldCheck,
  Scale,
  Play,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { BUSINESS, buildTelUrl, buildWhatsAppUrl } from '../constants/business';
import { useData } from '../contexts/DataContext';
import { SAMPLE_PRICE_TREND } from '../data/seedData';
import { PageRoute } from '../types/domain';
import { formatINR, formatSourceLabel } from '../utils/calculations';
import { BrandCard3D } from '../components/BrandCard3D';

interface HomePageProps {
  onNavigate: (page: PageRoute) => void;
  onReplayIntro: () => void;
}

export function HomePage({ onNavigate, onReplayIntro }: HomePageProps) {
  const { products, marketRates, siteSettings, usingSampleRates } = useData();
  const featuredProducts = products.slice(0, 4);

  const go = (page: PageRoute) => {
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-[#0b0d0c] text-[#f5efe2]">
      {siteSettings.announcementBanner && (
        <div className="bg-[#123326] border-b border-[#d4a948]/25 text-center px-4 py-2 text-xs text-[#f5efe2]">
          {siteSettings.announcementBanner}
        </div>
      )}

      {/* Hero Section */}
      <section className="relative min-h-[600px] lg:min-h-[660px] flex items-center overflow-hidden border-b border-[#d4a948]/20">
        <img
          src={BUSINESS.assets.heroHarvest}
          alt="Golden agricultural fields in Saurashtra Gujarat at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0b0d0c] via-[#0b0d0c]/88 to-[#0b0d0c]/45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0b0d0c] via-transparent to-[#0b0d0c]/55"
        />

        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="flex items-center gap-3 text-xs text-[#ecc86e] tracking-[0.16em]">
                <span>{BUSINESS.gujaratiName}</span>
                <span aria-hidden="true">·</span>
                <span>Jam Rozivada, Bhanvad, Devbhumi Dwarka</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.12] tracking-wide text-[#f5efe2]">
                Agricultural Commodity Trading Built on Trust.
              </h1>

              <p className="text-lg sm:text-xl text-[#ecc86e] font-medium tracking-wide">
                {BUSINESS.slogan}
              </p>

              <p className="text-base text-[#d4cbb8] max-w-2xl leading-relaxed">
                {BUSINESS.commoditiesLine}. Direct procurement from farmers and dal/oil mills paired with transparent wholesale quotations across Gujarat and India.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => go('sell')}
                  className="gold-button px-6 py-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  Sell Your Produce
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => go('products')}
                  className="px-6 py-3.5 rounded-lg text-sm font-medium border border-[#d4a948]/40 text-[#f5efe2] hover:bg-[#d4a948]/10 transition-colors cursor-pointer"
                >
                  Browse Commodities
                </button>
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="px-4 py-3.5 text-sm font-medium text-[#b8b09c] hover:text-[#ecc86e] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Replay 3D Intro
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center lg:items-end">
              <div className="bg-white rounded-xl p-4 shadow-[0_24px_80px_rgba(0,0,0,0.65)] border border-[#d4a948]/50 max-w-xs w-full">
                <img
                  src={BUSINESS.assets.logo}
                  alt="Adarsh Traders Official AT Shield Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-contain"
                />
              </div>
              <div className="mt-4 text-center lg:text-right text-xs text-[#d4cbb8] space-y-1">
                <p className="font-mono tabular-nums">
                  {BUSINESS.contacts[0].name}: {BUSINESS.contacts[0].displayPhone}
                </p>
                <p className="font-mono tabular-nums">
                  {BUSINESS.contacts[1].name}: {BUSINESS.contacts[1].displayPhone}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Market Rate Ticker Strip (explicitly labeled) */}
      <section className="bg-[#121614] border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <span className="text-xs font-medium text-[#ecc86e]">
              Mandi Reference Rates · Per Quintal (100 Kg)
            </span>
            <span className="text-[11px] text-[#b8b09c]">
              {usingSampleRates
                ? 'Source: Reference Sample Data (not live feed)'
                : `Source: ${formatSourceLabel(marketRates[0]?.sourceType)}`}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {marketRates.slice(0, 4).map((rate) => {
              const delta = rate.previousRate ? rate.modalRate - rate.previousRate : 0;
              const up = delta >= 0;
              return (
                <button
                  key={rate.id}
                  type="button"
                  onClick={() => go('live-market')}
                  className="text-left py-2 px-3 rounded-lg bg-[#181d1a] border border-white/10 hover:border-[#d4a948]/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#b8b09c] truncate">{rate.commodity}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums ${
                        up ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {delta >= 0 ? `+${delta}` : delta}
                    </span>
                  </div>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#f5efe2] mt-1">
                    {formatINR(rate.modalRate)}
                  </p>
                  <p className="text-[11px] text-[#8f8774] truncate">{rate.market}</p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive 3D Original Business Card Showcase */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20 border-b border-white/10">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs text-[#d4a948] font-medium">Official Business Identity</p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
              Rooted in Devbhumi Dwarka, Serving All India.
            </h2>
            <p className="text-sm sm:text-base text-[#b8b09c] leading-relaxed">
              Adarsh Traders operates directly from Jam Rozivada in Taluka Bhanvad, District Devbhumi Dwarka — the heart of Saurashtra’s groundnut, gram, cumin, and pulses harvest belt. Every lot is inspected personally for weight, moisture, and grade before settlement.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              {BUSINESS.contacts.map((c) => (
                <div key={c.phone} className="p-4 rounded-xl bg-[#121614] border border-[#d4a948]/25">
                  <p className="text-sm font-semibold text-[#f5efe2]">{c.name}</p>
                  <p className="font-mono tabular-nums text-sm text-[#ecc86e] mt-1">{c.displayPhone}</p>
                  <div className="flex items-center gap-3 mt-3">
                    <a
                      href={buildTelUrl(c.phone)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#f5efe2] hover:text-[#ecc86e]"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        c.waNumber,
                        `Namaste ${c.name}, contacting you from the Adarsh Traders website.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <a
              href={BUSINESS.mapsSearchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-xs text-[#d4cbb8] hover:text-[#ecc86e] pt-1"
            >
              <MapPin className="w-4 h-4 text-[#d4a948]" />
              {BUSINESS.locationFull}
            </a>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <BrandCard3D />
            <div className="flex items-center justify-between text-xs text-[#8f8774] px-1">
              <span>Original Visiting Card · Interactive 3D Pedestal</span>
              <button
                type="button"
                onClick={() => go('about')}
                className="text-[#d4a948] hover:underline cursor-pointer"
              >
                About Our Business
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Our Commodities Section */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-xs text-[#d4a948] font-medium mb-2">Our Commodities</p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
              Wholesale Agricultural Produce
            </h2>
          </div>
          <button
            type="button"
            onClick={() => go('products')}
            className="text-sm text-[#ecc86e] hover:underline inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            View All Products
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredProducts.map((product) => (
            <div
              key={product.id}
              onClick={() => go('products')}
              className="group bg-[#121614] border border-white/10 hover:border-[#d4a948]/45 rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#181d1a]">
                <img
                  src={product.imageUrl || BUSINESS.assets.chana}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <div className="text-[11px] text-[#b8b09c] mb-1">
                  {product.gujaratiName} · {product.grade}
                </div>
                <h3 className="font-display text-lg text-[#f5efe2] font-semibold">
                  {product.name}
                </h3>
                <p className="text-xs text-[#8f8774] mt-1 line-clamp-2 flex-1">
                  {product.variety} — {product.qualityDetails}
                </p>
                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-[#8f8774]">Indicative / Qtl</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#ecc86e]">
                      {formatINR(product.indicativeRatePerQuintal)}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#d4a948] group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Buy and Sell With Us — Three Dedicated Portals */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20 border-b border-white/10">
        <div className="max-w-2xl mb-12">
          <p className="text-xs text-[#d4a948] font-medium mb-2">Buy and Sell With Us</p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
            Dedicated Portals for Every Trading Partner
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-[#121614] border border-white/10 rounded-xl p-7 flex flex-col">
            <Sprout className="w-7 h-7 text-[#d4a948] mb-5" />
            <h3 className="font-display text-xl text-[#f5efe2]">Farmer Portal</h3>
            <p className="text-sm text-[#b8b09c] mt-2 leading-relaxed flex-1">
              Submit your harvested gram, cumin, groundnut, or pulses. Calculate estimated value automatically from mandi reference rates or enter your expected price per quintal.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => go('sell')}
                className="gold-button px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Sell Produce
              </button>
              <button
                type="button"
                onClick={() => go('visit')}
                className="px-4 py-2.5 rounded-lg border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
              >
                Request Visit
              </button>
            </div>
          </div>

          <div className="bg-[#121614] border border-white/10 rounded-xl p-7 flex flex-col">
            <Factory className="w-7 h-7 text-[#d4a948] mb-5" />
            <h3 className="font-display text-xl text-[#f5efe2]">Mill Owner Portal</h3>
            <p className="text-sm text-[#b8b09c] mt-2 leading-relaxed flex-1">
              Offer bulk lots across multiple commodities in a single submission with automatic per-product and combined valuations, packaging specs, and pickup scheduling.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => go('sell')}
                className="gold-button px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Bulk Selling
              </button>
              <button
                type="button"
                onClick={() => go('visit')}
                className="px-4 py-2.5 rounded-lg border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
              >
                Schedule Inspection
              </button>
            </div>
          </div>

          <div className="bg-[#121614] border border-white/10 rounded-xl p-7 flex flex-col">
            <ShoppingBag className="w-7 h-7 text-[#d4a948] mb-5" />
            <h3 className="font-display text-xl text-[#f5efe2]">Wholesale Buyers</h3>
            <p className="text-sm text-[#b8b09c] mt-2 leading-relaxed flex-1">
              Browse graded commodities, request negotiated bulk quotations, download official PDF quotes, and confirm purchase orders directly with Adarsh Traders.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => go('products')}
                className="gold-button px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Request Quotation
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Market Trends Preview & Trust Pillars */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 bg-[#121614] border border-white/10 rounded-xl p-6 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="font-display text-2xl text-[#f5efe2]">Commodity Rate Trend</h2>
                <p className="text-xs text-[#b8b09c] mt-1">
                  Sample reference trend · Gram & Groundnut (INR per Quintal)
                </p>
              </div>
              <button
                type="button"
                onClick={() => go('intelligence')}
                className="text-xs text-[#ecc86e] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Open Market Intelligence
              </button>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={SAMPLE_PRICE_TREND}>
                  <defs>
                    <linearGradient id="chanaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d4a948" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#d4a948" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gnutGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="day" stroke="#8f8774" fontSize={12} tickLine={false} />
                  <YAxis stroke="#8f8774" fontSize={12} tickLine={false} domain={['dataMin - 150', 'dataMax + 150']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121614',
                      border: '1px solid rgba(212,169,72,0.35)',
                      borderRadius: '8px',
                      color: '#f5efe2',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="groundnut" name="Groundnut (₹/Qtl)" stroke="#34d399" fill="url(#gnutGrad)" strokeWidth={2} />
                  <Area type="monotone" dataKey="chana" name="Gram / Chana (₹/Qtl)" stroke="#d4a948" fill="url(#chanaGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#123326]/45 border border-[#d4a948]/25 rounded-xl p-7 flex flex-col justify-between">
            <div className="space-y-5">
              <p className="text-xs text-[#ecc86e] font-medium">Why Trade With Us</p>
              <h2 className="font-display text-2xl sm:text-3xl text-[#f5efe2]">
                Direct Inspection. Clear Quotations. Honest Weight.
              </h2>
              <div className="space-y-4 pt-2">
                <div className="flex items-start gap-3">
                  <Scale className="w-5 h-5 text-[#d4a948] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-[#f5efe2]">Accurate Unit Conversion</p>
                    <p className="text-xs text-[#d4cbb8] mt-0.5">
                      Transparent calculation across Kilograms, Quintals (100 Kg), and Metric Tons (10 Qtl).
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#d4a948] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-[#f5efe2]">On-Site Farm & Mill Visits</p>
                    <p className="text-xs text-[#d4cbb8] mt-0.5">
                      Request Adarsh Traders directly to inspect grade, verify weighment, and negotiate on the spot.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-white/10 flex flex-wrap gap-3">
              <a
                href={buildWhatsAppUrl(
                  BUSINESS.contacts[0].waNumber,
                  'Namaste Adarsh Traders, I want to discuss buying or selling agricultural commodities.'
                )}
                target="_blank"
                rel="noreferrer"
                className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Chat on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => go('contact')}
                className="px-5 py-2.5 rounded-lg border border-white/20 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
              >
                Contact Details
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
