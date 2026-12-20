import { useState } from 'react';
import { Calculator } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { COMMODITY_OPTIONS, QUANTITY_UNITS } from '../constants/business';
import { useData } from '../contexts/DataContext';
import { SAMPLE_PRICE_TREND } from '../data/seedData';
import { QuantityUnit } from '../types/domain';
import {
  calculateEstimatedValue,
  formatINR,
  formatNumberIN,
  formatSourceLabel,
  ratePerKgFromQuintal,
} from '../utils/calculations';

export function MarketIntelligencePage() {
  const { marketRates, findLatestRateForCommodity } = useData();

  const [commodity, setCommodity] = useState<string>(COMMODITY_OPTIONS[0].value);
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState<QuantityUnit>('metric_ton');
  const [pricingMode, setPricingMode] = useState<'auto' | 'manual'>('auto');
  const [manualRate, setManualRate] = useState('5900');

  const matchedRate = findLatestRateForCommodity(commodity);
  const activeRate =
    pricingMode === 'auto'
      ? matchedRate?.modalRate || Number(manualRate) || 0
      : Number(manualRate) || 0;

  const { quantityInQuintals, estimatedValue } = calculateEstimatedValue(
    Number(quantity) || 0,
    unit,
    activeRate
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div>
        <p className="text-xs text-[#d4a948] font-medium mb-2">Analytics & Valuation</p>
        <h1 className="font-display text-3xl sm:text-4xl text-[#f5efe2]">Market Intelligence</h1>
        <p className="text-sm text-[#b8b09c] mt-2 max-w-2xl">
          Historical reference movement, crop season guide, and our reusable commodity price calculator supporting Kilograms, Quintals, and Metric Tons.
        </p>
      </div>

      {/* Interactive Price Calculator */}
      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-[#121614] border border-[#d4a948]/30 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#d4a948]" />
            <h2 className="font-display text-xl text-[#f5efe2]">Price Calculation Engine</h2>
          </div>
          <p className="text-xs text-[#b8b09c]">
            1 Quintal = 100 Kg · 1 Metric Ton = 1000 Kg = 10 Quintals
          </p>

          <div>
            <label className="block text-xs text-[#b8b09c] mb-1">Commodity</label>
            <select
              value={commodity}
              onChange={(e) => setCommodity(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
            >
              {COMMODITY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Quantity</label>
              <input
                type="number"
                min="0"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
              >
                {QUANTITY_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPricingMode('auto')}
              className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                pricingMode === 'auto'
                  ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#ecc86e]'
                  : 'border-white/10 text-[#b8b09c]'
              }`}
            >
              Market Rate
            </button>
            <button
              type="button"
              onClick={() => setPricingMode('manual')}
              className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                pricingMode === 'manual'
                  ? 'bg-[#d4a948]/15 border-[#d4a948] text-[#ecc86e]'
                  : 'border-white/10 text-[#b8b09c]'
              }`}
            >
              Manual Rate
            </button>
          </div>

          {pricingMode === 'manual' && (
            <div>
              <label className="block text-xs text-[#b8b09c] mb-1">Manual Rate (INR / Quintal)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0b0d0c] border border-white/15 text-sm font-mono tabular-nums text-[#f5efe2] focus:outline-none focus:border-[#d4a948]"
              />
            </div>
          )}

          <div className="p-4 rounded-lg bg-[#0b0d0c] border border-white/10 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#b8b09c]">Converted Weight</span>
              <span className="font-mono tabular-nums text-[#f5efe2]">
                {formatNumberIN(quantityInQuintals, 2)} Quintals ({formatNumberIN(quantityInQuintals * 100, 0)} Kg)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#b8b09c]">Rate Applied</span>
              <span className="font-mono tabular-nums text-[#f5efe2]">
                {formatINR(activeRate)} / Qtl (₹{ratePerKgFromQuintal(activeRate)}/Kg)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#b8b09c]">Rate Source</span>
              <span className="text-[#d4cbb8] text-right">
                {pricingMode === 'auto'
                  ? matchedRate
                    ? `${matchedRate.market} · ${formatSourceLabel(matchedRate.sourceType)}`
                    : 'No feed matched — enter manual'
                  : 'Manual Rate Entered'}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-white/10 text-sm font-semibold">
              <span className="text-[#ecc86e]">Estimated Gross Value</span>
              <span className="font-mono tabular-nums text-[#ecc86e]">{formatINR(estimatedValue)}</span>
            </div>
          </div>

          <p className="text-[11px] text-[#8f8774] leading-relaxed">
            Estimate only. Final transaction value depends on actual weighbridge weight, moisture/quality inspection, negotiation, and the approved quotation.
          </p>
        </div>

        {/* Trend Charts */}
        <div className="lg:col-span-7 bg-[#121614] border border-white/10 rounded-xl p-6 flex flex-col">
          <h2 className="font-display text-xl text-[#f5efe2] mb-1">Multi-Commodity Trend (Reference Sample)</h2>
          <p className="text-xs text-[#b8b09c] mb-5">
            Illustrative Saurashtra movement comparing Gram, Groundnut, and Green Moong (INR per Quintal).
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={SAMPLE_PRICE_TREND}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="day" stroke="#8f8774" fontSize={12} tickLine={false} />
                <YAxis stroke="#8f8774" fontSize={12} tickLine={false} />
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
                <Line type="monotone" dataKey="chana" name="Gram / Chana" stroke="#d4a948" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="groundnut" name="Groundnut" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="moong" name="Green Moong" stroke="#93c5fd" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[#8f8774] mt-3">
            Note: Cumin / Jeera trades at higher unit prices (~{formatINR(marketRates.find((r) => r.commodity.includes('Cumin'))?.modalRate || 24800)}/Qtl in reference data) and is shown on the Live Market page scale for clarity.
          </p>
        </div>
      </div>

      {/* Gujarat Crop Seasons Overview */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-[#121614] border border-white/10 rounded-xl p-6">
          <p className="text-xs text-[#d4a948] font-medium mb-1">Rabi Harvest Season (Feb – Apr)</p>
          <h3 className="font-display text-xl text-[#f5efe2] mb-2">Gram / Chana, Cumin & Coriander</h3>
          <p className="text-sm text-[#b8b09c] leading-relaxed">
            Primary winter crops traded across Bhanvad, Jamnagar, Rajkot, and Unjha mandis. Peak procurement offers bold, sun-dried Desi chickpeas and aromatic GC-4 cumin lots.
          </p>
        </div>
        <div className="bg-[#121614] border border-white/10 rounded-xl p-6">
          <p className="text-xs text-[#d4a948] font-medium mb-1">Kharif Harvest Season (Oct – Jan)</p>
          <h3 className="font-display text-xl text-[#f5efe2] mb-2">Groundnut, Moong, Toor & Urad</h3>
          <p className="text-sm text-[#b8b09c] leading-relaxed">
            Devbhumi Dwarka and Saurashtra lead Gujarat groundnut arrivals. We inspect pod yield, moisture levels, and kernel boldness directly at farms and oil mills.
          </p>
        </div>
      </div>
    </div>
  );
}
