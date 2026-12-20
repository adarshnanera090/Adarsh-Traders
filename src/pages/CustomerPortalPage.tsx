import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  FileText,
  MapPin,
  Download,
  Bell,
  Trash2,
  Check,
  X,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { BUSINESS, COMMODITY_OPTIONS, buildWhatsAppUrl } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AppNotification,
  Inquiry,
  Order,
  PageRoute,
  PriceAlert,
  Quotation,
  VisitRequest,
} from '../types/domain';
import {
  formatFirestoreTime,
  formatINR,
  formatNumberIN,
  makeSafeId,
} from '../utils/calculations';
import { downloadOrderReceiptPdf, downloadQuotationPdf } from '../utils/pdf';

type TabId =
  | 'overview'
  | 'inquiries'
  | 'visits'
  | 'quotations'
  | 'orders'
  | 'alerts'
  | 'notifications'
  | 'profile';

export function CustomerPortalPage({ onNavigate }: { onNavigate: (page: PageRoute) => void }) {
  const { user, profile, authReady, openAuthModal, updateProfile } = useAuth();
  const [tab, setTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(false);

  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Alert creation form
  const [alertCommodity, setAlertCommodity] = useState<string>(COMMODITY_OPTIONS[0].value);
  const [alertRate, setAlertRate] = useState('6000');
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');

  // Profile edit form
  const [pName, setPName] = useState(profile?.displayName || '');
  const [pPhone, setPPhone] = useState(profile?.phone || '');
  const [pVillage, setPVillage] = useState(profile?.village || '');
  const [pDistrict, setPDistrict] = useState(profile?.district || '');
  const [pAddress, setPAddress] = useState(profile?.address || '');
  const [pCompany, setPCompany] = useState(profile?.companyName || '');
  const [pGst, setPGst] = useState(profile?.gstNumber || '');
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    if (profile) {
      setPName(profile.displayName || '');
      setPPhone(profile.phone || '');
      setPVillage(profile.village || '');
      setPDistrict(profile.district || '');
      setPAddress(profile.address || '');
      setPCompany(profile.companyName || '');
      setPGst(profile.gstNumber || '');
    }
  }, [profile]);

  const fetchMyData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const uid = user.uid;
      const [inqSnap, visSnap, quoSnap, ordSnap, alSnap, ntfSnap] = await Promise.all([
        getDocs(query(collection(db, 'inquiries'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'visits'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'quotations'), where('customerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'orders'), where('customerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'priceAlerts'), where('ownerId', '==', uid), limit(30))),
        getDocs(query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(40))),
      ]);

      setInquiries(inqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inquiry, 'id'>) })));
      setVisits(visSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitRequest, 'id'>) })));
      setQuotations(quoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Quotation, 'id'>) })));
      setOrders(ordSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      setAlerts(alSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PriceAlert, 'id'>) })));
      setNotifications(
        ntfSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'customer_portal');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void fetchMyData();
    }
  }, [authReady, user, fetchMyData]);

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center text-sm text-[#b8b09c]">
        Loading your account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-[#121614] border border-[#d4a948]/30 rounded-xl p-8 text-center space-y-5">
          <h1 className="font-display text-2xl text-[#f5efe2]">Customer Trading Portal</h1>
          <p className="text-sm text-[#b8b09c]">
            Sign in to view your private selling inquiries, scheduled visits, quotations, orders, and price alerts.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="gold-button px-6 py-3 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Login / Register
          </button>
        </div>
      </div>
    );
  }

  const cancelInquiry = async (inq: Inquiry) => {
    try {
      await updateDoc(doc(db, 'inquiries', inq.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      await fetchMyData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `inquiries/${inq.id}`);
    }
  };

  const respondQuotation = async (q: Quotation, status: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'quotations', q.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await fetchMyData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `quotations/${q.id}`);
    }
  };

  const addAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('ALR');
    try {
      await setDoc(doc(db, 'priceAlerts', id), {
        id,
        ownerId: user.uid,
        commodity: alertCommodity,
        market: 'All Gujarat Mandis',
        targetRatePerQuintal: Math.max(0, Number(alertRate) || 0),
        direction: alertDirection,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await fetchMyData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `priceAlerts/${id}`);
    }
  };

  const deleteAlert = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'priceAlerts', id));
      await fetchMyData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `priceAlerts/${id}`);
    }
  };

  const markNotifRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved(false);
    await updateProfile({
      displayName: pName,
      phone: pPhone,
      village: pVillage,
      district: pDistrict,
      address: pAddress,
      companyName: pCompany,
      gstNumber: pGst,
    });
    setProfileSaved(true);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'inquiries', label: `Inquiries (${inquiries.length})` },
    { id: 'visits', label: `Visits (${visits.length})` },
    { id: 'quotations', label: `Quotations (${quotations.length})` },
    { id: 'orders', label: `Orders (${orders.length})` },
    { id: 'alerts', label: `Alerts (${alerts.length})` },
    { id: 'notifications', label: `Notifications${unreadCount ? ` (${unreadCount})` : ''}` },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#d4a948] font-medium">
            Customer Panel · {(profile?.role || 'customer').replace('_', ' ')}
          </p>
          <h1 className="font-display text-3xl text-[#f5efe2] mt-1">
            Welcome, {profile?.displayName || user.displayName || 'Partner'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('sell')}
            className="gold-button px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Sell Produce
          </button>
          <button
            type="button"
            onClick={() => onNavigate('visit')}
            className="px-4 py-2 rounded-lg border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
          >
            Request Visit
          </button>
          <a
            href={buildWhatsAppUrl(
              BUSINESS.contacts[0].waNumber,
              `Namaste Adarsh Traders, I am ${profile?.displayName || ''} reaching out from my Customer Portal.`
            )}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-lg border border-emerald-500/40 text-xs text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-white/10">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#d4a948] text-[#0b0d0c]'
                : 'bg-[#121614] text-[#b8b09c] hover:text-[#f5efe2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#b8b09c]">Refreshing your records...</p>
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'My Inquiries', value: inquiries.length },
              { label: 'Visit Requests', value: visits.length },
              { label: 'Quotations', value: quotations.length },
              { label: 'Confirmed Orders', value: orders.length },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-[#121614] border border-white/10 rounded-xl p-5">
                <p className="text-xs text-[#b8b09c]">{kpi.label}</p>
                <p className="font-mono tabular-nums text-3xl font-semibold text-[#ecc86e] mt-2">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-[#121614] border border-white/10 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg text-[#f5efe2]">Quick Trading Actions</h2>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('sell')}
                className="px-4 py-2 rounded-lg bg-[#181d1a] border border-[#d4a948]/30 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 cursor-pointer"
              >
                New Sell / Bulk Offer
              </button>
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="px-4 py-2 rounded-lg bg-[#181d1a] border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
              >
                Browse Wholesale Catalog
              </button>
              <button
                type="button"
                onClick={() => onNavigate('live-market')}
                className="px-4 py-2 rounded-lg bg-[#181d1a] border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 cursor-pointer"
              >
                View Market Rates
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'inquiries' ? (
        <div className="space-y-4">
          {inquiries.length === 0 ? (
            <div className="p-10 bg-[#121614] border border-white/10 rounded-xl text-center text-sm text-[#b8b09c]">
              No inquiries submitted yet.
            </div>
          ) : (
            inquiries.map((inq) => (
              <div key={inq.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-[#ecc86e]">{inq.id}</p>
                    <p className="text-sm font-medium text-[#f5efe2] capitalize">
                      {inq.inquiryType.replace('_', ' ')} · Status: {inq.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono tabular-nums text-base font-semibold text-[#f5efe2]">
                      {formatINR(inq.totalEstimatedValue)}
                    </p>
                    <p className="text-[11px] text-[#8f8774]">{formatFirestoreTime(inq.createdAt)}</p>
                  </div>
                </div>
                <div className="text-xs text-[#b8b09c] space-y-1">
                  {inq.items.map((item, idx) => (
                    <p key={idx}>
                      {item.commodity} ({item.variety}) · {formatNumberIN(item.quantityInQuintals, 2)} Qtl @ {formatINR(item.ratePerQuintal)}/Qtl
                    </p>
                  ))}
                </div>
                {inq.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => cancelInquiry(inq)}
                    className="text-xs text-red-400 hover:underline cursor-pointer"
                  >
                    Cancel Inquiry
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'visits' ? (
        <div className="space-y-4">
          {visits.length === 0 ? (
            <div className="p-10 bg-[#121614] border border-white/10 rounded-xl text-center text-sm text-[#b8b09c]">
              No visit requests yet.
            </div>
          ) : (
            visits.map((v) => (
              <div key={v.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-mono text-[#ecc86e]">{v.id}</span>
                  <span className="text-[#f5efe2] capitalize">Status: {v.status}</span>
                </div>
                <p className="text-sm text-[#f5efe2]">{v.commoditiesSummary}</p>
                <p className="text-[#b8b09c]">
                  Est. {v.estimatedTotalQuintals} Qtl · Preferred: {v.preferredDate || 'Flexible'} ({v.preferredTime || 'Anytime'})
                </p>
                {v.scheduledDate && (
                  <p className="text-emerald-400">Scheduled Date: {v.scheduledDate}</p>
                )}
                {v.inspectionNotes && (
                  <p className="text-[#d4cbb8] pt-2 border-t border-white/10">
                    Inspection Notes: {v.inspectionNotes}
                  </p>
                )}
                {v.finalNegotiatedPrice ? (
                  <p className="font-mono tabular-nums text-[#ecc86e]">
                    Final Negotiated Price: {formatINR(v.finalNegotiatedPrice)}
                  </p>
                ) : null}
                {v.mapsUrl && (
                  <a
                    href={v.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#d4a948] hover:underline pt-1"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Open Location Pin
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'quotations' ? (
        <div className="space-y-4">
          {quotations.length === 0 ? (
            <div className="p-10 bg-[#121614] border border-white/10 rounded-xl text-center text-sm text-[#b8b09c]">
              No formal quotations issued yet.
            </div>
          ) : (
            quotations.map((q) => (
              <div key={q.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[#ecc86e]">{q.id}</p>
                    <p className="text-sm font-medium text-[#f5efe2] mt-0.5">{q.commoditySummary}</p>
                    <p className="text-xs text-[#b8b09c] mt-1">
                      {q.quoteType.toUpperCase()} · {formatNumberIN(q.quantityQuintals, 2)} Qtl @ {formatINR(q.ratePerQuintal)}/Qtl · Status: {q.status}
                    </p>
                  </div>
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#ecc86e]">
                    {formatINR(q.totalAmount)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadQuotationPdf(q)}
                    className="px-3.5 py-2 rounded-lg border border-[#d4a948]/40 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  {q.status === 'sent' && (
                    <>
                      <button
                        type="button"
                        onClick={() => respondQuotation(q, 'accepted')}
                        className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept Quote
                      </button>
                      <button
                        type="button"
                        onClick={() => respondQuotation(q, 'rejected')}
                        className="px-3.5 py-2 rounded-lg border border-red-500/40 text-red-300 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="p-10 bg-[#121614] border border-white/10 rounded-xl text-center text-sm text-[#b8b09c]">
              No confirmed orders yet.
            </div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-mono text-xs text-[#ecc86e]">{o.id}</p>
                  <p className="text-sm font-medium text-[#f5efe2]">{o.commoditySummary}</p>
                  <p className="text-xs text-[#b8b09c]">
                    {formatNumberIN(o.finalQuantityQuintals, 2)} Qtl @ {formatINR(o.finalRatePerQuintal)}/Qtl · Order: {o.orderStatus.replace('_', ' ')} · Payment: {o.paymentStatus}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono tabular-nums text-lg font-semibold text-[#f5efe2]">
                    {formatINR(o.totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadOrderReceiptPdf(o)}
                    className="px-3.5 py-2 rounded-lg border border-[#d4a948]/40 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Receipt PDF
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'alerts' ? (
        <div className="space-y-6">
          <form onSubmit={addAlert} className="bg-[#121614] border border-white/10 rounded-xl p-5 grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Commodity</label>
              <select
                value={alertCommodity}
                onChange={(e) => setAlertCommodity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]"
              >
                {COMMODITY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Condition</label>
              <select
                value={alertDirection}
                onChange={(e) => setAlertDirection(e.target.value as 'above' | 'below')}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]"
              >
                <option value="above">Rises Above (₹/Qtl)</option>
                <option value="below">Falls Below (₹/Qtl)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Target Rate (₹/Qtl)</label>
              <input
                required
                type="number"
                min="1"
                value={alertRate}
                onChange={(e) => setAlertRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs font-mono tabular-nums text-[#f5efe2]"
              />
            </div>
            <button
              type="submit"
              className="gold-button py-2 px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Alert
            </button>
          </form>

          <div className="space-y-3">
            {alerts.map((a) => (
              <div key={a.id} className="bg-[#121614] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Bell className="w-4 h-4 text-[#d4a948]" />
                  <div>
                    <p className="text-sm text-[#f5efe2] font-medium">{a.commodity}</p>
                    <p className="text-xs text-[#b8b09c]">
                      Notify when {a.direction} {formatINR(a.targetRatePerQuintal)} / Quintal
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteAlert(a.id)}
                  className="p-2 text-red-400 hover:bg-red-950/40 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'notifications' ? (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="p-10 bg-[#121614] border border-white/10 rounded-xl text-center text-sm text-[#b8b09c]">
              No notifications yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-3 ${
                  n.read ? 'bg-[#121614] border-white/10' : 'bg-[#123326]/35 border-[#d4a948]/35'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-[#f5efe2]">{n.title}</p>
                  <p className="text-xs text-[#d4cbb8] mt-1">{n.message}</p>
                  <p className="text-[11px] text-[#8f8774] mt-1">{formatFirestoreTime(n.createdAt)}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markNotifRead(n.id)}
                    className="text-xs text-[#ecc86e] hover:underline shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <form onSubmit={saveProfile} className="max-w-2xl bg-[#121614] border border-white/10 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-xl text-[#f5efe2]">Profile Management</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Full Name</label>
              <input value={pName} onChange={(e) => setPName(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Mobile Number</label>
              <input value={pPhone} onChange={(e) => setPPhone(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Village / Town</label>
              <input value={pVillage} onChange={(e) => setPVillage(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">District</label>
              <input value={pDistrict} onChange={(e) => setPDistrict(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Company / Mill Name</label>
              <input value={pCompany} onChange={(e) => setPCompany(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">GST Number</label>
              <input value={pGst} onChange={(e) => setPGst(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#b8b09c] mb-1">Address</label>
              <input value={pAddress} onChange={(e) => setPAddress(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
            </div>
          </div>
          {profileSaved && <p className="text-xs text-emerald-400">Profile updated successfully.</p>}
          <button type="submit" className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer">
            Save Changes
          </button>
        </form>
      )}
    </div>
  );
}
