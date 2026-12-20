import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Search, MessageCircle, X, CheckCircle2, ArrowRight, Phone } from 'lucide-react';
import { BUSINESS, QUANTITY_UNITS, buildTelUrl, buildWhatsAppUrl } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CommodityCategory, PageRoute, Product, QuantityUnit } from '../types/domain';
import {
  calculateEstimatedValue,
  formatINR,
  formatNumberIN,
  formatSourceLabel,
  makeSafeId,
  ratePerKgFromQuintal,
} from '../utils/calculations';

interface ProductsPageProps {
  onNavigate: (page: PageRoute) => void;
}

const CATEGORY_TABS: { id: 'all' | CommodityCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'gram', label: 'Gram / Chana' },
  { id: 'cumin', label: 'Cumin / Jeera' },
  { id: 'groundnut', label: 'Groundnut' },
  { id: 'pulses', label: 'Pulses' },
  { id: 'other', label: 'Other Seeds' },
];

export function ProductsPage({ onNavigate }: ProductsPageProps) {
  const { products, usingSampleProducts } = useData();
  const { user, profile, openAuthModal } = useAuth();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | CommodityCategory>('all');
  const [sortBy, setSortBy] = useState<'name' | 'rate_asc' | 'rate_desc'>('name');
  const [selected, setSelected] = useState<Product | null>(null);

  // Quotation form state inside product detail drawer
  const [qty, setQty] = useState('50');
  const [unit, setUnit] = useState<QuantityUnit>('quintal');
  const [deliveryLocation, setDeliveryLocation] = useState(profile?.district || '');
  const [buyerPhone, setBuyerPhone] = useState(profile?.phone || '');
  const [companyName, setCompanyName] = useState(profile?.companyName || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => (category === 'all' ? true : p.category === category))
      .filter((p) =>
        q
          ? `${p.name} ${p.gujaratiName || ''} ${p.variety} ${p.grade}`
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => {
        if (sortBy === 'rate_asc') return a.indicativeRatePerQuintal - b.indicativeRatePerQuintal;
        if (sortBy === 'rate_desc') return b.indicativeRatePerQuintal - a.indicativeRatePerQuintal;
        return a.name.localeCompare(b.name);
      });
  }, [products, category, search, sortBy]);

  const openProduct = (p: Product) => {
    setSelected(p);
    setQty(String(p.minBulkQuintals || 25));
    setUnit('quintal');
    setDeliveryLocation(profile?.district || '');
    setBuyerPhone(profile?.phone || '');
    setCompanyName(profile?.companyName || '');
    setNotes('');
    setSubmittedId(null);
    setErrorMsg(null);
  };

  const quoteCalc = selected
    ? calculateEstimatedValue(Number(qty) || 0, unit, selected.indicativeRatePerQuintal)
    : { quantityInQuintals: 0, estimatedValue: 0 };

  const submitBuyerQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!user) {
      openAuthModal();
      return;
    }
    if (quoteCalc.quantityInQuintals <= 0 || buyerPhone.trim().length < 6) {
      setErrorMsg('Enter a valid quantity and contact phone number.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const id = makeSafeId('BYQ');
    try {
      await setDoc(doc(db, 'inquiries', id), {
        id,
        ownerId: user.uid,
        inquiryType: 'buyer_quote',
        status: 'pending',
        contactName: (profile?.displayName || user.displayName || 'Wholesale Buyer').slice(0, 120),
        phone: buyerPhone.trim().slice(0, 25),
        companyName: companyName.trim().slice(0, 160),
        village: '',
        district: deliveryLocation.trim().slice(0, 120),
        address: deliveryLocation.trim().slice(0, 400),
        items: [
          {
            commodity: selected.name,
            variety: selected.variety,
            grade: selected.grade,
            quantity: Number(qty) || 0,
            unit,
            quantityInQuintals: quoteCalc.quantityInQuintals,
            pricingMode: 'auto_market',
            ratePerQuintal: selected.indicativeRatePerQuintal,
            rateSource: formatSourceLabel(selected.rateSource),
            estimatedValue: quoteCalc.estimatedValue,
          },
        ],
        totalEstimatedValue: quoteCalc.estimatedValue,
        notes: notes.trim().slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeSafeId('NTF');
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId: user.uid,
        title: 'Quotation Request Submitted',
        message: `Ref ${id}: ${selected.name} (${formatNumberIN(quoteCalc.quantityInQuintals, 2)} Qtl). Our team will issue a formal quote shortly.`,
        category: 'inquiry',
        read: false,
        createdAt: serverTimestamp(),
      });

      setSubmittedId(id);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `inquiries/${id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
        <div>
          <p className="text-xs text-[#d4a948] font-medium mb-2">Wholesale Commodity Catalog</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
            Graded Agricultural Products
          </h1>
          <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
            Every seed will be available. Browse indicative bulk rates, inspect variety and moisture specifications, or submit a formal wholesale buyer quotation request.
          </p>
        </div>
        {usingSampleProducts && (
          <p className="text-xs text-[#d4cbb8] border border-[#d4a948]/30 bg-[#181d1a] rounded-lg px-3 py-2 self-start">
            Showing baseline catalog · Admin can customize in Admin Panel
          </p>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-8 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                category === tab.id
                  ? 'bg-[#d4a948] text-[#0b0d0c]'
                  : 'bg-[#121614] text-[#b8b09c] border border-white/10 hover:text-[#f5efe2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#8f8774] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search commodity, variety..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'rate_asc' | 'rate_desc')}
            className="px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="name">Sort: Name</option>
            <option value="rate_asc">Rate: Low to High</option>
            <option value="rate_desc">Rate: High to Low</option>
          </select>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center bg-[#121614] border border-white/10 rounded-xl">
          <p className="text-sm text-[#b8b09c]">No commodities matched your search criteria.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => (
            <article
              key={product.id}
              className="bg-[#121614] border border-white/10 hover:border-[#d4a948]/40 rounded-xl overflow-hidden flex flex-col transition-colors"
            >
              <div className="aspect-[4/3] bg-[#181d1a] overflow-hidden">
                <img
                  src={product.imageUrl || BUSINESS.assets.chana}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#b8b09c] mb-1.5">
                  <span>
                    {product.gujaratiName || product.category} · {product.availability.replace('_', ' ')}
                  </span>
                  <span className="font-mono tabular-nums">Min {product.minBulkQuintals || 10} Qtl</span>
                </div>
                <h2 className="font-display text-xl text-[#f5efe2] font-semibold">
                  {product.name}
                </h2>
                <p className="text-xs text-[#ecc86e] mt-1">
                  {product.variety} · {product.grade}
                </p>
                <p className="text-xs text-[#b8b09c] mt-3 leading-relaxed flex-1">
                  {product.qualityDetails || product.description}
                </p>

                <div className="mt-5 pt-4 border-t border-white/10 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-[#8f8774]">
                      Indicative Rate ({formatSourceLabel(product.rateSource)})
                    </p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#f5efe2]">
                      {formatINR(product.indicativeRatePerQuintal)}
                      <span className="text-xs font-normal text-[#8f8774]"> / Qtl</span>
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-[#b8b09c]">
                      ₹{ratePerKgFromQuintal(product.indicativeRatePerQuintal)} / Kg
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openProduct(product)}
                    className="gold-button flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Request Quotation
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      BUSINESS.contacts[0].waNumber,
                      `Namaste Adarsh Traders, I want a wholesale quote for ${product.name} (${product.variety}).`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Contact via WhatsApp about ${product.name}`}
                    className="p-2.5 rounded-lg border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Product Detail & Wholesale Quotation Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="relative w-full max-w-2xl bg-[#121614] border border-[#d4a948]/35 rounded-xl overflow-hidden max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Close product modal"
              className="absolute top-4 right-4 z-10 p-2 rounded-lg bg-black/60 text-[#f5efe2] hover:bg-black cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid sm:grid-cols-12">
              <div className="sm:col-span-5 bg-[#181d1a] flex flex-col">
                <img
                  src={selected.imageUrl || BUSINESS.assets.chana}
                  alt={selected.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-48 sm:h-56 object-cover"
                />
                <div className="p-5 space-y-2 text-xs text-[#b8b09c]">
                  <p className="text-[#ecc86e] font-medium">{selected.gujaratiName}</p>
                  <p>Origin: {selected.origin || 'Gujarat, India'}</p>
                  <p>Moisture: {selected.moistureSpec || 'On inspection'}</p>
                  <p>Grade: {selected.grade}</p>
                  <p>Min Bulk Lot: {selected.minBulkQuintals || 10} Quintals</p>
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <a
                      href={buildTelUrl(BUSINESS.contacts[0].phone)}
                      className="flex items-center gap-1.5 text-[#f5efe2] hover:text-[#ecc86e]"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call {BUSINESS.contacts[0].name}: {BUSINESS.contacts[0].phone}
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        BUSINESS.contacts[0].waNumber,
                        `Namaste Adarsh Traders, please quote for ${selected.name} (${selected.variety}), qty ${qty} ${unit}.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp Inquiry
                    </a>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-7 p-6">
                <h2 className="font-display text-2xl text-[#f5efe2]">{selected.name}</h2>
                <p className="text-xs text-[#b8b09c] mt-1">{selected.variety}</p>

                {submittedId ? (
                  <div className="mt-6 p-5 rounded-xl bg-emerald-950/40 border border-emerald-500/35 space-y-3">
                    <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                    <h3 className="text-base font-semibold text-[#f5efe2]">
                      Wholesale Quotation Request Received
                    </h3>
                    <p className="text-xs text-[#d4cbb8]">
                      Reference ID: <span className="font-mono text-[#ecc86e]">{submittedId}</span>
                    </p>
                    <p className="text-xs text-[#b8b09c]">
                      Indicative estimate is not a final offer. Adarsh Traders will issue your negotiated quotation inside your Customer Portal.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        onNavigate('portal');
                      }}
                      className="gold-button px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Track in My Portal
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <form onSubmit={submitBuyerQuote} className="mt-5 space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Quantity *</label>
                        <input
                          required
                          type="number"
                          min="0.1"
                          step="any"
                          value={qty}
                          onChange={(e) => setQty(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Unit</label>
                        <select
                          value={unit}
                          onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                          className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        >
                          {QUANTITY_UNITS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[#181d1a] border border-[#d4a948]/25 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#b8b09c]">Quantity in Quintals</span>
                        <span className="font-mono tabular-nums text-[#f5efe2]">
                          {formatNumberIN(quoteCalc.quantityInQuintals, 2)} Qtl
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#b8b09c]">Indicative Rate / Qtl</span>
                        <span className="font-mono tabular-nums text-[#f5efe2]">
                          {formatINR(selected.indicativeRatePerQuintal)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-white/10 font-semibold">
                        <span className="text-[#ecc86e]">Estimated Gross Value</span>
                        <span className="font-mono tabular-nums text-[#ecc86e]">
                          {formatINR(quoteCalc.estimatedValue)}
                        </span>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Company / Firm</label>
                        <input
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Optional"
                          className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Mobile Number *</label>
                        <input
                          required
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="10-digit mobile"
                          className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-[#b8b09c] mb-1">Delivery Location</label>
                      <input
                        value={deliveryLocation}
                        onChange={(e) => setDeliveryLocation(e.target.value)}
                        placeholder="City, District, State"
                        className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#b8b09c] mb-1">Additional Details</label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Packaging preference, target dispatch date..."
                        className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                      />
                    </div>

                    {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="gold-button w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {user
                        ? submitting
                          ? 'Submitting Request...'
                          : 'Submit Wholesale Quote Request'
                        : 'Sign In to Request Official Quote'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
