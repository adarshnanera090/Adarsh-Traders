import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Info,
  ArrowRight,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Download,
  BarChart3,
  Table2,
  Grid3X3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  ALL_GUJARAT_DISTRICT_NAMES,
  GUJARAT_REGIONS,
  PRIORITY_COMMODITIES,
} from '../constants/gujaratRegions';
import { useData } from '../contexts/DataContext';
import { MarketRate, PageRoute } from '../types/domain';
import {
  exportRowsToCSV,
  formatFirestoreTime,
  formatINR,
  formatSourceLabel,
  ratePerKgFromQuintal,
} from '../utils/calculations';
import {
  buildGujaratDistrictMatrix,
  deriveFilteredView,
  isGujaratState,
  sanitizeDependentFilters,
  type DistrictCountSummary,
  type DistrictMatrixRow,
  type MarketFilterState,
  type NormalizedMandiRecord,
  type OptionWithCount,
  type RejectedReasonDetail,
} from '../utils/marketPipeline';

interface LiveMarketPageProps {
  onNavigate: (page: PageRoute) => void;
}

type RateTab = 'gov' | 'manual' | 'sample';
type ViewMode = 'table' | 'compare' | 'matrix';

interface DateFetchSummary {
  date: string;
  totalUpstream: number;
  fetchedCount: number;
  pagesFetched: number;
  rawGujaratCount: number;
  approvedGujaratCount: number;
}

interface CommodityRowSummary {
  commodity: string;
  count: number;
  latestDate: string;
}

interface GujaratDiagnosticsInfo {
  apiHttpStatus: number;
  configured: boolean;
  resourceId: string;
  usedHistoryFallback?: boolean;
  keyLimitedWarning?: boolean;
  totalUpstream: number;
  totalRawRecordsFetched: number;
  pagesFetched: number;
  paginationComplete: boolean;
  totalRawGujaratRecords: number;
  gujaratAfterNormalization: number;
  gujaratAfterCommodityFiltering: number;
  finalGujaratRecordsReturned: number;
  allDatesApprovedCount: number;
  datesFound: DateFetchSummary[];
  actualReportDates: string[];
  rowsPerCommodity: CommodityRowSummary[];
  rejectedByReason: RejectedReasonDetail[];
  actualGujaratDistricts: string[];
  actualGujaratMarkets: string[];
  gujaratDistrictBreakdown: DistrictCountSummary[];
  historyDatesStored: string[];
  cacheStatus: string;
  cacheAgeSeconds: number;
  cacheTtlSeconds: number;
  datasetUpdatedAt: string | null;
  lastFetchedAt: string | null;
}

interface GujaratMarketApiResponse {
  ok?: boolean;
  configured?: boolean;
  resourceId?: string;
  usedHistoryFallback?: boolean;
  keyLimitedWarning?: boolean;
  totalUpstream?: number;
  scannedRecords?: number;
  gujaratApprovedCount?: number;
  gujaratRawCount?: number;
  pagesFetched?: number;
  isComplete?: boolean;
  cached?: boolean;
  cacheAgeSeconds?: number;
  datasetUpdatedAt?: string | null;
  updatedAt?: string;
  errorCode?: string;
  message?: string;
  districtMatrix?: DistrictMatrixRow[];
  diagnostics?: GujaratDiagnosticsInfo;
  records?: NormalizedMandiRecord[];
}

const DEFAULT_GUJARAT_FILTERS: MarketFilterState = {
  state: 'Gujarat',
  region: 'all',
  commodity: 'all',
  district: 'all',
  market: 'all',
  variety: 'all',
  grade: 'all',
  date: 'all',
  search: '',
};

const PAGE_STEP = 50;

function buildLocalOptionCounts(
  rows: MarketRate[],
  picker: (r: MarketRate) => string
): OptionWithCount[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const val = picker(r);
    if (!val) continue;
    map.set(val, (map.get(val) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value));
}

export function LiveMarketPage({ onNavigate }: LiveMarketPageProps) {
  const { marketRates, refreshPublicData } = useData();
  const [activeTab, setActiveTab] = useState<RateTab>('gov');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [filters, setFilters] = useState<MarketFilterState>(DEFAULT_GUJARAT_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [compareCommodity, setCompareCommodity] = useState<string>(
    PRIORITY_COMMODITIES[0].canonical
  );
  const [compareSortDir, setCompareSortDir] = useState<'asc' | 'desc'>('desc');
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const [gujaratGovRecords, setGujaratGovRecords] = useState<NormalizedMandiRecord[]>([]);
  const [serverMatrix, setServerMatrix] = useState<DistrictMatrixRow[]>([]);
  const [diagnostics, setDiagnostics] = useState<GujaratDiagnosticsInfo | null>(null);
  const [govConfigured, setGovConfigured] = useState<boolean>(true);
  const [govLoading, setGovLoading] = useState(true);
  const [govError, setGovError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const manualRates = useMemo(
    () => marketRates.filter((r) => r.sourceType === 'manual_entry'),
    [marketRates]
  );

  const sampleRates = useMemo(
    () => marketRates.filter((r) => r.sourceType === 'demo_sample'),
    [marketRates]
  );

  const fetchGujaratGovernmentDataset = useCallback(async (forceRefresh: boolean) => {
    setGovLoading(true);
    setSyncing(forceRefresh);
    setGovError(null);
    if (forceRefresh) setSyncMessage(null);

    try {
      const params = new URLSearchParams({ state: 'Gujarat', limit: '2000' });
      if (forceRefresh) params.set('refresh', '1');
      const res = await fetch(`/api/market-prices?${params.toString()}`);

      let data: GujaratMarketApiResponse;
      try {
        data = (await res.json()) as GujaratMarketApiResponse;
      } catch {
        setGujaratGovRecords([]);
        setServerMatrix([]);
        setDiagnostics(null);
        setGovError(
          'Official Gujarat market data is currently unavailable: received an invalid response from the server.'
        );
        return;
      }

      if (!res.ok || data.ok === false || !data.configured) {
        setGovConfigured(Boolean(data.configured));
        setGujaratGovRecords([]);
        setServerMatrix([]);
        setDiagnostics(null);
        setGovError(
          data.message ||
            'Official Gujarat market data is currently unavailable. Please check server configuration or add rates under Admin Entered.'
        );
        return;
      }

      const rawRecords = Array.isArray(data.records) ? data.records : [];
      const strictGujaratOnly = rawRecords.filter((r) => r && isGujaratState(r.state));

      setGovConfigured(true);
      setGujaratGovRecords(strictGujaratOnly);
      setServerMatrix(
        Array.isArray(data.districtMatrix)
          ? data.districtMatrix
          : buildGujaratDistrictMatrix(strictGujaratOnly)
      );
      setDiagnostics(data.diagnostics || null);
      setFilters((prev) =>
        sanitizeDependentFilters(strictGujaratOnly, { ...prev, state: 'Gujarat' })
      );

      if (forceRefresh) {
        setSyncMessage(
          strictGujaratOnly.length > 0
            ? `Refreshed Gujarat official feed: ${strictGujaratOnly.length} approved Gujarat records across ${data.diagnostics?.actualGujaratDistricts?.length ?? 0} districts.`
            : 'Refreshed Gujarat official feed: 0 approved dry whole-commodity records found.'
        );
      }
    } catch {
      setGujaratGovRecords([]);
      setServerMatrix([]);
      setDiagnostics(null);
      setGovError(
        'Official Gujarat market data is currently unavailable: unable to reach the market price API proxy.'
      );
    } finally {
      setGovLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void fetchGujaratGovernmentDataset(false);
  }, [fetchGujaratGovernmentDataset]);

  const govView = useMemo(
    () => deriveFilteredView(gujaratGovRecords, { ...filters, state: 'Gujarat' }),
    [gujaratGovRecords, filters]
  );

  // Separate filtering for Admin Entered / Sample tabs
  const localRates = activeTab === 'manual' ? manualRates : sampleRates;
  const localCommodityCounts = useMemo(
    () => buildLocalOptionCounts(localRates, (r) => r.commodity),
    [localRates]
  );
  const localDistrictCounts = useMemo(
    () =>
      buildLocalOptionCounts(
        localRates.filter((r) => filters.commodity === 'all' || r.commodity === filters.commodity),
        (r) => r.district
      ),
    [localRates, filters.commodity]
  );
  const localMarketCounts = useMemo(
    () =>
      buildLocalOptionCounts(
        localRates.filter(
          (r) =>
            (filters.commodity === 'all' || r.commodity === filters.commodity) &&
            (filters.district === 'all' || r.district === filters.district)
        ),
        (r) => r.market
      ),
    [localRates, filters.commodity, filters.district]
  );
  const localVarietyCounts = useMemo(
    () => buildLocalOptionCounts(localRates, (r) => r.variety || ''),
    [localRates]
  );
  const localGradeCounts = useMemo(
    () => buildLocalOptionCounts(localRates, (r) => r.grade || ''),
    [localRates]
  );
  const localDateCounts = useMemo(
    () => buildLocalOptionCounts(localRates, (r) => r.arrivalDate || ''),
    [localRates]
  );

  const filteredLocalRates = useMemo(() => {
    const q = (filters.search || '').trim().toLowerCase();
    return localRates.filter((r) => {
      if (filters.commodity !== 'all' && r.commodity !== filters.commodity) return false;
      if (filters.district !== 'all' && r.district !== filters.district) return false;
      if (filters.market !== 'all' && r.market !== filters.market) return false;
      if (filters.variety !== 'all' && (r.variety || '') !== filters.variety) return false;
      if (filters.grade !== 'all' && (r.grade || '') !== filters.grade) return false;
      if (filters.date !== 'all' && (r.arrivalDate || '') !== filters.date) return false;
      if (
        q &&
        !`${r.commodity} ${r.variety || ''} ${r.grade || ''} ${r.market} ${r.district} ${r.state}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [localRates, filters]);

  const isGovTab = activeTab === 'gov';

  const allMatchingRows: MarketRate[] = useMemo(() => {
    if (!isGovTab) return filteredLocalRates;
    return govView.filteredRecords.map((rec) => ({
      id: rec.id,
      commodity: rec.commodity,
      officialCommodity: rec.officialCommodity,
      commodityCategory: rec.commodityCategory,
      variety: rec.variety,
      grade: rec.grade,
      market: rec.market,
      district: rec.district,
      state: rec.state,
      minRate: Number(rec.minPrice ?? 0),
      maxRate: Number(rec.maxPrice ?? 0),
      modalRate: Number(rec.modalPrice ?? 0),
      arrivalDate: rec.arrivalDate,
      sourceType: 'api_feed',
      sourceName: rec.sourceName,
      updatedAt: diagnostics?.lastFetchedAt || undefined,
    }));
  }, [isGovTab, filteredLocalRates, govView.filteredRecords, diagnostics?.lastFetchedAt]);

  const displayedRows = useMemo(
    () => allMatchingRows.slice(0, visibleCount),
    [allMatchingRows, visibleCount]
  );

  // Price Comparison: same commodity across Gujarat districts, sorted by modal price
  const comparisonRows = useMemo(() => {
    const byDistrict = new Map<
      string,
      {
        district: string;
        region: string;
        bestMarket: string;
        minPrice: number;
        modalAvg: number;
        maxPrice: number;
        latestDate: string;
        count: number;
        modalSum: number;
      }
    >();
    const matching = gujaratGovRecords.filter((r) => r.commodity === compareCommodity);
    for (const r of matching) {
      const mPrice = r.modalPrice ?? 0;
      if (mPrice <= 0) continue;
      const existing = byDistrict.get(r.district);
      if (!existing) {
        byDistrict.set(r.district, {
          district: r.district,
          region: r.region || 'Other',
          bestMarket: r.market,
          minPrice: r.minPrice ?? mPrice,
          modalAvg: mPrice,
          maxPrice: r.maxPrice ?? mPrice,
          latestDate: r.arrivalDate,
          count: 1,
          modalSum: mPrice,
        });
      } else {
        existing.count += 1;
        existing.modalSum += mPrice;
        existing.modalAvg = Math.round(existing.modalSum / existing.count);
        if (r.minPrice && r.minPrice < existing.minPrice) existing.minPrice = r.minPrice;
        if (r.maxPrice && r.maxPrice > existing.maxPrice) existing.maxPrice = r.maxPrice;
        if (mPrice > existing.modalAvg) existing.bestMarket = r.market;
      }
    }
    const list = Array.from(byDistrict.values());
    list.sort((a, b) =>
      compareSortDir === 'desc' ? b.modalAvg - a.modalAvg : a.modalAvg - b.modalAvg
    );
    return list;
  }, [gujaratGovRecords, compareCommodity, compareSortDir]);

  const updateFilter = (patch: Partial<MarketFilterState>) => {
    setVisibleCount(PAGE_STEP);
    setFilters((prev) => {
      const merged: MarketFilterState = { ...prev, ...patch, state: 'Gujarat' };
      if (!isGovTab) return merged;
      return sanitizeDependentFilters(gujaratGovRecords, merged);
    });
  };

  const resetSecondaryFilters = () => {
    setVisibleCount(PAGE_STEP);
    setFilters(DEFAULT_GUJARAT_FILTERS);
  };

  const handleTabChange = (tab: RateTab) => {
    setActiveTab(tab);
    setVisibleCount(PAGE_STEP);
    setViewMode('table');
    setFilters(DEFAULT_GUJARAT_FILTERS);
  };

  const handleExportCsv = () => {
    exportRowsToCSV(
      `adarsh-traders-${activeTab}-rates-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Commodity',
        'Official Commodity',
        'Variety',
        'Grade',
        'Market / APMC',
        'District',
        'State',
        'Min (INR/Qtl)',
        'Max (INR/Qtl)',
        'Modal (INR/Qtl)',
        'Per Kg (INR)',
        'Report Date',
        'Source',
      ],
      allMatchingRows.map((r) => [
        r.commodity,
        r.officialCommodity || r.commodity,
        r.variety || '',
        r.grade || '',
        r.market,
        r.district,
        r.state,
        r.minRate,
        r.maxRate,
        r.modalRate,
        ratePerKgFromQuintal(r.modalRate),
        r.arrivalDate || '',
        formatSourceLabel(r.sourceType),
      ])
    );
  };

  const hasActiveFilters =
    (filters.region && filters.region !== 'all') ||
    filters.commodity !== 'all' ||
    filters.district !== 'all' ||
    filters.market !== 'all' ||
    filters.variety !== 'all' ||
    filters.grade !== 'all' ||
    filters.date !== 'all' ||
    (filters.search || '').trim().length > 0;

  const checkBackendFeed = async () => {
    await Promise.all([fetchGujaratGovernmentDataset(true), refreshPublicData()]);
  };

  const chartData = displayedRows.slice(0, 6).map((r) => ({
    label: `${r.commodity.split('/')[0].trim()} (${r.market.replace(' APMC', '')})`,
    Min: r.minRate,
    Modal: r.modalRate,
    Max: r.maxRate,
  }));

  const commodityCounts = isGovTab ? govView.options.commodityCounts : localCommodityCounts;
  const districtCounts = isGovTab ? govView.options.districtCounts : localDistrictCounts;
  const districtsWithDataSet = useMemo(
    () => new Set(districtCounts.map((d) => d.value)),
    [districtCounts]
  );
  const noDataDistricts = useMemo(
    () =>
      isGovTab
        ? ALL_GUJARAT_DISTRICT_NAMES.filter((d) => !districtsWithDataSet.has(d))
        : [],
    [isGovTab, districtsWithDataSet]
  );
  const marketCounts = isGovTab ? govView.options.marketCounts : localMarketCounts;
  const varietyCounts = isGovTab ? govView.options.varietyCounts : localVarietyCounts;
  const gradeCounts = isGovTab ? govView.options.gradeCounts : localGradeCounts;
  const dateCounts = isGovTab ? govView.options.reportDateCounts : localDateCounts;

  const govTabCount = activeTab === 'gov' ? allMatchingRows.length : gujaratGovRecords.length;
  const manualTabCount = activeTab === 'manual' ? allMatchingRows.length : manualRates.length;
  const sampleTabCount = activeTab === 'sample' ? allMatchingRows.length : sampleRates.length;

  const gujaratNoApprovedData =
    isGovTab && !govLoading && !govError && govView.counts.gujaratApproved === 0;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs text-[#d4a948] font-medium mb-2">
            Gujarat Agricultural Mandi Rates
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
            Live Market & Reference Rates
          </h1>
          <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
            Official Agmarknet prices covering Groundnut, Chana, Dhaniya, Jeera, and other whole crops across all Gujarat districts and APMCs. Priority commodities and Saurashtra mandis appear first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {allMatchingRows.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2.5 rounded-lg border border-white/15 text-xs font-medium text-[#d4cbb8] hover:border-[#d4a948]/40 hover:text-[#ecc86e] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={checkBackendFeed}
            disabled={syncing || govLoading}
            className="px-4 py-2.5 rounded-lg border border-[#d4a948]/40 text-xs font-medium text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing || govLoading ? 'animate-spin' : ''}`} />
            Refresh Mandi Feed
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sell')}
            className="gold-button px-4 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Sell With These Rates
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Separated Data Source Switcher + View Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleTabChange('gov')}
          className={`px-4 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
            activeTab === 'gov'
              ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#ecc86e]'
              : 'bg-[#121614] border-white/10 text-[#b8b09c] hover:text-[#f5efe2] hover:border-white/25'
          }`}
        >
          Government Mandi (Gujarat Only) · {govTabCount}
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('manual')}
          className={`px-4 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
            activeTab === 'manual'
              ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#ecc86e]'
              : 'bg-[#121614] border-white/10 text-[#b8b09c] hover:text-[#f5efe2] hover:border-white/25'
          }`}
        >
          Admin Entered · {manualTabCount}
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('sample')}
          className={`px-4 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
            activeTab === 'sample'
              ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#ecc86e]'
              : 'bg-[#121614] border-white/10 text-[#b8b09c] hover:text-[#f5efe2] hover:border-white/25'
          }`}
        >
          Sample / Demo Reference · {sampleTabCount}
        </button>

        {isGovTab && (
          <div className="sm:ml-auto flex items-center gap-1 bg-[#121614] border border-white/10 rounded-lg p-1">
            {[
              { id: 'table' as const, label: 'Table', Icon: Table2 },
              { id: 'compare' as const, label: 'Price Comparison', Icon: BarChart3 },
              { id: 'matrix' as const, label: 'District Matrix', Icon: Grid3X3 },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === id
                    ? 'bg-[#d4a948]/20 text-[#ecc86e]'
                    : 'text-[#b8b09c] hover:text-[#f5efe2]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Priority Commodity Chips + Region Quick Filters */}
      {isGovTab && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8f8774] mr-1">Priority:</span>
            <button
              type="button"
              onClick={() => updateFilter({ commodity: 'all' })}
              className={`px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                filters.commodity === 'all'
                  ? 'bg-[#d4a948]/20 border-[#d4a948] text-[#ecc86e]'
                  : 'bg-[#121614] border-white/10 text-[#b8b09c] hover:border-white/25'
              }`}
            >
              All
            </button>
            {PRIORITY_COMMODITIES.map((pc) => {
              const count = gujaratGovRecords.filter((r) => r.commodity === pc.canonical).length;
              const active = filters.commodity === pc.canonical;
              return (
                <button
                  key={pc.key}
                  type="button"
                  onClick={() =>
                    updateFilter({ commodity: active ? 'all' : pc.canonical })
                  }
                  className={`px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                    active
                      ? 'bg-[#d4a948]/20 border-[#d4a948] text-[#ecc86e]'
                      : 'bg-[#121614] border-white/10 text-[#d4cbb8] hover:border-[#d4a948]/50'
                  }`}
                >
                  {pc.label}{' '}
                  <span className="font-mono text-[#ecc86e]">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8f8774] mr-1">Region:</span>
            <button
              type="button"
              onClick={() => updateFilter({ region: 'all', district: 'all', market: 'all' })}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                !filters.region || filters.region === 'all'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#121614] border-white/10 text-[#b8b09c]'
              }`}
            >
              All
            </button>
            {GUJARAT_REGIONS.map((reg) => {
              const active = filters.region === reg;
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() =>
                    updateFilter({
                      region: active ? 'all' : reg,
                      district: 'all',
                      market: 'all',
                    })
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    active
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#121614] border-white/10 text-[#b8b09c] hover:text-[#f5efe2]'
                  }`}
                >
                  {reg}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Status + Diagnostics Card */}
      <div className="p-4 rounded-xl bg-[#121614] border border-[#d4a948]/30 space-y-3 text-xs text-[#d4cbb8]">
        <div className="flex items-start gap-3">
          {isGovTab &&
          (govError ||
            gujaratNoApprovedData ||
            diagnostics?.usedHistoryFallback ||
            diagnostics?.keyLimitedWarning) ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
          )}
          <div className="flex-1 space-y-1.5">
            {isGovTab && (
              <>
                <p>
                  <strong className="text-[#f5efe2]">Gujarat Official Feed Status:</strong>{' '}
                  {govLoading
                    ? 'Fetching latest official Gujarat APMC prices from data.gov.in...'
                    : govError
                      ? govError
                      : diagnostics?.keyLimitedWarning
                        ? 'Incomplete fetch detected (current API key appears rate/row-limited to 10 rows/request). Replace with a full-access personal data.gov.in key in .env to fetch all Gujarat APMCs. Incomplete results are NOT cached.'
                        : gujaratNoApprovedData
                          ? 'No official Gujarat dry whole-commodity records found in the recent lookback window.'
                          : `Showing ${displayedRows.length} of ${allMatchingRows.length} matching records (${govView.counts.gujaratApproved} total across ${govView.options.districts.length} districts and ${govView.options.markets.length} APMCs)${
                              diagnostics?.usedHistoryFallback
                                ? ' · Serving saved 30-day official history snapshot'
                                : diagnostics?.cacheStatus === 'hit'
                                  ? ` · Cached (${diagnostics.cacheAgeSeconds}s old, 45m TTL)`
                                  : ' · Fresh complete fetch'
                            }.`}
                </p>

                {!govLoading && diagnostics && govConfigured && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#b8b09c]">
                    <span>
                      Resource:{' '}
                      <strong className="text-[#d4cbb8] font-mono">{diagnostics.resourceId}</strong>
                    </span>
                    <span>
                      HTTP:{' '}
                      <strong className="text-emerald-400 font-mono">
                        {diagnostics.apiHttpStatus}
                      </strong>
                    </span>
                    <span>
                      Raw Gujarat:{' '}
                      <strong className="text-[#f5efe2] font-mono tabular-nums">
                        {diagnostics.totalRawGujaratRecords.toLocaleString('en-IN')}
                      </strong>
                    </span>
                    <span>
                      Approved:{' '}
                      <strong className="text-[#ecc86e] font-mono tabular-nums">
                        {diagnostics.gujaratAfterCommodityFiltering}
                      </strong>
                    </span>
                    <span>
                      Complete:{' '}
                      <strong
                        className={
                          diagnostics.paginationComplete ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        {diagnostics.paginationComplete ? 'Yes' : 'No (partial)'}
                      </strong>
                    </span>
                    <span>
                      Last fetch:{' '}
                      <strong className="text-[#d4cbb8] font-mono">
                        {diagnostics.lastFetchedAt
                          ? formatFirestoreTime(diagnostics.lastFetchedAt)
                          : '—'}
                      </strong>
                    </span>
                  </div>
                )}
              </>
            )}

            {activeTab === 'manual' && (
              <p>
                <strong className="text-[#f5efe2]">Data Source Status:</strong> Admin Entered rates stored in Firestore (strictly separate from official Agmarknet live feeds).
              </p>
            )}
            {activeTab === 'sample' && (
              <p>
                <strong className="text-[#f5efe2]">Data Source Status:</strong> Explicitly labeled SAMPLE / DEMO REFERENCE DATA (NOT live Agmarknet government prices).
              </p>
            )}
            {syncMessage && <p className="text-[#ecc86e]">{syncMessage}</p>}
          </div>

          {isGovTab && diagnostics && govConfigured && (
            <button
              type="button"
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/15 text-[11px] text-[#d4cbb8] hover:border-[#d4a948]/50 hover:text-[#ecc86e] cursor-pointer"
            >
              Gujarat Diagnostics
              {showDiagnostics ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        {isGovTab && showDiagnostics && diagnostics && (
          <div className="pt-3 border-t border-white/10 space-y-4 text-[11px] text-[#b8b09c]">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-[#f5efe2] font-medium">Resource, Dates Found & 30-Day History</p>
                <p>
                  Resource: <span className="font-mono text-[#d4cbb8]">{diagnostics.resourceId}</span> ·
                  Cache: <span className="font-mono">{diagnostics.cacheStatus}</span> (
                  {diagnostics.cacheAgeSeconds}s / {Math.round(diagnostics.cacheTtlSeconds / 60)}m) ·
                  History stored:{' '}
                  <span className="font-mono text-[#d4cbb8]">
                    {diagnostics.historyDatesStored.join(', ') || 'None'}
                  </span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diagnostics.datesFound.map((d) => (
                    <span
                      key={d.date}
                      className={`px-2 py-0.5 rounded border font-mono ${
                        d.approvedGujaratCount > 0
                          ? 'border-[#d4a948]/50 bg-[#d4a948]/10 text-[#ecc86e]'
                          : 'border-white/10 bg-[#181d1a] text-[#8f8774]'
                      }`}
                    >
                      {d.date}: {d.approvedGujaratCount} approved / {d.rawGujaratCount} raw
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[#f5efe2] font-medium">
                  Rows Per Commodity ({diagnostics.rowsPerCommodity.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diagnostics.rowsPerCommodity.map((item) => (
                    <span
                      key={item.commodity}
                      className="px-2 py-0.5 rounded border border-white/15 bg-[#181d1a] text-[#f5efe2] font-mono"
                    >
                      {item.commodity}: <span className="text-[#ecc86e]">{item.count}</span>{' '}
                      <span className="text-[#8f8774]">({item.latestDate})</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {diagnostics.rejectedByReason.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                <p className="text-[#f5efe2] font-medium">Rows Rejected Per Reason</p>
                {diagnostics.rejectedByReason.map((item) => (
                  <div
                    key={item.reason}
                    className="p-2 rounded-lg bg-[#181d1a] border border-white/10 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d4cbb8] font-medium">{item.reason}</span>
                      <span className="font-mono text-[#ecc86e] shrink-0">
                        {item.count.toLocaleString('en-IN')}
                      </span>
                    </div>
                    {item.commodities.length > 0 && (
                      <p className="text-[10px] text-[#8f8774] leading-relaxed">
                        {item.commodities.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters Row (shown in Table View and non-gov tabs) */}
      {(!isGovTab || viewMode === 'table') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Commodity"
            value={filters.commodity}
            onChange={(e) => updateFilter({ commodity: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">All Commodities ({commodityCounts.length})</option>
            {commodityCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
          </select>

          <select
            aria-label="District"
            value={filters.district}
            onChange={(e) => updateFilter({ district: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">All Gujarat Districts ({districtCounts.length} with data)</option>
            {districtCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
            {isGovTab && noDataDistricts.length > 0 && (
              <optgroup label={`No data in current feed (${noDataDistricts.length} districts)`}>
                {noDataDistricts.map((d) => (
                  <option key={d} value={d}>
                    {d} (0)
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <select
            aria-label="Market"
            value={filters.market}
            onChange={(e) => updateFilter({ market: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">
              {filters.district === 'all'
                ? `All Markets / Mandis (${marketCounts.length})`
                : `All Markets in ${filters.district} (${marketCounts.length})`}
            </option>
            {marketCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Variety"
            value={filters.variety}
            onChange={(e) => updateFilter({ variety: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">All Varieties ({varietyCounts.length})</option>
            {varietyCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Grade"
            value={filters.grade}
            onChange={(e) => updateFilter({ grade: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">All Grades ({gradeCounts.length})</option>
            {gradeCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Report Date"
            value={filters.date}
            onChange={(e) => updateFilter({ date: e.target.value })}
            className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
          >
            <option value="all">All Report Dates ({dateCounts.length})</option>
            {dateCounts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </option>
            ))}
          </select>

          <div className="sm:col-span-2 flex gap-2">
            <input
              value={filters.search || ''}
              onChange={(e) => updateFilter({ search: e.target.value })}
              placeholder="Search commodity, variety, Gujarat APMC or district..."
              className="flex-1 min-w-0 px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetSecondaryFilters}
                title="Reset filters"
                className="px-3 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#ecc86e] hover:bg-white/5 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* VIEW 1: Main Market Rates Table */}
      {(!isGovTab || viewMode === 'table') && (
        <>
          <div className="bg-[#121614] border border-white/10 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[940px]">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] text-[#b8b09c] bg-[#181d1a]">
                    <th className="py-3 px-4 font-medium">Commodity & Variety</th>
                    <th className="py-3 px-4 font-medium">Market / District</th>
                    <th className="py-3 px-4 font-medium text-right">Min (₹/Qtl)</th>
                    <th className="py-3 px-4 font-medium text-right">Max (₹/Qtl)</th>
                    <th className="py-3 px-4 font-medium text-right">Modal (₹/Qtl)</th>
                    <th className="py-3 px-4 font-medium text-right">Per Kg</th>
                    {isGovTab ? (
                      <>
                        <th className="py-3 px-4 font-medium">Grade</th>
                        <th className="py-3 px-4 font-medium">Report Date</th>
                      </>
                    ) : (
                      <>
                        <th className="py-3 px-4 font-medium text-right">Movement</th>
                        <th className="py-3 px-4 font-medium text-right">Arrival (MT)</th>
                      </>
                    )}
                    <th className="py-3 px-4 font-medium">Source & Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {displayedRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 px-4 text-center text-[#b8b09c] space-y-2">
                        {isGovTab && govLoading ? (
                          <p>Fetching official Gujarat APMC mandi prices...</p>
                        ) : isGovTab && govError ? (
                          <p>{govError}</p>
                        ) : isGovTab && (filters.district !== 'all' || filters.market !== 'all' || filters.commodity !== 'all') ? (
                          <div className="space-y-1.5 max-w-xl mx-auto">
                            <p className="text-[#f5efe2] font-medium">
                              No Agmarknet report from{' '}
                              {filters.market !== 'all'
                                ? filters.market
                                : filters.district !== 'all'
                                  ? filters.district
                                  : 'Gujarat'}{' '}
                              for {filters.commodity !== 'all' ? filters.commodity : 'this selection'} in the last 5 days.
                            </p>
                            <p className="text-[11px] text-[#8f8774]">
                              Try clearing a filter or check the <strong className="text-[#d4cbb8]">District Matrix</strong> view to see which Gujarat districts have official reports.
                            </p>
                          </div>
                        ) : gujaratNoApprovedData ? (
                          <p>
                            No official Gujarat trading commodity rows available yet. Use{' '}
                            <strong className="text-[#d4cbb8]">Admin Entered</strong> for manual daily rates.
                          </p>
                        ) : (
                          <p>No market records match the selected filters.</p>
                        )}
                      </td>
                    </tr>
                  ) : (
                    displayedRows.map((rate) => {
                      const diff = rate.previousRate ? rate.modalRate - rate.previousRate : 0;
                      const up = diff >= 0;
                      return (
                        <tr key={rate.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#f5efe2]">{rate.commodity}</p>
                            <p className="text-[11px] text-[#8f8774]">
                              {rate.variety || 'Standard'}
                              {isGovTab &&
                              rate.officialCommodity &&
                              rate.officialCommodity !== rate.commodity
                                ? ` · ${rate.officialCommodity}`
                                : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="text-[#d4cbb8]">{rate.market}</p>
                            <p className="text-[11px] text-[#8f8774]">
                              {rate.district}, {rate.state}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                            {rate.minRate > 0 ? formatINR(rate.minRate) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                            {rate.maxRate > 0 ? formatINR(rate.maxRate) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#ecc86e]">
                            {rate.modalRate > 0 ? formatINR(rate.modalRate) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#d4cbb8]">
                            {rate.modalRate > 0 ? `₹${ratePerKgFromQuintal(rate.modalRate)}` : '—'}
                          </td>
                          {isGovTab ? (
                            <>
                              <td className="py-3.5 px-4 text-[#b8b09c]">{rate.grade || '—'}</td>
                              <td className="py-3.5 px-4 text-[#d4cbb8]">
                                {rate.arrivalDate ? (
                                  <span className="font-mono tabular-nums whitespace-nowrap">
                                    Last reported: {rate.arrivalDate}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                                <span
                                  className={`inline-flex items-center justify-end gap-1 ${
                                    up ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {up ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : (
                                    <TrendingDown className="w-3 h-3" />
                                  )}
                                  {diff >= 0 ? `+${diff}` : diff}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                                {rate.arrivalTonnes ?? '—'}
                              </td>
                            </>
                          )}
                          <td className="py-3.5 px-4">
                            <p className="text-[#d4cbb8]">{formatSourceLabel(rate.sourceType)}</p>
                            <p className="text-[11px] text-[#8f8774]">
                              {rate.updatedAt
                                ? formatFirestoreTime(rate.updatedAt)
                                : 'Sample Baseline'}
                            </p>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination / Load More */}
          {allMatchingRows.length > displayedRows.length && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                className="px-5 py-2.5 rounded-lg border border-[#d4a948]/40 text-xs font-medium text-[#ecc86e] hover:bg-[#d4a948]/10 cursor-pointer"
              >
                Load More ({allMatchingRows.length - displayedRows.length} remaining)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(allMatchingRows.length)}
                className="px-4 py-2.5 rounded-lg border border-white/15 text-xs font-medium text-[#d4cbb8] hover:bg-white/5 cursor-pointer"
              >
                Show All ({allMatchingRows.length})
              </button>
            </div>
          )}
        </>
      )}

      {/* VIEW 2: Price Comparison Across Gujarat Districts */}
      {isGovTab && viewMode === 'compare' && (
        <div className="bg-[#121614] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg text-[#f5efe2]">
                Gujarat District Price Comparison
              </h2>
              <p className="text-xs text-[#b8b09c]">
                Average modal price per quintal across districts for the selected commodity.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={compareCommodity}
                onChange={(e) => setCompareCommodity(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#0b0d0c] border border-white/15 text-xs text-[#f5efe2]"
              >
                {Array.from(new Set(gujaratGovRecords.map((r) => r.commodity)))
                  .sort()
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setCompareSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className="px-3 py-2 rounded-lg border border-white/15 text-xs text-[#ecc86e] cursor-pointer"
              >
                Sort: {compareSortDir === 'desc' ? 'Highest Modal ↓' : 'Lowest Modal ↑'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px] text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-[#b8b09c] bg-[#181d1a]">
                  <th className="py-2.5 px-4 font-medium">District</th>
                  <th className="py-2.5 px-4 font-medium">Region</th>
                  <th className="py-2.5 px-4 font-medium">Key APMC</th>
                  <th className="py-2.5 px-4 font-medium text-right">Min (₹/Qtl)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Avg Modal (₹/Qtl)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Max (₹/Qtl)</th>
                  <th className="py-2.5 px-4 font-medium">Last Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {comparisonRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#b8b09c]">
                      No Gujarat records available for {compareCommodity}.
                    </td>
                  </tr>
                ) : (
                  comparisonRows.map((row) => (
                    <tr key={row.district} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-[#f5efe2] font-medium">
                        {row.district} <span className="text-[#8f8774] font-mono">({row.count})</span>
                      </td>
                      <td className="py-3 px-4 text-[#b8b09c]">{row.region}</td>
                      <td className="py-3 px-4 text-[#d4cbb8]">{row.bestMarket}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                        {formatINR(row.minPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#ecc86e]">
                        {formatINR(row.modalAvg)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                        {formatINR(row.maxPrice)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#d4cbb8]">{row.latestDate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: Honest 33 Gujarat Districts × 4 Priority Commodities Matrix */}
      {isGovTab && viewMode === 'matrix' && (
        <div className="bg-[#121614] border border-white/10 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-white/10">
            <h2 className="font-display text-lg text-[#f5efe2]">
              All 33 Gujarat Districts × Priority Commodities Matrix
            </h2>
            <p className="text-xs text-[#b8b09c] mt-0.5">
              Modal price (₹/Qtl), key APMC, and latest official report date — or honestly marked &quot;No record in source&quot;.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px] text-[11px]">
              <thead>
                <tr className="border-b border-white/10 bg-[#181d1a] text-[#b8b09c]">
                  <th className="py-2.5 px-3 font-medium">District</th>
                  <th className="py-2.5 px-3 font-medium">Region</th>
                  <th className="py-2.5 px-3 font-medium">Groundnut</th>
                  <th className="py-2.5 px-3 font-medium">Chana (Gram)</th>
                  <th className="py-2.5 px-3 font-medium">Dhaniya (Seed)</th>
                  <th className="py-2.5 px-3 font-medium">Jeera (Cumin)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {serverMatrix.map((row) => (
                  <tr key={row.district} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-medium text-[#f5efe2]">{row.district}</td>
                    <td className="py-2.5 px-3 text-[#8f8774]">{row.region}</td>
                    {(['groundnut', 'chana', 'dhaniya', 'jeera'] as const).map((key) => {
                      const cell = row.commodities[key];
                      return (
                        <td key={key} className="py-2.5 px-3">
                          {cell ? (
                            <div>
                              <span className="font-mono font-semibold text-[#ecc86e]">
                                {cell.modalPrice ? formatINR(cell.modalPrice) : '—'}
                              </span>
                              <p className="text-[10px] text-[#b8b09c] truncate max-w-[160px]">
                                {cell.markets[0]}
                                {cell.markets.length > 1 ? ` +${cell.markets.length - 1}` : ''} ·{' '}
                                {cell.latestDate}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[#696356]">No record in source</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Min / Modal / Max Comparison Chart (Table View) */}
      {(!isGovTab || viewMode === 'table') && chartData.length > 0 && (
        <div className="bg-[#121614] border border-white/10 rounded-xl p-6">
          <h2 className="font-display text-xl text-[#f5efe2] mb-1">
            Mandi Price Spread (INR per Quintal)
          </h2>
          <p className="text-xs text-[#b8b09c] mb-5">
            Minimum, modal, and maximum range across top displayed markets (
            {isGovTab
              ? 'Government Mandi — Official Gujarat Agmarknet Data'
              : activeTab === 'manual'
                ? 'Admin Entered Data'
                : 'Sample / Demo Reference Data'}
            ).
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" stroke="#8f8774" fontSize={11} tickLine={false} />
                <YAxis stroke="#8f8774" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#121614',
                    border: '1px solid rgba(212,169,72,0.35)',
                    borderRadius: '8px',
                    color: '#f5efe2',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Min" fill="#5b665f" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Modal" fill="#d4a948" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Max" fill="#2b7a5b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
