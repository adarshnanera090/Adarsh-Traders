import { useMemo, useState } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, Info, ArrowRight } from 'lucide-react';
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
import { useData } from '../contexts/DataContext';
import { PageRoute } from '../types/domain';
import {
  formatFirestoreTime,
  formatINR,
  formatSourceLabel,
  ratePerKgFromQuintal,
} from '../utils/calculations';

interface LiveMarketPageProps {
  onNavigate: (page: PageRoute) => void;
}

export function LiveMarketPage({ onNavigate }: LiveMarketPageProps) {
  const { marketRates, usingSampleRates, refreshPublicData } = useData();
  const [commodityFilter, setCommodityFilter] = useState('all');
  const [marketFilter, setMarketFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const commodities = useMemo(
    () => Array.from(new Set(marketRates.map((r) => r.commodity))),
    [marketRates]
  );
  const markets = useMemo(
    () => Array.from(new Set(marketRates.map((r) => r.market))),
    [marketRates]
  );
  const districts = useMemo(
    () => Array.from(new Set(marketRates.map((r) => r.district))),
    [marketRates]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marketRates.filter((r) => {
      if (commodityFilter !== 'all' && r.commodity !== commodityFilter) return false;
      if (marketFilter !== 'all' && r.market !== marketFilter) return false;
      if (districtFilter !== 'all' && r.district !== districtFilter) return false;
      if (q && !`${r.commodity} ${r.variety || ''} ${r.market} ${r.district} ${r.state}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [marketRates, commodityFilter, marketFilter, districtFilter, search]);

  const checkBackendFeed = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch('/api/market-prices');
      const data = (await res.json()) as { configured?: boolean; message?: string };
      if (!data.configured) {
        setSyncMessage(
          data.message ||
            'External Agmarknet API key is not configured yet. Showing stored reference/admin-entered rates only.'
        );
      } else {
        setSyncMessage('Connected to mandi API feed. Refreshed market data.');
      }
    } catch {
      setSyncMessage(
        'Market API proxy is unavailable in static preview. Displaying stored Firestore rates and explicitly labeled sample reference data.'
      );
    } finally {
      await refreshPublicData();
      setSyncing(false);
    }
  };

  const chartData = filtered.slice(0, 6).map((r) => ({
    label: `${r.commodity.split('/')[0].trim()} (${r.market.replace(' APMC', '')})`,
    Min: r.minRate,
    Modal: r.modalRate,
    Max: r.maxRate,
  }));

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs text-[#d4a948] font-medium mb-2">Agricultural Mandi Rates</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">
            Live Market & Reference Rates
          </h1>
          <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
            Compare min, max, and modal rates per quintal (100 Kg) and per kilogram across Gujarat APMCs. Source provenance is always labeled honestly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={checkBackendFeed}
            disabled={syncing}
            className="px-4 py-2.5 rounded-lg border border-[#d4a948]/40 text-xs font-medium text-[#ecc86e] hover:bg-[#d4a948]/10 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Check Mandi API Feed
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

      {/* Transparent Data Provenance Notice */}
      <div className="p-4 rounded-xl bg-[#121614] border border-[#d4a948]/30 flex items-start gap-3 text-xs text-[#d4cbb8]">
        <Info className="w-4 h-4 text-[#d4a948] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong className="text-[#f5efe2]">Data Source Status:</strong>{' '}
            {usingSampleRates
              ? 'Displaying explicitly labeled SAMPLE REFERENCE DATA. These are NOT live Agmarknet prices. Configure DATA_GOV_API_KEY on the server or enter verified daily rates in the Admin Panel.'
              : 'Displaying Firestore market rate records managed via Admin manual updates or configured mandi API feeds.'}
          </p>
          {syncMessage && <p className="text-[#ecc86e]">{syncMessage}</p>}
        </div>
      </div>

      {/* Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          value={commodityFilter}
          onChange={(e) => setCommodityFilter(e.target.value)}
          className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
        >
          <option value="all">All Commodities</option>
          {commodities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={marketFilter}
          onChange={(e) => setMarketFilter(e.target.value)}
          className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
        >
          <option value="all">All Markets / Mandis</option>
          {markets.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
        >
          <option value="all">All Districts</option>
          {districts.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter variety, market, state..."
          className="px-3 py-2.5 rounded-lg bg-[#121614] border border-white/15 text-xs text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
        />
      </div>

      {/* Responsive Market Rates Table */}
      <div className="bg-[#121614] border border-white/10 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-white/10 text-[11px] text-[#b8b09c] bg-[#181d1a]">
                <th className="py-3 px-4 font-medium">Commodity & Variety</th>
                <th className="py-3 px-4 font-medium">Market / District</th>
                <th className="py-3 px-4 font-medium text-right">Min (₹/Qtl)</th>
                <th className="py-3 px-4 font-medium text-right">Max (₹/Qtl)</th>
                <th className="py-3 px-4 font-medium text-right">Modal (₹/Qtl)</th>
                <th className="py-3 px-4 font-medium text-right">Per Kg</th>
                <th className="py-3 px-4 font-medium text-right">Movement</th>
                <th className="py-3 px-4 font-medium text-right">Arrival (MT)</th>
                <th className="py-3 px-4 font-medium">Source & Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filtered.map((rate) => {
                const diff = rate.previousRate ? rate.modalRate - rate.previousRate : 0;
                const up = diff >= 0;
                return (
                  <tr key={rate.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#f5efe2]">{rate.commodity}</p>
                      <p className="text-[11px] text-[#8f8774]">{rate.variety || 'Standard'}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#d4cbb8]">{rate.market}</p>
                      <p className="text-[11px] text-[#8f8774]">
                        {rate.district}, {rate.state}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                      {formatINR(rate.minRate)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                      {formatINR(rate.maxRate)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#ecc86e]">
                      {formatINR(rate.modalRate)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#d4cbb8]">
                      ₹{ratePerKgFromQuintal(rate.modalRate)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <span
                        className={`inline-flex items-center justify-end gap-1 ${
                          up ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {diff >= 0 ? `+${diff}` : diff}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#b8b09c]">
                      {rate.arrivalTonnes ?? '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#d4cbb8]">{formatSourceLabel(rate.sourceType)}</p>
                      <p className="text-[11px] text-[#8f8774]">
                        {rate.updatedAt ? formatFirestoreTime(rate.updatedAt) : 'Sample Baseline'}
                      </p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Min / Modal / Max Comparison Chart */}
      <div className="bg-[#121614] border border-white/10 rounded-xl p-6">
        <h2 className="font-display text-xl text-[#f5efe2] mb-1">Mandi Price Spread (INR per Quintal)</h2>
        <p className="text-xs text-[#b8b09c] mb-5">
          Minimum, modal, and maximum range across selected markets ({usingSampleRates ? 'Reference Sample Data' : 'Current Stored Data'}).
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
    </div>
  );
}
