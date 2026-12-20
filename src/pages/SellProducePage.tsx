import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Sprout,
  Factory,
  Plus,
  Trash2,
  CheckCircle2,
  Upload,
  MessageCircle,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  BUSINESS,
  COMMODITY_OPTIONS,
  QUALITY_GRADES,
  QUANTITY_UNITS,
  buildWhatsAppUrl,
} from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { InquiryItem, PageRoute, QuantityUnit } from '../types/domain';
import {
  calculateCombinedInquiryTotal,
  calculateEstimatedValue,
  formatINR,
  formatNumberIN,
  formatSourceLabel,
  makeSafeId,
} from '../utils/calculations';

interface DraftCommodityRow {
  rowId: string;
  commodity: string;
  variety: string;
  grade: string;
  quantity: string;
  unit: QuantityUnit;
  pricingMode: 'auto_market' | 'manual';
  manualRate: string;
}

function makeRow(): DraftCommodityRow {
  return {
    rowId: makeSafeId('ROW'),
    commodity: COMMODITY_OPTIONS[0].value,
    variety: '',
    grade: QUALITY_GRADES[0],
    quantity: '25',
    unit: 'quintal',
    pricingMode: 'auto_market',
    manualRate: '5800',
  };
}

export function SellProducePage({ onNavigate }: { onNavigate: (page: PageRoute) => void }) {
  const { user, profile, openAuthModal } = useAuth();
  const { findLatestRateForCommodity } = useData();

  const [mode, setMode] = useState<'farmer_sell' | 'mill_bulk'>(
    profile?.role === 'mill_owner' ? 'mill_bulk' : 'farmer_sell'
  );

  // Common seller details
  const [contactName, setContactName] = useState(profile?.displayName || '');
  const [companyName, setCompanyName] = useState(profile?.companyName || '');
  const [gstNumber, setGstNumber] = useState(profile?.gstNumber || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [village, setVillage] = useState(profile?.village || '');
  const [district, setDistrict] = useState(profile?.district || 'Devbhumi Dwarka');
  const [address, setAddress] = useState(profile?.address || '');
  const [harvestDate, setHarvestDate] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [packagingDetails, setPackagingDetails] = useState('50 Kg Jute / PP Bags');
  const [notes, setNotes] = useState('');

  // Multi-commodity rows (Farmer uses 1 row cleanly; Mill Owner can add up to 10)
  const [rows, setRows] = useState<DraftCommodityRow[]>([makeRow()]);
  const [photoNames, setPhotoNames] = useState<string[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ id: string; total: number; summary: string } | null>(
    null
  );

  const visibleRows = mode === 'farmer_sell' ? rows.slice(0, 1) : rows;

  const computedItems: InquiryItem[] = visibleRows.map((row) => {
    const matched = findLatestRateForCommodity(row.commodity);
    const autoRate = matched?.modalRate || 0;
    const activeRate =
      row.pricingMode === 'auto_market'
        ? autoRate
        : Math.max(0, Number(row.manualRate) || 0);
    const rateSource =
      row.pricingMode === 'auto_market'
        ? matched
          ? `${matched.market} (${formatSourceLabel(matched.sourceType)})`
          : 'No feed match — enter manual rate'
        : 'Seller Expected Manual Rate';

    const { quantityInQuintals, estimatedValue } = calculateEstimatedValue(
      Number(row.quantity) || 0,
      row.unit,
      activeRate
    );

    return {
      commodity: row.commodity,
      variety: row.variety.trim() || 'Standard',
      grade: row.grade,
      quantity: Number(row.quantity) || 0,
      unit: row.unit,
      quantityInQuintals,
      pricingMode: row.pricingMode,
      ratePerQuintal: activeRate,
      rateSource,
      estimatedValue,
    };
  });

  const combinedTotal = calculateCombinedInquiryTotal(computedItems);

  const updateRow = (rowId: string, patch: Partial<DraftCommodityRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    if (rows.length >= 10) return;
    setRows((prev) => [...prev, makeRow()]);
  };

  const removeRow = (rowId: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 8);
    setPhotoNames(files.map((f) => f.name.slice(0, 80)));
    setPhotoPreviews((prev) => {
      prev.forEach((u) => URL.revokeObjectURL(u));
      return files.map((f) => URL.createObjectURL(f));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setErrorMsg(null);

    if (!contactName.trim() || phone.trim().length < 6) {
      setErrorMsg('Please enter your name and a valid mobile number.');
      return;
    }
    if (computedItems.some((item) => item.quantityInQuintals <= 0)) {
      setErrorMsg('Every commodity row must have a quantity greater than 0.');
      return;
    }

    setSubmitting(true);
    const id = makeSafeId(mode === 'farmer_sell' ? 'FRM' : 'MIL');
    try {
      await setDoc(doc(db, 'inquiries', id), {
        id,
        ownerId: user.uid,
        inquiryType: mode,
        status: 'pending',
        contactName: contactName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 25),
        companyName: (mode === 'mill_bulk' ? companyName : '').trim().slice(0, 160),
        gstNumber: (mode === 'mill_bulk' ? gstNumber : '').trim().slice(0, 30),
        village: village.trim().slice(0, 120),
        district: district.trim().slice(0, 120),
        address: address.trim().slice(0, 400),
        items: computedItems,
        totalEstimatedValue: combinedTotal,
        harvestDate: harvestDate.slice(0, 30),
        preferredDate: preferredDate.slice(0, 30),
        packagingDetails: packagingDetails.trim().slice(0, 250),
        notes: notes.trim().slice(0, 1000),
        photoNames: photoNames.slice(0, 8),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const summary = computedItems
        .map((i) => `${i.commodity} (${formatNumberIN(i.quantityInQuintals, 2)} Qtl)`)
        .join(', ');

      const notifId = makeSafeId('NTF');
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId: user.uid,
        title: mode === 'farmer_sell' ? 'Farmer Selling Inquiry Received' : 'Mill Bulk Inquiry Received',
        message: `Inquiry ${id}: ${summary}. Estimated value ${formatINR(combinedTotal)} (pending inspection).`,
        category: 'inquiry',
        read: false,
        createdAt: serverTimestamp(),
      });

      setSubmitted({ id, total: combinedTotal, summary });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `inquiries/${id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-[#121614] border border-[#d4a948]/40 rounded-xl p-8 space-y-5 text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <h1 className="font-display text-3xl text-[#f5efe2]">Inquiry Submitted Successfully</h1>
          <p className="text-sm text-[#d4cbb8]">
            Inquiry ID: <span className="font-mono text-[#ecc86e] font-semibold">{submitted.id}</span>
          </p>
          <div className="p-4 rounded-lg bg-[#0b0d0c] border border-white/10 text-xs text-left space-y-1.5">
            <p className="text-[#b8b09c]">Commodities: <span className="text-[#f5efe2]">{submitted.summary}</span></p>
            <p className="text-[#b8b09c]">
              Combined Estimated Value:{' '}
              <span className="font-mono tabular-nums text-[#ecc86e] font-semibold">
                {formatINR(submitted.total)}
              </span>
            </p>
            <p className="text-[#8f8774] pt-1">
              Note: This estimate is not a guaranteed purchase offer. Final price depends on actual weighment, quality inspection, and approved quotation.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('portal')}
              className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Track in Customer Portal
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <a
              href={buildWhatsAppUrl(
                BUSINESS.contacts[0].waNumber,
                `Namaste Adarsh Traders, I submitted inquiry ${submitted.id} for ${submitted.summary}. Estimated value: ${formatINR(submitted.total)}.`
              )}
              target="_blank"
              rel="noreferrer"
              className="px-5 py-2.5 rounded-lg border border-emerald-500/40 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setRows([makeRow()]);
              }}
              className="px-5 py-2.5 rounded-lg border border-white/15 text-xs text-[#d4cbb8] hover:bg-white/5 cursor-pointer"
            >
              Submit Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#d4a948] font-medium mb-2">Direct Procurement Portal</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
            {mode === 'farmer_sell' ? 'Sell Your Produce — Farmer' : 'Bulk Selling — Mill Owner'}
          </h1>
          <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
            Choose automatic market rate calculation or enter your expected price per quintal. All unit conversions (Kg, Quintal, Metric Ton) update instantly.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121614] border border-white/10 self-start">
          <button
            type="button"
            onClick={() => setMode('farmer_sell')}
            className={`px-4 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'farmer_sell' ? 'bg-[#d4a948] text-[#0b0d0c]' : 'text-[#b8b09c] hover:text-[#f5efe2]'
            }`}
          >
            <Sprout className="w-3.5 h-3.5" />
            Farmer
          </button>
          <button
            type="button"
            onClick={() => setMode('mill_bulk')}
            className={`px-4 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'mill_bulk' ? 'bg-[#d4a948] text-[#0b0d0c]' : 'text-[#b8b09c] hover:text-[#f5efe2]'
            }`}
          >
            <Factory className="w-3.5 h-3.5" />
            Mill Owner
          </button>
        </div>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-[#123326]/45 border border-[#d4a948]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="text-[#f5efe2]">
            Sign in with Google before submitting so your inquiry ID is saved privately and tracked inside your dashboard.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="gold-button px-4 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
          >
            Sign In Now
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Seller Details */}
          <section className="bg-[#121614] border border-white/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg text-[#f5efe2]">
              {mode === 'farmer_sell' ? '01. Farmer Details' : '01. Mill & Business Details'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {mode === 'mill_bulk' && (
                <>
                  <div>
                    <label className="block text-xs text-[#b8b09c] mb-1">Mill / Company Name *</label>
                    <input
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. Shree Patel Oil & Dal Mill"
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
                </>
              )}
              <div>
                <label className="block text-xs text-[#b8b09c] mb-1">
                  {mode === 'farmer_sell' ? 'Farmer Name *' : 'Owner / Contact Name *'}
                </label>
                <input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full name"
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
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm font-mono text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                />
              </div>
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
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#b8b09c] mb-1">Full Pickup Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Farm location, highway landmark, or mill yard address"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                />
              </div>
            </div>
          </section>

          {/* Commodities List */}
          <section className="bg-[#121614] border border-white/10 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg text-[#f5efe2]">
                02. {mode === 'farmer_sell' ? 'Crop & Pricing Details' : 'Bulk Commodities Offered'}
              </h2>
              {mode === 'mill_bulk' && rows.length < 10 && (
                <button
                  type="button"
                  onClick={addRow}
                  className="px-3 py-1.5 rounded-lg border border-[#d4a948]/45 text-xs font-medium text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Commodity
                </button>
              )}
            </div>

            <div className="space-y-5">
              {visibleRows.map((row, idx) => {
                const calc = computedItems[idx];
                const matched = findLatestRateForCommodity(row.commodity);
                return (
                  <div
                    key={row.rowId}
                    className="p-4 rounded-xl bg-[#0b0d0c] border border-white/10 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#ecc86e]">
                        Commodity Lot #{idx + 1}
                      </span>
                      {mode === 'mill_bulk' && rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(row.rowId)}
                          className="text-xs text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Commodity</label>
                        <select
                          value={row.commodity}
                          onChange={(e) => updateRow(row.rowId, { commodity: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        >
                          {COMMODITY_OPTIONS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Variety</label>
                        <input
                          value={row.variety}
                          onChange={(e) => updateRow(row.rowId, { variety: e.target.value })}
                          placeholder="e.g. G-20 / GC-4 / Desi"
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Quality / Grade</label>
                        <select
                          value={row.grade}
                          onChange={(e) => updateRow(row.rowId, { grade: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        >
                          {QUALITY_GRADES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Approx Quantity *</label>
                        <input
                          required
                          type="number"
                          min="0.1"
                          step="any"
                          value={row.quantity}
                          onChange={(e) => updateRow(row.rowId, { quantity: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Unit</label>
                        <select
                          value={row.unit}
                          onChange={(e) =>
                            updateRow(row.rowId, { unit: e.target.value as QuantityUnit })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        >
                          {QUANTITY_UNITS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">Pricing Method</label>
                        <select
                          value={row.pricingMode}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              pricingMode: e.target.value as 'auto_market' | 'manual',
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                        >
                          <option value="auto_market">Automatic Market Rate</option>
                          <option value="manual">Manual Expected Rate</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#b8b09c] mb-1">
                          {row.pricingMode === 'auto_market' ? 'Applied Rate / Qtl' : 'Expected Rate / Qtl'}
                        </label>
                        {row.pricingMode === 'auto_market' ? (
                          <div className="px-3 py-2 rounded-lg bg-[#181d1a] border border-white/10 text-xs font-mono tabular-nums text-[#ecc86e]">
                            {matched ? formatINR(matched.modalRate) : 'Not found'}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.manualRate}
                            onChange={(e) => updateRow(row.rowId, { manualRate: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs">
                      <span className="text-[#8f8774]">
                        {formatNumberIN(calc.quantityInQuintals, 2)} Quintals ×{' '}
                        {formatINR(calc.ratePerQuintal)} / Qtl · {calc.rateSource}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#ecc86e]">
                        {formatINR(calc.estimatedValue)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Schedule & Photos */}
          <section className="bg-[#121614] border border-white/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg text-[#f5efe2]">03. Dates, Packaging & Photos</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {mode === 'farmer_sell' ? (
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">Harvest Date</label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-[#b8b09c] mb-1">Packaging Details</label>
                  <input
                    value={packagingDetails}
                    onChange={(e) => setPackagingDetails(e.target.value)}
                    placeholder="50 Kg PP / Jute bags, loose bulk..."
                    className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs text-[#b8b09c] mb-1">Preferred Pickup Date</label>
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#b8b09c] mb-1.5">Product Photos (Optional preview)</label>
              <label className="flex items-center justify-center gap-2 p-4 rounded-lg border border-dashed border-[#d4a948]/40 bg-[#0b0d0c] text-xs text-[#d4cbb8] hover:border-[#ecc86e] cursor-pointer">
                <Upload className="w-4 h-4 text-[#d4a948]" />
                <span>Select grain / harvest photos (up to 8 files)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
              {photoPreviews.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {photoPreviews.map((url, i) => (
                    <img
                      key={url}
                      src={url}
                      alt={photoNames[i] || 'Commodity sample'}
                      className="w-16 h-16 rounded-lg object-cover border border-white/15"
                    />
                  ))}
                </div>
              )}
              <p className="text-[11px] text-[#8f8774] mt-1.5">
                Photo filenames are attached to the inquiry record; share full-resolution images anytime via WhatsApp after submitting.
              </p>
            </div>

            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Additional Details</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Moisture condition, road access for loading truck, sample availability..."
                className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
              />
            </div>
          </section>
        </div>

        {/* Sticky Valuation Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-[#121614] border border-[#d4a948]/35 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-xl text-[#f5efe2]">Estimated Valuation</h2>
          <div className="space-y-3 text-xs">
            {computedItems.map((item, i) => (
              <div key={i} className="pb-3 border-b border-white/10 space-y-1">
                <div className="flex justify-between font-medium text-[#f5efe2]">
                  <span>{item.commodity}</span>
                  <span className="font-mono tabular-nums">{formatINR(item.estimatedValue)}</span>
                </div>
                <p className="text-[#8f8774]">
                  {formatNumberIN(item.quantityInQuintals, 2)} Qtl @ {formatINR(item.ratePerQuintal)} / Qtl
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <span className="text-sm text-[#d4cbb8] font-medium">Combined Total</span>
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#ecc86e]">
              {formatINR(combinedTotal)}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#0b0d0c] border border-white/10 flex items-start gap-2 text-[11px] text-[#b8b09c]">
            <Info className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
            <span>
              This estimate is not a guaranteed purchase offer. Final price depends on actual weight, quality inspection, negotiation, and approved quotation.
            </span>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-400">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="gold-button w-full py-3 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {user
              ? submitting
                ? 'Submitting Inquiry...'
                : mode === 'farmer_sell'
                ? 'Submit Selling Inquiry'
                : 'Submit Combined Bulk Inquiry'
              : 'Sign In to Submit Inquiry'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('visit')}
            className="w-full py-2.5 rounded-lg border border-white/15 text-xs text-[#d4cbb8] hover:bg-white/5 cursor-pointer"
          >
            Prefer an On-Site Visit? Request Here
          </button>
        </aside>
      </form>
    </div>
  );
}
