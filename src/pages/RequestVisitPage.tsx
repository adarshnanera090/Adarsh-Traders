import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { MapPin, CheckCircle2, ArrowRight, MessageCircle } from 'lucide-react';
import { BUSINESS, buildWhatsAppUrl } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PageRoute } from '../types/domain';
import { makeSafeId } from '../utils/calculations';

export function RequestVisitPage({ onNavigate }: { onNavigate: (page: PageRoute) => void }) {
  const { user, profile, openAuthModal } = useAuth();

  const [sellerCategory, setSellerCategory] = useState<'farmer' | 'mill_owner'>(
    profile?.role === 'mill_owner' ? 'mill_owner' : 'farmer'
  );
  const [sellerName, setSellerName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [village, setVillage] = useState(profile?.village || '');
  const [district, setDistrict] = useState(profile?.district || 'Devbhumi Dwarka');
  const [address, setAddress] = useState(profile?.address || '');
  const [mapsUrl, setMapsUrl] = useState('');
  const [commoditiesSummary, setCommoditiesSummary] = useState('');
  const [estimatedTotalQuintals, setEstimatedTotalQuintals] = useState('50');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('Morning (9 AM – 12 PM)');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [visitId, setVisitId] = useState<string | null>(null);

  const captureBrowserLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setMapsUrl(`https://www.google.com/maps?q=${lat},${lng}`);
        setErrorMsg(null);
      },
      () => {
        setErrorMsg('Unable to read GPS coordinates. You can paste a Google Maps link manually.');
      }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!sellerName.trim() || phone.trim().length < 6 || !commoditiesSummary.trim()) {
      setErrorMsg('Please enter your name, mobile number, and commodities summary.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const id = makeSafeId('VST');
    const resolvedMapsUrl =
      mapsUrl.trim() ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${address} ${village} ${district} Gujarat`.trim()
      )}`;

    try {
      await setDoc(doc(db, 'visits', id), {
        id,
        ownerId: user.uid,
        sellerCategory,
        sellerName: sellerName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 25),
        village: village.trim().slice(0, 120),
        district: district.trim().slice(0, 120),
        address: address.trim().slice(0, 400),
        mapsUrl: resolvedMapsUrl.slice(0, 400),
        commoditiesSummary: commoditiesSummary.trim().slice(0, 500),
        estimatedTotalQuintals: Math.max(0, Number(estimatedTotalQuintals) || 0),
        preferredDate: preferredDate.slice(0, 30),
        preferredTime: preferredTime.slice(0, 40),
        instructions: instructions.trim().slice(0, 800),
        status: 'requested',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeSafeId('NTF');
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId: user.uid,
        title: 'Inspection Visit Requested',
        message: `Visit ID ${id}: ${commoditiesSummary.slice(0, 100)}. Preferred date: ${preferredDate || 'Flexible'}.`,
        category: 'visit',
        read: false,
        createdAt: serverTimestamp(),
      });

      setVisitId(id);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `visits/${id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (visitId) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-[#121614] border border-[#d4a948]/40 rounded-xl p-8 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <h1 className="font-display text-3xl text-[#f5efe2]">Visit Request Confirmed</h1>
          <p className="text-sm text-[#d4cbb8]">
            Visit Request ID: <span className="font-mono text-[#ecc86e] font-semibold">{visitId}</span>
          </p>
          <p className="text-xs text-[#b8b09c] max-w-md mx-auto">
            Our team will review your location, confirm the scheduled date and assigned staff, and update your Customer Portal.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('portal')}
              className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Track Visit Status
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <a
              href={buildWhatsAppUrl(
                BUSINESS.contacts[0].waNumber,
                `Namaste Adarsh Traders, I requested an inspection visit (${visitId}) at ${village}, ${district} for ${commoditiesSummary}.`
              )}
              target="_blank"
              rel="noreferrer"
              className="px-5 py-2.5 rounded-lg border border-emerald-500/40 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              Confirm on WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs text-[#d4a948] font-medium mb-2">Farm & Mill Inspection</p>
        <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">Request a Visit</h1>
        <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
          Invite Adarsh Traders directly to your farm, warehouse, or mill to inspect grain quality, verify weight, and finalize procurement on site.
        </p>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-[#123326]/45 border border-[#d4a948]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="text-[#f5efe2]">Sign in to save your visit request and track inspection scheduling.</p>
          <button
            type="button"
            onClick={openAuthModal}
            className="gold-button px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-[#121614] border border-white/10 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="grid grid-cols-2 gap-3 max-w-sm">
          {(
            [
              { id: 'farmer', label: 'Farmer' },
              { id: 'mill_owner', label: 'Mill Owner' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSellerCategory(item.id)}
              className={`py-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                sellerCategory === item.id
                  ? 'bg-[#d4a948] border-[#d4a948] text-[#0b0d0c]'
                  : 'border-white/15 text-[#b8b09c] hover:text-[#f5efe2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Seller Name *</label>
            <input
              required
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder="Full name or mill owner name"
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Contact Number *</label>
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
            <label className="block text-xs text-[#b8b09c] mb-1">Full Address / Landmark</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Farm road, warehouse gate, or mill address"
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#b8b09c] mb-1">Google Maps Location Pin (URL)</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={mapsUrl}
                onChange={(e) => setMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
              />
              <button
                type="button"
                onClick={captureBrowserLocation}
                className="px-4 py-2.5 rounded-lg border border-[#d4a948]/40 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                Use My GPS Pin
              </button>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#b8b09c] mb-1">
              Commodities & Approx Weights *
            </label>
            <textarea
              required
              rows={2}
              value={commoditiesSummary}
              onChange={(e) => setCommoditiesSummary(e.target.value)}
              placeholder="e.g. Groundnut G-20 (~40 Qtl), Desi Chana (~25 Qtl)"
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Estimated Total Weight (Quintals)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={estimatedTotalQuintals}
              onChange={(e) => setEstimatedTotalQuintals(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Preferred Visit Date</label>
            <input
              type="date"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#b8b09c] mb-1">Preferred Time Slot</label>
            <select
              value={preferredTime}
              onChange={(e) => setPreferredTime(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            >
              <option>Morning (9 AM – 12 PM)</option>
              <option>Afternoon (12 PM – 4 PM)</option>
              <option>Evening (4 PM – 7 PM)</option>
              <option>Flexible</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#b8b09c] mb-1">Additional Instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Any access directions, weighbridge availability, or call-before-arrival note..."
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
          </div>
        </div>

        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="gold-button w-full sm:w-auto px-8 py-3 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {user ? (submitting ? 'Submitting Request...' : 'Submit Visit Request') : 'Sign In to Request Visit'}
        </button>
      </form>
    </div>
  );
}
