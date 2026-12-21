import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  ShieldAlert,
  Download,
  MapPin,
  Plus,
  Trash2,
  Database,
  RefreshCw,
} from 'lucide-react';
import { BUSINESS, COMMODITY_OPTIONS } from '../constants/business';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CommodityCategory,
  Inquiry,
  InquiryStatus,
  MarketRate,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductAvailability,
  Quotation,
  RateSourceType,
  StaffMember,
  UserProfile,
  VisitRequest,
  VisitStatus,
} from '../types/domain';
import {
  exportRowsToCSV,
  formatFirestoreTime,
  formatINR,
  formatNumberIN,
  makeSafeId,
} from '../utils/calculations';
import { downloadOrderReceiptPdf, downloadQuotationPdf } from '../utils/pdf';

type AdminTab =
  | 'dashboard'
  | 'customers'
  | 'inquiries'
  | 'visits'
  | 'quotations'
  | 'orders'
  | 'products'
  | 'market'
  | 'staff'
  | 'reports'
  | 'settings';

export function AdminPanelPage() {
  const { user, authReady, isAdmin, isOperator, openAuthModal } = useAuth();
  const {
    products,
    marketRates,
    siteSettings,
    usingSampleProducts,
    usingSampleRates,
    seedBaselineCatalog,
    refreshPublicData,
  } = useData();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);

  // Filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerRoleFilter, setCustomerRoleFilter] = useState('all');
  const [inquiryTypeFilter, setInquiryTypeFilter] = useState('all');

  // Market rate form
  const [rateCommodity, setRateCommodity] = useState<string>(COMMODITY_OPTIONS[0].value);
  const [rateVariety, setRateVariety] = useState('Desi');
  const [rateMarket, setRateMarket] = useState('Bhanvad APMC');
  const [rateDistrict, setRateDistrict] = useState('Devbhumi Dwarka');
  const [rateState, setRateState] = useState('Gujarat');
  const [rateMin, setRateMin] = useState('5500');
  const [rateMax, setRateMax] = useState('6100');
  const [rateModal, setRateModal] = useState('5900');
  const [ratePrev, setRatePrev] = useState('5850');
  const [rateArrival, setRateArrival] = useState('45');
  const [rateSourceType, setRateSourceType] = useState<RateSourceType>('manual_entry');

  // Product form
  const [prodName, setProdName] = useState('');
  const [prodGuj, setProdGuj] = useState('');
  const [prodCat, setProdCat] = useState<CommodityCategory>('gram');
  const [prodVar, setProdVar] = useState('');
  const [prodGrade, setProdGrade] = useState('Machine Clean Grade A');
  const [prodRate, setProdRate] = useState('5900');
  const [prodAvail, setProdAvail] = useState<ProductAvailability>('in_stock');

  // Staff form
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');

  // Settings form
  const [setHeadline, setSetHeadline] = useState(siteSettings.headline);
  const [setSubheadline, setSetSubheadline] = useState(siteSettings.subheadline);
  const [setBanner, setSetBanner] = useState(siteSettings.announcementBanner || '');
  const [setHours, setSetHours] = useState(siteSettings.businessHours || '');

  const loadAdminData = useCallback(async () => {
    if (!user || !isOperator) return;
    setLoading(true);
    try {
      const [uSnap, iSnap, vSnap, qSnap, oSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'inquiries'), limit(100))),
        getDocs(query(collection(db, 'visits'), limit(100))),
        getDocs(query(collection(db, 'quotations'), limit(100))),
        getDocs(query(collection(db, 'orders'), limit(100))),
        isAdmin ? getDocs(query(collection(db, 'staff'), limit(50))) : Promise.resolve(null),
      ]);

      setCustomers(uSnap.docs.map((d) => d.data() as UserProfile));
      setInquiries(iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inquiry, 'id'>) })));
      setVisits(vSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitRequest, 'id'>) })));
      setQuotations(qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Quotation, 'id'>) })));
      setOrders(oSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      if (sSnap) {
        setStaffList(sSnap.docs.map((d) => d.data() as StaffMember));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_panel');
    } finally {
      setLoading(false);
    }
  }, [user, isOperator, isAdmin]);

  useEffect(() => {
    if (authReady && isOperator) {
      void loadAdminData();
    }
  }, [authReady, isOperator, loadAdminData]);

  // Real-time listener so new visit requests appear in the Admin Panel immediately
  useEffect(() => {
    if (!authReady || !isOperator) return;
    const unsub = onSnapshot(
      query(collection(db, 'visits'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VisitRequest, 'id'>),
        }));
        list.sort((a, b) => {
          const getMs = (v: unknown) =>
            v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function'
              ? (v as { toMillis: () => number }).toMillis()
              : 0;
          return getMs(b.createdAt) - getMs(a.createdAt);
        });
        setVisits(list);
      },
      (err) => {
        console.warn('Real-time visits listener error:', err);
      }
    );
    return unsub;
  }, [authReady, isOperator]);

  const commodityChart = useMemo(() => {
    const counts: Record<string, number> = {};
    inquiries.forEach((inq) => {
      inq.items.forEach((item) => {
        counts[item.commodity] = (counts[item.commodity] || 0) + item.quantityInQuintals;
      });
    });
    return Object.entries(counts).map(([name, quintals]) => ({
      name: name.split('/')[0].trim(),
      Quintals: Number(quintals.toFixed(1)),
    }));
  }, [inquiries]);

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center text-sm text-[#b8b09c]">
        Checking authorization...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-[#121614] border border-[#d4a948]/30 rounded-xl p-8 text-center space-y-5">
          <h1 className="font-display text-2xl text-[#f5efe2]">Author / Admin Console</h1>
          <p className="text-sm text-[#b8b09c]">
            Sign in with the authorized business owner or staff Google account to manage inquiries, visits, rates, quotations, and orders.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="gold-button px-6 py-3 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Admin Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!isOperator) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-[#121614] border border-red-500/35 rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="font-display text-2xl text-[#f5efe2]">Access Restricted</h1>
          <p className="text-sm text-[#b8b09c]">
            Your account ({user.email}) does not have Admin or Staff access for Adarsh Traders. Please use the Customer Panel instead.
          </p>
        </div>
      </div>
    );
  }

  const updateInquiryStatus = async (inq: Inquiry, status: InquiryStatus) => {
    try {
      await updateDoc(doc(db, 'inquiries', inq.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Updated inquiry ${inq.id} to ${status}.`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `inquiries/${inq.id}`);
    }
  };

  const issueQuotationFromInquiry = async (inq: Inquiry) => {
    const qId = makeSafeId('QUO');
    const totalQty = inq.items.reduce((s, i) => s + i.quantityInQuintals, 0);
    const avgRate = totalQty > 0 ? Math.round(inq.totalEstimatedValue / totalQty) : 0;
    const summary = inq.items
      .map((i) => `${i.commodity} (${formatNumberIN(i.quantityInQuintals, 2)} Qtl)`)
      .join(', ');

    try {
      await setDoc(doc(db, 'quotations', qId), {
        id: qId,
        inquiryId: inq.id,
        customerId: inq.ownerId,
        customerName: inq.companyName || inq.contactName,
        quoteType: inq.inquiryType === 'buyer_quote' ? 'sale' : 'purchase',
        commoditySummary: summary.slice(0, 400),
        quantityQuintals: Number(totalQty.toFixed(2)),
        ratePerQuintal: avgRate,
        totalAmount: Math.round(totalQty * avgRate),
        validUntil: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        terms: 'Subject to final weighbridge verification and moisture/quality check by Adarsh Traders.',
        status: 'sent',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'inquiries', inq.id), {
        status: 'quoted',
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Issued quotation ${qId} for ${inq.contactName}.`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `quotations/${qId}`);
    }
  };

  const convertQuoteToOrder = async (q: Quotation) => {
    const oId = makeSafeId('ORD');
    try {
      await setDoc(doc(db, 'orders', oId), {
        id: oId,
        quotationId: q.id,
        customerId: q.customerId,
        customerName: q.customerName || q.customerId,
        orderType: q.quoteType,
        commoditySummary: q.commoditySummary,
        finalQuantityQuintals: q.quantityQuintals,
        finalRatePerQuintal: q.ratePerQuintal,
        totalAmount: q.totalAmount,
        orderStatus: 'confirmed',
        paymentStatus: 'pending',
        notes: `Created from quotation ${q.id}`,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Created order ${oId} from quotation ${q.id}.`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `orders/${oId}`);
    }
  };

  const updateVisit = async (v: VisitRequest, patch: Partial<VisitRequest>) => {
    try {
      await updateDoc(doc(db, 'visits', v.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Updated visit ${v.id}.`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `visits/${v.id}`);
    }
  };

  const updateOrder = async (o: Order, orderStatus: OrderStatus, paymentStatus: PaymentStatus) => {
    try {
      await updateDoc(doc(db, 'orders', o.id), {
        orderStatus,
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Updated order ${o.id}.`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${o.id}`);
    }
  };

  const saveMarketRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('MKT');
    try {
      await setDoc(doc(db, 'marketRates', id), {
        id,
        commodity: rateCommodity,
        variety: rateVariety.trim() || 'Standard',
        market: rateMarket.trim(),
        district: rateDistrict.trim(),
        state: rateState.trim(),
        minRate: Number(rateMin) || 0,
        maxRate: Number(rateMax) || 0,
        modalRate: Number(rateModal) || 0,
        previousRate: Number(ratePrev) || 0,
        arrivalTonnes: Number(rateArrival) || 0,
        sourceType: rateSourceType,
        sourceName:
          rateSourceType === 'manual_entry'
            ? 'Manually Entered by Adarsh Traders Admin'
            : rateSourceType === 'api_feed'
            ? 'Configured Mandi Feed'
            : 'Sample Reference Data',
        updatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusNote(`Saved market rate ${rateCommodity} @ ${rateMarket}.`);
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `marketRates/${id}`);
    }
  };

  const deleteMarketRate = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'marketRates', id));
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketRates/${id}`);
    }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('PRD');
    try {
      await setDoc(doc(db, 'products', id), {
        id,
        name: prodName.trim(),
        gujaratiName: prodGuj.trim(),
        category: prodCat,
        variety: prodVar.trim() || 'Standard',
        grade: prodGrade.trim(),
        qualityDetails: 'Wholesale graded lot available through Adarsh Traders.',
        availability: prodAvail,
        indicativeRatePerQuintal: Number(prodRate) || 0,
        rateSource: 'manual_entry',
        minBulkQuintals: 20,
        imageUrl:
          prodCat === 'cumin'
            ? BUSINESS.assets.cumin
            : prodCat === 'groundnut'
            ? BUSINESS.assets.groundnut
            : prodCat === 'pulses'
            ? BUSINESS.assets.pulses
            : BUSINESS.assets.chana,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProdName('');
      setProdGuj('');
      setProdVar('');
      setStatusNote('Added product to catalog.');
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    }
  };

  const deleteProduct = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'products', id));
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
    }
  };

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanUid = staffUid.trim();
    try {
      await setDoc(doc(db, 'staff', cleanUid), {
        uid: cleanUid,
        email: staffEmail.trim(),
        name: staffName.trim(),
        designation: 'Field & Trading Staff',
        phone: staffPhone.trim(),
        permissions: ['inquiries', 'visits', 'market_rates'],
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      setStaffPhone('');
      setStatusNote('Staff account granted access.');
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staff/${cleanUid}`);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      await setDoc(doc(db, 'settings', 'siteInfo'), {
        id: 'siteInfo',
        headline: setHeadline.trim() || BUSINESS.name,
        subheadline: setSubheadline.trim() || BUSINESS.tagline,
        announcementBanner: setBanner.trim(),
        businessHours: setHours.trim(),
        updatedAt: serverTimestamp(),
      });
      setStatusNote('Website settings updated.');
      await refreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/siteInfo');
    }
  };

  const filteredCustomers = customers.filter((c) => {
    if (customerRoleFilter !== 'all' && c.role !== customerRoleFilter) return false;
    const q = customerSearch.trim().toLowerCase();
    if (q && !`${c.displayName} ${c.email} ${c.phone || ''} ${c.village || ''}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const filteredInquiries = inquiries.filter((i) =>
    inquiryTypeFilter === 'all' ? true : i.inquiryType === inquiryTypeFilter
  );

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'inquiries', label: `Inquiries (${inquiries.length})` },
    { id: 'visits', label: `Visits (${visits.length})` },
    { id: 'quotations', label: `Quotations (${quotations.length})` },
    { id: 'orders', label: `Orders (${orders.length})` },
    { id: 'customers', label: `Customers (${customers.length})` },
    { id: 'products', label: `Products (${products.length})` },
    { id: 'market', label: `Market Rates (${marketRates.length})` },
    { id: 'staff', label: 'Staff' },
    { id: 'reports', label: 'Reports' },
    { id: 'settings', label: 'Settings' },
  ];

  const purchaseTotal = orders
    .filter((o) => o.orderType === 'purchase')
    .reduce((s, o) => s + o.totalAmount, 0);
  const salesTotal = orders
    .filter((o) => o.orderType === 'sale')
    .reduce((s, o) => s + o.totalAmount, 0);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#d4a948] font-medium">
            {isAdmin ? 'Business Owner Admin Console' : 'Authorized Staff Console'}
          </p>
          <h1 className="font-display text-3xl text-[#f5efe2]">Adarsh Traders Operations</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (usingSampleProducts || usingSampleRates) && (
            <button
              type="button"
              onClick={async () => {
                await seedBaselineCatalog(user.uid);
                setStatusNote('Baseline catalog & sample mandi rates saved to Firestore.');
              }}
              className="px-4 py-2 rounded-lg border border-[#d4a948]/50 text-xs text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              Seed Catalog to Firestore
            </button>
          )}
          <button
            type="button"
            onClick={loadAdminData}
            className="px-4 py-2 rounded-lg border border-white/15 text-xs text-[#f5efe2] hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="px-4 py-2.5 rounded-lg bg-[#123326]/50 border border-[#d4a948]/35 text-xs text-[#f5efe2]">
          {statusNote}
        </div>
      )}

      {/* Horizontal Admin Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-white/10">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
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
        <p className="text-sm text-[#b8b09c]">Loading operations data...</p>
      ) : tab === 'dashboard' ? (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Customers', value: customers.length },
              { label: 'Farmers / Mills / Buyers', value: `${customers.filter((c) => c.role === 'farmer').length} / ${customers.filter((c) => c.role === 'mill_owner').length} / ${customers.filter((c) => c.role === 'buyer').length}` },
              { label: 'Total Inquiries', value: inquiries.length },
              { label: 'Pending / Scheduled Visits', value: `${visits.filter((v) => v.status === 'pending' || v.status === 'requested').length} / ${visits.filter((v) => v.status === 'confirmed' || v.status === 'assigned' || v.status === 'scheduled').length}` },
              { label: 'Completed Visits', value: visits.filter((v) => v.status === 'completed').length },
              { label: 'Confirmed Orders', value: orders.length },
              { label: 'Purchase Volume', value: formatINR(purchaseTotal) },
              { label: 'Sales Volume', value: formatINR(salesTotal) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-[#121614] border border-white/10 rounded-xl p-5">
                <p className="text-xs text-[#b8b09c]">{kpi.label}</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[#ecc86e] mt-2">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-[#121614] border border-white/10 rounded-xl p-6">
            <h2 className="font-display text-xl text-[#f5efe2] mb-4">
              Commodity-Wise Inquiry Volume (Quintals)
            </h2>
            {commodityChart.length === 0 ? (
              <p className="text-xs text-[#8f8774] py-8">No inquiry volume recorded yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={commodityChart}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="name" stroke="#8f8774" fontSize={12} />
                    <YAxis stroke="#8f8774" fontSize={12} />
                    <Tooltip contentStyle={{ backgroundColor: '#121614', border: '1px solid #d4a948', borderRadius: '8px' }} />
                    <Bar dataKey="Quintals" fill="#d4a948" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'customers' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search name, phone, village..."
              className="px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] w-64"
            />
            <select
              value={customerRoleFilter}
              onChange={(e) => setCustomerRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2]"
            >
              <option value="all">All Roles</option>
              <option value="farmer">Farmers</option>
              <option value="mill_owner">Mill Owners</option>
              <option value="buyer">Wholesale Buyers</option>
            </select>
          </div>

          <div className="bg-[#121614] border border-white/10 rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[720px] text-xs">
              <thead className="bg-[#181d1a] text-[#b8b09c] border-b border-white/10">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Mobile / Email</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Company</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredCustomers.map((c) => (
                  <tr key={c.uid}>
                    <td className="py-3 px-4 font-medium text-[#f5efe2]">{c.displayName}</td>
                    <td className="py-3 px-4 capitalize text-[#ecc86e]">{c.role.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#d4cbb8]">{c.phone || '—'}<br />{c.email}</td>
                    <td className="py-3 px-4 text-[#b8b09c]">{c.village || '—'}, {c.district || '—'}</td>
                    <td className="py-3 px-4 text-[#b8b09c]">{c.companyName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'inquiries' ? (
        <div className="space-y-4">
          <div className="flex gap-2">
            {['all', 'farmer_sell', 'mill_bulk', 'buyer_quote'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setInquiryTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
                  inquiryTypeFilter === t ? 'bg-[#d4a948] text-[#0b0d0c]' : 'bg-[#121614] text-[#b8b09c]'
                }`}
              >
                {t === 'all' ? 'All' : t.replace('_', ' ')}
              </button>
            ))}
          </div>

          {filteredInquiries.map((inq) => (
            <div key={inq.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-[#ecc86e]">{inq.id} · {inq.inquiryType.replace('_', ' ')}</p>
                  <p className="text-sm font-medium text-[#f5efe2]">
                    {inq.companyName || inq.contactName} ({inq.phone})
                  </p>
                  <p className="text-xs text-[#8f8774]">{inq.village}, {inq.district}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#f5efe2]">
                    {formatINR(inq.totalEstimatedValue)}
                  </p>
                  <p className="text-[11px] text-[#8f8774]">{formatFirestoreTime(inq.createdAt)}</p>
                </div>
              </div>

              <div className="text-xs text-[#d4cbb8] space-y-1">
                {inq.items.map((item, i) => (
                  <p key={i}>
                    {item.commodity} ({item.grade}) — {formatNumberIN(item.quantityInQuintals, 2)} Qtl @ {formatINR(item.ratePerQuintal)}/Qtl
                  </p>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <select
                  value={inq.status}
                  onChange={(e) => updateInquiryStatus(inq, e.target.value as InquiryStatus)}
                  className="px-3 py-1.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]"
                >
                  {['pending', 'reviewing', 'quoted', 'accepted', 'rejected', 'completed', 'cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => issueQuotationFromInquiry(inq)}
                  className="gold-button px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Create Quotation
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'visits' ? (
        <div className="space-y-4">
          {visits.length === 0 ? (
            <div className="bg-[#121614] border border-white/10 rounded-xl p-8 text-center text-xs text-[#b8b09c]">
              No visit requests yet. New requests submitted on Request Visit appear here automatically in real time.
            </div>
          ) : (
            visits.map((v) => {
              const emailBadge =
                v.emailStatus === 'sent'
                  ? { label: 'Email Sent', cls: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300' }
                  : v.emailStatus === 'failed'
                    ? { label: 'Email Failed', cls: 'border-red-500/40 bg-red-950/50 text-red-300' }
                    : v.emailStatus === 'unconfigured'
                      ? { label: 'Email Not Configured', cls: 'border-amber-500/40 bg-amber-950/50 text-amber-300' }
                      : { label: 'Email Pending', cls: 'border-white/15 bg-white/5 text-[#b8b09c]' };

              return (
                <div key={v.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[#ecc86e]">{v.id}</span>
                        <span className="text-[#8f8774] capitalize">· {v.sellerCategory.replace('_', ' ')}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${emailBadge.cls}`}>
                          {emailBadge.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#f5efe2]">
                        {v.sellerName} · <a href={`tel:+91${v.phone}`} className="font-mono text-[#ecc86e] hover:underline">{v.phone}</a>
                        {v.email ? <span className="text-[#b8b09c] font-normal"> · {v.email}</span> : null}
                      </p>
                      <p className="text-[#d4cbb8]">
                        {v.commoditiesSummary}
                        {v.quantity ? ` · ${v.quantity} ${v.unit || 'quintal'}` : ''} (~{v.estimatedTotalQuintals} Qtl)
                      </p>
                      {v.productDetails && (
                        <p className="text-[#b8b09c]">Details: {v.productDetails}</p>
                      )}
                      <p className="text-[#8f8774]">
                        {[v.address, v.village, v.district].filter(Boolean).join(', ') || 'Location not specified'}
                        {v.preferredDate ? ` · Preferred: ${v.preferredDate}` : ''}
                        {v.preferredTime ? ` (${v.preferredTime})` : ''}
                      </p>
                      {v.instructions && (
                        <p className="text-[#b8b09c]">Customer notes: {v.instructions}</p>
                      )}
                      {v.emailError && (
                        <p className="text-[11px] text-amber-300">Email note: {v.emailError}</p>
                      )}
                    </div>
                    {v.mapsUrl && (
                      <a
                        href={v.mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#ecc86e] hover:underline self-start shrink-0"
                      >
                        <MapPin className="w-4 h-4" />
                        Open in Google Maps
                      </a>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
                    <select
                      aria-label="Visit status"
                      value={v.status}
                      onChange={(e) => updateVisit(v, { status: e.target.value as VisitStatus })}
                      className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2] capitalize"
                    >
                      {['pending', 'confirmed', 'assigned', 'completed', 'cancelled', 'requested', 'scheduled', 'inspected', 'rejected'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Assign staff"
                      value={v.assignedStaffId || ''}
                      onChange={(e) => updateVisit(v, { assignedStaffId: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    >
                      <option value="">Assign Staff (Unassigned)</option>
                      {staffList.map((st) => (
                        <option key={st.uid} value={st.uid}>
                          {st.name} ({st.email})
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      aria-label="Scheduled date"
                      defaultValue={v.scheduledDate || v.preferredDate || ''}
                      onBlur={(e) => updateVisit(v, { scheduledDate: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    />
                    <input
                      type="number"
                      placeholder="Actual weight (Qtl)"
                      defaultValue={v.actualWeightQuintals ?? ''}
                      onBlur={(e) => updateVisit(v, { actualWeightQuintals: Number(e.target.value) || 0 })}
                      className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    />
                    <input
                      type="number"
                      placeholder="Final price (INR)"
                      defaultValue={v.finalNegotiatedPrice ?? ''}
                      onBlur={(e) => updateVisit(v, { finalNegotiatedPrice: Number(e.target.value) || 0 })}
                      className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Admin notes — saves on blur"
                      defaultValue={v.adminNotes || ''}
                      onBlur={(e) => updateVisit(v, { adminNotes: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    />
                    <input
                      type="text"
                      placeholder="Inspection notes (moisture, quality grade) — saves on blur"
                      defaultValue={v.inspectionNotes || ''}
                      onBlur={(e) => updateVisit(v, { inspectionNotes: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'quotations' ? (
        <div className="space-y-4">
          {quotations.map((q) => (
            <div key={q.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[#ecc86e]">{q.id} · {q.status.toUpperCase()}</p>
                <p className="text-sm font-medium text-[#f5efe2]">{q.customerName} — {q.commoditySummary}</p>
                <p className="text-xs text-[#b8b09c]">
                  {formatNumberIN(q.quantityQuintals, 2)} Qtl @ {formatINR(q.ratePerQuintal)}/Qtl · Total {formatINR(q.totalAmount)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadQuotationPdf(q)}
                  className="px-3 py-2 rounded-lg border border-[#d4a948]/40 text-xs text-[#ecc86e] cursor-pointer"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => convertQuoteToOrder(q)}
                  className="gold-button px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Convert to Order
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o.id} className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-mono text-[#ecc86e]">{o.id} · {o.orderType.toUpperCase()}</p>
                  <p className="text-sm font-medium text-[#f5efe2]">{o.customerName} — {o.commoditySummary}</p>
                </div>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#f5efe2]">{formatINR(o.totalAmount)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={o.orderStatus}
                  onChange={(e) => updateOrder(o, e.target.value as OrderStatus, o.paymentStatus)}
                  className="px-3 py-1.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                >
                  {['confirmed', 'pickup_scheduled', 'weighed', 'in_transit', 'delivered', 'cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={o.paymentStatus}
                  onChange={(e) => updateOrder(o, o.orderStatus, e.target.value as PaymentStatus)}
                  className="px-3 py-1.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-[#f5efe2]"
                >
                  {['pending', 'partial', 'paid'].map((s) => (
                    <option key={s} value={s}>Payment: {s}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => downloadOrderReceiptPdf(o)}
                  className="px-3 py-1.5 rounded-lg border border-[#d4a948]/40 text-[#ecc86e] cursor-pointer"
                >
                  Receipt PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'products' ? (
        <div className="space-y-6">
          <form onSubmit={saveProduct} className="bg-[#121614] border border-white/10 rounded-xl p-5 grid sm:grid-cols-4 gap-3">
            <input required placeholder="Product Name" value={prodName} onChange={(e) => setProdName(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input placeholder="Gujarati Name" value={prodGuj} onChange={(e) => setProdGuj(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <select value={prodCat} onChange={(e) => setProdCat(e.target.value as CommodityCategory)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]">
              <option value="gram">Gram</option>
              <option value="cumin">Cumin</option>
              <option value="groundnut">Groundnut</option>
              <option value="pulses">Pulses</option>
              <option value="other">Other</option>
            </select>
            <input placeholder="Variety" value={prodVar} onChange={(e) => setProdVar(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input placeholder="Grade" value={prodGrade} onChange={(e) => setProdGrade(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Rate / Quintal" value={prodRate} onChange={(e) => setProdRate(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <select value={prodAvail} onChange={(e) => setProdAvail(e.target.value as ProductAvailability)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]">
              <option value="in_stock">In Stock</option>
              <option value="seasonal">Seasonal</option>
              <option value="limited">Limited</option>
              <option value="on_request">On Request</option>
            </select>
            <button type="submit" className="gold-button py-2 px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Product
            </button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p: Product) => (
              <div key={p.id} className="bg-[#121614] border border-white/10 rounded-xl p-4 flex justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium text-[#f5efe2]">{p.name}</p>
                  <p className="text-[#b8b09c]">{p.variety} · {formatINR(p.indicativeRatePerQuintal)}/Qtl</p>
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteProduct(p.id)} className="text-red-400 p-1 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'market' ? (
        <div className="space-y-6">
          <form onSubmit={saveMarketRate} className="bg-[#121614] border border-white/10 rounded-xl p-5 grid sm:grid-cols-4 gap-3">
            <select value={rateCommodity} onChange={(e) => setRateCommodity(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]">
              {COMMODITY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.value}</option>)}
            </select>
            <input placeholder="Variety" value={rateVariety} onChange={(e) => setRateVariety(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input required placeholder="Market / APMC" value={rateMarket} onChange={(e) => setRateMarket(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input required placeholder="District" value={rateDistrict} onChange={(e) => setRateDistrict(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Min ₹/Qtl" value={rateMin} onChange={(e) => setRateMin(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Max ₹/Qtl" value={rateMax} onChange={(e) => setRateMax(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Modal ₹/Qtl" value={rateModal} onChange={(e) => setRateModal(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Previous ₹/Qtl" value={ratePrev} onChange={(e) => setRatePrev(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <input type="number" placeholder="Arrival MT" value={rateArrival} onChange={(e) => setRateArrival(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <select value={rateSourceType} onChange={(e) => setRateSourceType(e.target.value as RateSourceType)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]">
              <option value="manual_entry">Manual Entry (Verified)</option>
              <option value="api_feed">API Feed</option>
              <option value="demo_sample">Sample Reference</option>
            </select>
            <input placeholder="State" value={rateState} onChange={(e) => setRateState(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
            <button type="submit" className="gold-button py-2 px-4 rounded-lg text-xs font-semibold cursor-pointer">
              Save Mandi Rate
            </button>
          </form>

          <div className="space-y-2">
            {marketRates.map((r: MarketRate) => (
              <div key={r.id} className="bg-[#121614] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium text-[#f5efe2]">{r.commodity} — {r.market} ({r.district})</p>
                  <p className="text-[#b8b09c] font-mono tabular-nums">
                    Min {formatINR(r.minRate)} · Modal {formatINR(r.modalRate)} · Max {formatINR(r.maxRate)} · [{r.sourceType}]
                  </p>
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteMarketRate(r.id)} className="text-red-400 p-1 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'staff' ? (
        <div className="space-y-6">
          {isAdmin ? (
            <form onSubmit={addStaff} className="bg-[#121614] border border-white/10 rounded-xl p-5 grid sm:grid-cols-4 gap-3">
              <input required placeholder="Firebase User UID" value={staffUid} onChange={(e) => setStaffUid(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
              <input required placeholder="Staff Google Email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
              <input required placeholder="Staff Name" value={staffName} onChange={(e) => setStaffName(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
              <div className="flex gap-2">
                <input placeholder="Phone" value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]" />
                <button type="submit" className="gold-button px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer">Add</button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-[#b8b09c]">Only the business owner (Admin) can manage staff accounts.</p>
          )}
          <div className="space-y-2">
            {staffList.map((s) => (
              <div key={s.uid} className="bg-[#121614] border border-white/10 rounded-xl p-4 text-xs flex justify-between">
                <div>
                  <p className="font-medium text-[#f5efe2]">{s.name}</p>
                  <p className="text-[#b8b09c]">{s.email} · {s.phone || '—'}</p>
                </div>
                <span className="text-[#ecc86e]">{s.isActive ? 'Active' : 'Disabled'}</span>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'reports' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'Inquiries CSV Report',
              desc: 'Farmer, Mill Owner, and Buyer inquiries with total valuations.',
              onExport: () =>
                exportRowsToCSV(
                  'adarsh-traders-inquiries.csv',
                  ['ID', 'Type', 'Name', 'Phone', 'Village', 'District', 'Status', 'Total INR'],
                  inquiries.map((i) => [i.id, i.inquiryType, i.contactName, i.phone, i.village, i.district, i.status, i.totalEstimatedValue])
                ),
            },
            {
              title: 'Purchase & Sales Orders CSV',
              desc: 'Confirmed purchase and sales orders with payment status.',
              onExport: () =>
                exportRowsToCSV(
                  'adarsh-traders-orders.csv',
                  ['ID', 'Type', 'Party', 'Commodity', 'Qty Qtl', 'Rate/Qtl', 'Total INR', 'Order Status', 'Payment'],
                  orders.map((o) => [o.id, o.orderType, o.customerName, o.commoditySummary, o.finalQuantityQuintals, o.finalRatePerQuintal, o.totalAmount, o.orderStatus, o.paymentStatus])
                ),
            },
            {
              title: 'Visit Requests CSV',
              desc: 'All farm & mill inspection requests with email status and final weights.',
              onExport: () =>
                exportRowsToCSV(
                  'adarsh-traders-visits.csv',
                  ['ID', 'Category', 'Seller', 'Phone', 'Email', 'Village', 'District', 'Commodities', 'Est Qtl', 'Status', 'Email Status', 'Actual Qtl', 'Final Price'],
                  visits.map((v) => [v.id, v.sellerCategory, v.sellerName, v.phone, v.email, v.village, v.district, v.commoditiesSummary, v.estimatedTotalQuintals, v.status, v.emailStatus || 'pending', v.actualWeightQuintals, v.finalNegotiatedPrice])
                ),
            },
            {
              title: 'Customers Directory CSV',
              desc: 'Registered farmers, mill owners, and wholesale buyers.',
              onExport: () =>
                exportRowsToCSV(
                  'adarsh-traders-customers.csv',
                  ['UID', 'Name', 'Role', 'Phone', 'Email', 'Village', 'District', 'Company'],
                  customers.map((c) => [c.uid, c.displayName, c.role, c.phone, c.email, c.village, c.district, c.companyName])
                ),
            },
          ].map((r) => (
            <div key={r.title} className="bg-[#121614] border border-white/10 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="font-display text-base text-[#f5efe2]">{r.title}</h3>
                <p className="text-xs text-[#b8b09c] mt-1">{r.desc}</p>
              </div>
              <button
                type="button"
                onClick={r.onExport}
                className="gold-button px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          ))}
        </div>
      ) : (
        <form onSubmit={saveSettings} className="max-w-2xl bg-[#121614] border border-white/10 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-xl text-[#f5efe2]">Website Settings</h2>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Homepage Headline</label>
            <input value={setHeadline} onChange={(e) => setSetHeadline(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Subheadline</label>
            <input value={setSubheadline} onChange={(e) => setSetSubheadline(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Announcement Banner (Optional)</label>
            <input value={setBanner} onChange={(e) => setSetBanner(e.target.value)} placeholder="e.g. Groundnut procurement open at Bhanvad yard" className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
          </div>
          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Business Hours</label>
            <input value={setHours} onChange={(e) => setSetHours(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2]" />
          </div>
          <button type="submit" disabled={!isAdmin} className="gold-button px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50">
            Save Website Settings
          </button>
        </form>
      )}
    </div>
  );
}
