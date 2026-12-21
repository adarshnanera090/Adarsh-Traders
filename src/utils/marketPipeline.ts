import {
  classifyCommodity,
  matchesRequestedCommodityFilter,
  normalizeCommodityName,
} from '../constants/commodityAllowlist';
import {
  ALL_GUJARAT_DISTRICT_NAMES,
  PRIORITY_COMMODITIES,
  getGujaratRegionForDistrict,
  getPriorityCommodityRank,
  getPriorityMarketRank,
  normalizeGujaratDistrict,
  type GujaratRegion,
} from '../constants/gujaratRegions';
import type { CommodityCategory } from '../types/domain';

export type CommodityGroup = 'gram' | 'cumin' | 'groundnut' | 'pulses' | 'seeds_grains';

export interface NormalizedMandiRecord {
  id: string;
  commodity: string;
  officialCommodity: string;
  normalizedCommodity: string;
  commodityRuleId: string;
  commodityCategory: CommodityCategory;
  commodityGroup: CommodityGroup;
  classificationReason: string;
  variety: string;
  grade: string;
  market: string;
  district: string;
  region?: GujaratRegion | 'Other';
  state: string;
  arrivalDate: string;
  minPrice: number | null;
  maxPrice: number | null;
  modalPrice: number | null;
  priceUnit: 'INR/Quintal';
  sourceType: 'api_feed';
  sourceName: 'Agmarknet (data.gov.in)';
}

export interface DistrictMatrixCell {
  markets: string[];
  latestDate: string;
  modalPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  recordCount: number;
}

export interface DistrictMatrixRow {
  district: string;
  region: GujaratRegion | 'Other';
  totalRecords: number;
  commodities: {
    groundnut: DistrictMatrixCell | null;
    chana: DistrictMatrixCell | null;
    dhaniya: DistrictMatrixCell | null;
    jeera: DistrictMatrixCell | null;
  };
}

export interface ClassifiedRawRowSummary {
  originalCommodity: string;
  normalizedCommodity: string;
  state: string;
  district: string;
  market: string;
  variety: string;
  grade: string;
  arrivalDate: string;
  modalPrice: number | null;
  included: boolean;
  websiteCommodity: string | null;
  category: CommodityCategory | null;
  reason: string;
}

export interface StateCountSummary {
  state: string;
  rawCount: number;
  approvedCount: number;
}

export interface DistrictCountSummary {
  district: string;
  rawCount: number;
  approvedCount: number;
  markets: string[];
}

export interface MarketCountSummary {
  state: string;
  district: string;
  market: string;
  rawCount: number;
  approvedCount: number;
}

export interface RejectedReasonDetail {
  reason: string;
  count: number;
  commodities: string[];
}

export interface OptionWithCount {
  value: string;
  count: number;
}

export interface ProcessedPipelineResult {
  rawCount: number;
  validatedCount: number;
  malformedCount: number;
  duplicateCount: number;
  approvedRecords: NormalizedMandiRecord[];
  excludedCount: number;
  allCommodityNames: string[];
  exclusionReasonCounts: { reason: string; count: number }[];
  rejectedByReason: RejectedReasonDetail[];
  statesSummary: StateCountSummary[];
  gujaratRawCount: number;
  gujaratApprovedCount: number;
  gujaratRowDetails: ClassifiedRawRowSummary[];
  gujaratExcludedCommodities: string[];
  gujaratApprovedCommodities: string[];
  gujaratReportedDistricts: DistrictCountSummary[];
  allReportedMarketsByState: MarketCountSummary[];
}

export interface MarketFilterState {
  state: string; // 'all' or normalized state name e.g. 'Gujarat'
  region?: string; // 'all' or GujaratRegion
  commodity: string; // 'all' or canonical commodity/ruleId/category
  district: string; // 'all' or district name
  market: string; // 'all' or market name
  variety: string; // 'all' or variety name
  grade: string; // 'all' or grade name
  date: string; // 'all' or arrivalDate string
  search?: string;
}

export interface DependentFilterOptions {
  states: StateCountSummary[];
  commodities: string[];
  districts: string[];
  markets: string[];
  varieties: string[];
  grades: string[];
  reportDates: string[];
  commodityCounts: OptionWithCount[];
  districtCounts: OptionWithCount[];
  marketCounts: OptionWithCount[];
  varietyCounts: OptionWithCount[];
  gradeCounts: OptionWithCount[];
  reportDateCounts: OptionWithCount[];
}

export interface FilteredMarketView {
  stateScopeRecords: NormalizedMandiRecord[];
  filteredRecords: NormalizedMandiRecord[];
  counts: {
    allIndiaApproved: number;
    gujaratApproved: number;
    stateScopeApproved: number;
    matchingFilters: number;
  };
  options: DependentFilterOptions;
}

const PRIORITY_SAURASHTRA_TERMS = [
  'jamnagar',
  'porbandar',
  'rajkot',
  'gondal',
  'junagadh',
  'morbi',
  'amreli',
  'unjha',
  'mehsana',
  'veraval',
  'gir somnath',
];

const STATE_CANONICAL_ALIASES = new Map<string, string>([
  ['gujarat', 'Gujarat'],
  ['gujrat', 'Gujarat'],
  ['guj', 'Gujarat'],
  ['maharashtra', 'Maharashtra'],
  ['madhya pradesh', 'Madhya Pradesh'],
  ['rajasthan', 'Rajasthan'],
  ['tamil nadu', 'Tamil Nadu'],
  ['andhra pradesh', 'Andhra Pradesh'],
  ['uttar pradesh', 'Uttar Pradesh'],
  ['west bengal', 'West Bengal'],
  ['jammu and kashmir', 'Jammu and Kashmir'],
  ['andaman and nicobar', 'Andaman and Nicobar'],
  ['himachal pradesh', 'Himachal Pradesh'],
  ['telangana', 'Telangana'],
  ['karnataka', 'Karnataka'],
  ['kerala', 'Kerala'],
  ['keralam', 'Keralam'],
  ['punjab', 'Punjab'],
  ['haryana', 'Haryana'],
  ['bihar', 'Bihar'],
  ['odisha', 'Odisha'],
  ['manipur', 'Manipur'],
  ['tripura', 'Tripura'],
  ['assam', 'Assam'],
  ['chhattisgarh', 'Chhattisgarh'],
  ['jharkhand', 'Jharkhand'],
  ['uttarakhand', 'Uttarakhand'],
  ['goa', 'Goa'],
  ['nct of delhi', 'NCT of Delhi'],
  ['delhi', 'Delhi'],
]);

export function normalizeTextField(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/\s+/g, ' ');
    return cleaned || fallback;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return fallback;
}

export function normalizeStateName(raw: unknown): string {
  const cleaned = normalizeTextField(raw, '');
  if (!cleaned) return 'Unknown';
  const key = cleaned.toLowerCase();
  const alias = STATE_CANONICAL_ALIASES.get(key);
  if (alias) return alias;
  return cleaned
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

export function isGujaratState(state: unknown): boolean {
  return normalizeStateName(state) === 'Gujarat';
}

export function parsePriceNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/**
 * Strictly parse a DD/MM/YYYY (or DD-MM-YYYY) Indian Agmarknet date string.
 * NEVER interprets DD/MM/YYYY as MM/DD/YYYY.
 */
export function parseDDMMYYYY(
  dateStr: string
): { day: number; month: number; year: number; sortKey: number } | null {
  const cleaned = dateStr.trim();
  const match = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }
  const sortKey = year * 10000 + month * 100 + day;
  return { day, month, year, sortKey };
}

export function formatDDMMYYYY(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

export function parseReportDateSortKey(dateStr: string): number {
  const parsedDMY = parseDDMMYYYY(dateStr);
  if (parsedDMY) return parsedDMY.sortKey;
  const parsedISO = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (parsedISO) {
    return Number(`${parsedISO[1]}${parsedISO[2]}${parsedISO[3]}`);
  }
  return 0;
}

/**
 * When multiple days of Gujarat mandi records are available, keep the most recent
 * official report date per (state, district, market, officialCommodity, variety, grade).
 */
export function selectLatestPerCommodityMarket(
  records: NormalizedMandiRecord[]
): NormalizedMandiRecord[] {
  const bestBySeries = new Map<string, NormalizedMandiRecord>();
  for (const rec of records) {
    const key = [
      normalizeStateName(rec.state),
      rec.district,
      rec.market,
      normalizeCommodityName(rec.officialCommodity),
      rec.variety,
      rec.grade,
    ]
      .join('|')
      .toLowerCase();

    const existing = bestBySeries.get(key);
    if (
      !existing ||
      parseReportDateSortKey(rec.arrivalDate) > parseReportDateSortKey(existing.arrivalDate)
    ) {
      bestBySeries.set(key, rec);
    }
  }

  const latest = Array.from(bestBySeries.values());
  latest.sort((a, b) => comparePriorityRecords(a, b));
  return latest;
}

/**
 * Priority sorting:
 *   1. Four priority commodities (Groundnut -> Chana -> Dhaniya -> Jeera -> other approved crops)
 *   2. Priority Gujarat markets (Bhanvad -> Gondal -> Jamnagar -> Junagadh -> Rajkot -> ...)
 *   3. Latest report date (DD/MM/YYYY)
 *   4. Market name, then commodity name
 */
export function comparePriorityRecords(a: NormalizedMandiRecord, b: NormalizedMandiRecord): number {
  const commDiff = getPriorityCommodityRank(a.commodity) - getPriorityCommodityRank(b.commodity);
  if (commDiff !== 0) return commDiff;
  const mktRankDiff = getPriorityMarketRank(a.market) - getPriorityMarketRank(b.market);
  if (mktRankDiff !== 0) return mktRankDiff;
  const dateDiff = parseReportDateSortKey(b.arrivalDate) - parseReportDateSortKey(a.arrivalDate);
  if (dateDiff !== 0) return dateDiff;
  const marketDiff = a.market.localeCompare(b.market);
  if (marketDiff !== 0) return marketDiff;
  return a.commodity.localeCompare(b.commodity);
}

export function buildGujaratDistrictMatrix(
  records: NormalizedMandiRecord[]
): DistrictMatrixRow[] {
  const rows: DistrictMatrixRow[] = [];
  for (const district of ALL_GUJARAT_DISTRICT_NAMES) {
    const dRecs = records.filter(
      (r) => normalizeStateName(r.state) === 'Gujarat' && normalizeGujaratDistrict(r.district) === district
    );

    const buildCell = (canonicalCommodity: string): DistrictMatrixCell | null => {
      const matching = dRecs.filter((r) => r.commodity === canonicalCommodity);
      if (matching.length === 0) return null;
      matching.sort((a, b) => parseReportDateSortKey(b.arrivalDate) - parseReportDateSortKey(a.arrivalDate));
      const latestDate = matching[0].arrivalDate;
      const latestGroup = matching.filter((m) => m.arrivalDate === latestDate);
      const modalVals = latestGroup
        .map((m) => m.modalPrice)
        .filter((v): v is number => v !== null && v > 0);
      const minVals = latestGroup
        .map((m) => m.minPrice)
        .filter((v): v is number => v !== null && v > 0);
      const maxVals = latestGroup
        .map((m) => m.maxPrice)
        .filter((v): v is number => v !== null && v > 0);
      return {
        markets: Array.from(new Set(latestGroup.map((m) => m.market))).sort(),
        latestDate,
        modalPrice: modalVals.length ? Math.round(modalVals.reduce((s, v) => s + v, 0) / modalVals.length) : null,
        minPrice: minVals.length ? Math.min(...minVals) : null,
        maxPrice: maxVals.length ? Math.max(...maxVals) : null,
        recordCount: matching.length,
      };
    };

    rows.push({
      district,
      region: getGujaratRegionForDistrict(district),
      totalRecords: dRecs.length,
      commodities: {
        groundnut: buildCell(PRIORITY_COMMODITIES[0].canonical),
        chana: buildCell(PRIORITY_COMMODITIES[1].canonical),
        dhaniya: buildCell(PRIORITY_COMMODITIES[2].canonical),
        jeera: buildCell(PRIORITY_COMMODITIES[3].canonical),
      },
    });
  }
  return rows;
}

export function getGujaratPriorityRank(record: {
  market: string;
  district: string;
  state: string;
}): number {
  const marketLower = record.market.toLowerCase();
  const districtLower = record.district.toLowerCase();
  const stateNorm = normalizeStateName(record.state);

  if (marketLower.includes('bhanvad')) return 0;
  if (districtLower.includes('devbhumi dwarka') || districtLower.includes('dwarka')) return 1;
  if (
    stateNorm === 'Gujarat' &&
    PRIORITY_SAURASHTRA_TERMS.some(
      (term) => districtLower.includes(term) || marketLower.includes(term)
    )
  ) {
    return 2;
  }
  if (stateNorm === 'Gujarat') return 3;
  return 4;
}

export function buildRecordIdentityKey(rec: {
  state: string;
  district: string;
  market: string;
  officialCommodity: string;
  variety: string;
  grade: string;
  arrivalDate: string;
}): string {
  return [
    normalizeStateName(rec.state),
    rec.district,
    rec.market,
    normalizeCommodityName(rec.officialCommodity),
    rec.variety,
    rec.grade,
    rec.arrivalDate,
  ]
    .join('|')
    .toLowerCase();
}

export function processRawAgmarknetRows(rawRows: unknown[]): ProcessedPipelineResult {
  const approvedByKey = new Map<string, NormalizedMandiRecord>();
  const allCommoditySet = new Set<string>();
  const exclusionReasonMap = new Map<string, number>();
  const exclusionReasonCommodities = new Map<string, Set<string>>();
  const stateMap = new Map<string, StateCountSummary>();
  const marketMap = new Map<string, MarketCountSummary>();
  const gujaratDistrictMap = new Map<
    string,
    { rawCount: number; approvedCount: number; markets: Set<string> }
  >();
  const gujaratExcludedSet = new Set<string>();
  const gujaratApprovedSet = new Set<string>();
  const gujaratRowDetails: ClassifiedRawRowSummary[] = [];

  let validatedCount = 0;
  let malformedCount = 0;
  let duplicateCount = 0;
  let excludedCount = 0;
  let gujaratRawCount = 0;
  let gujaratApprovedCount = 0;

  const bumpExclusion = (reason: string, commodityName?: string) => {
    exclusionReasonMap.set(reason, (exclusionReasonMap.get(reason) || 0) + 1);
    if (commodityName) {
      const set = exclusionReasonCommodities.get(reason) || new Set<string>();
      set.add(commodityName);
      exclusionReasonCommodities.set(reason, set);
    }
  };

  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      malformedCount += 1;
      excludedCount += 1;
      bumpExclusion('Excluded: malformed record object');
      continue;
    }

    const row = raw as Record<string, unknown>;
    const rawCommodity = normalizeTextField(row.commodity ?? row.Commodity);
    const state = normalizeStateName(row.state ?? row.State);
    const rawDistrict = normalizeTextField(row.district ?? row.District, 'Unknown');
    const district = state === 'Gujarat' ? normalizeGujaratDistrict(rawDistrict) : rawDistrict;
    const region = state === 'Gujarat' ? getGujaratRegionForDistrict(district) : 'Other';
    const market = normalizeTextField(row.market ?? row.Market, 'Unknown');
    const variety = normalizeTextField(row.variety ?? row.Variety, 'Not specified');
    const grade = normalizeTextField(row.grade ?? row.Grade, 'Not specified');
    const arrivalDate = normalizeTextField(
      row.arrival_date ?? row.Arrival_Date ?? row.arrivalDate
    );

    const minPrice = parsePriceNumber(
      row.min_price ?? row.Min_Price ?? row.Min_x0020_Price ?? row.minPrice
    );
    const maxPrice = parsePriceNumber(
      row.max_price ?? row.Max_Price ?? row.Max_x0020_Price ?? row.maxPrice
    );
    const modalPrice = parsePriceNumber(
      row.modal_price ?? row.Modal_Price ?? row.Modal_x0020_Price ?? row.modalPrice
    );

    if (!rawCommodity || !market || market === 'Unknown') {
      malformedCount += 1;
      excludedCount += 1;
      bumpExclusion('Excluded: missing commodity or market field');
      continue;
    }

    validatedCount += 1;
    allCommoditySet.add(rawCommodity);

    const gujarat = state === 'Gujarat';
    if (gujarat) gujaratRawCount += 1;

    const sEntry = stateMap.get(state) || { state, rawCount: 0, approvedCount: 0 };
    sEntry.rawCount += 1;
    stateMap.set(state, sEntry);

    const mKey = `${state}|${district}|${market}`.toLowerCase();
    const mEntry = marketMap.get(mKey) || {
      state,
      district,
      market,
      rawCount: 0,
      approvedCount: 0,
    };
    mEntry.rawCount += 1;
    marketMap.set(mKey, mEntry);

    if (gujarat) {
      const dEntry = gujaratDistrictMap.get(district) || {
        rawCount: 0,
        approvedCount: 0,
        markets: new Set<string>(),
      };
      dEntry.rawCount += 1;
      dEntry.markets.add(market);
      gujaratDistrictMap.set(district, dEntry);
    }

    const classification = classifyCommodity(rawCommodity);
    const hasPrice = minPrice !== null || maxPrice !== null || modalPrice !== null;

    if (!classification.included || !hasPrice) {
      const reason = !classification.included
        ? classification.reason
        : 'Excluded: missing numeric min/max/modal price values';
      excludedCount += 1;
      bumpExclusion(reason, rawCommodity);
      if (gujarat) {
        gujaratExcludedSet.add(rawCommodity);
        gujaratRowDetails.push({
          originalCommodity: rawCommodity,
          normalizedCommodity: classification.normalizedCommodity,
          state,
          district,
          market,
          variety,
          grade,
          arrivalDate,
          modalPrice,
          included: false,
          websiteCommodity: null,
          category: null,
          reason,
        });
      }
      continue;
    }

    const dedupeKey = buildRecordIdentityKey({
      state,
      district,
      market,
      officialCommodity: rawCommodity,
      variety,
      grade,
      arrivalDate,
    });

    if (approvedByKey.has(dedupeKey)) {
      duplicateCount += 1;
      if (gujarat) {
        gujaratRowDetails.push({
          originalCommodity: rawCommodity,
          normalizedCommodity: classification.normalizedCommodity,
          state,
          district,
          market,
          variety,
          grade,
          arrivalDate,
          modalPrice,
          included: true,
          websiteCommodity: classification.websiteCommodity,
          category: classification.category,
          reason: 'Deduplicated: identical record already counted',
        });
      }
      continue;
    }

    const slug = `${state}-${district}-${market}-${classification.ruleId}-${variety}-${grade}-${arrivalDate}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 140);

    const record: NormalizedMandiRecord = {
      id: `agmarknet-${slug}`,
      commodity: classification.websiteCommodity!,
      officialCommodity: classification.originalCommodity,
      normalizedCommodity: classification.normalizedCommodity,
      commodityRuleId: classification.ruleId!,
      commodityCategory: classification.category!,
      commodityGroup: classification.group!,
      classificationReason: classification.reason,
      variety,
      grade,
      market,
      district,
      region,
      state,
      arrivalDate,
      minPrice,
      maxPrice,
      modalPrice,
      priceUnit: 'INR/Quintal',
      sourceType: 'api_feed',
      sourceName: 'Agmarknet (data.gov.in)',
    };

    approvedByKey.set(dedupeKey, record);
    sEntry.approvedCount += 1;
    mEntry.approvedCount += 1;

    if (gujarat) {
      gujaratApprovedCount += 1;
      gujaratApprovedSet.add(rawCommodity);
      const dEntry = gujaratDistrictMap.get(district);
      if (dEntry) dEntry.approvedCount += 1;
      gujaratRowDetails.push({
        originalCommodity: rawCommodity,
        normalizedCommodity: classification.normalizedCommodity,
        state,
        district,
        market,
        variety,
        grade,
        arrivalDate,
        modalPrice,
        included: true,
        websiteCommodity: classification.websiteCommodity,
        category: classification.category,
        reason: classification.reason,
      });
    }
  }

  const approvedRecords = Array.from(approvedByKey.values());
  approvedRecords.sort(comparePriorityRecords);

  const statesSummary = Array.from(stateMap.values()).sort((a, b) => {
    if (a.state === 'Gujarat') return -1;
    if (b.state === 'Gujarat') return 1;
    if (b.approvedCount !== a.approvedCount) return b.approvedCount - a.approvedCount;
    return a.state.localeCompare(b.state);
  });

  const exclusionReasonCounts = Array.from(exclusionReasonMap.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  const rejectedByReason: RejectedReasonDetail[] = Array.from(exclusionReasonMap.entries())
    .map(([reason, count]) => ({
      reason,
      count,
      commodities: Array.from(exclusionReasonCommodities.get(reason) || []).sort(),
    }))
    .sort((a, b) => b.count - a.count);

  return {
    rawCount: rawRows.length,
    validatedCount,
    malformedCount,
    duplicateCount,
    approvedRecords,
    excludedCount,
    allCommodityNames: Array.from(allCommoditySet).sort(),
    exclusionReasonCounts,
    rejectedByReason,
    statesSummary,
    gujaratRawCount,
    gujaratApprovedCount,
    gujaratRowDetails,
    gujaratExcludedCommodities: Array.from(gujaratExcludedSet).sort(),
    gujaratApprovedCommodities: Array.from(gujaratApprovedSet).sort(),
    gujaratReportedDistricts: Array.from(gujaratDistrictMap.entries())
      .map(([district, v]) => ({
        district,
        rawCount: v.rawCount,
        approvedCount: v.approvedCount,
        markets: Array.from(v.markets).sort(),
      }))
      .sort((a, b) => a.district.localeCompare(b.district)),
    allReportedMarketsByState: Array.from(marketMap.values()).sort((a, b) =>
      `${a.state}|${a.district}|${a.market}`.localeCompare(`${b.state}|${b.district}|${b.market}`)
    ),
  };
}

function recordMatchesCommodityFilter(rec: NormalizedMandiRecord, commodityFilter: string): boolean {
  const f = commodityFilter.trim().toLowerCase();
  if (!f || f === 'all') return true;
  return matchesRequestedCommodityFilter(
    {
      ruleId: rec.commodityRuleId,
      websiteCommodity: rec.commodity,
      officialCommodity: rec.officialCommodity,
      normalizedCommodity: rec.normalizedCommodity,
      category: rec.commodityCategory,
      group: rec.commodityGroup,
      reason: rec.classificationReason,
    },
    f
  );
}

/**
 * Shared single-source-of-truth filter + dependent dropdown builder.
 * Every UI dropdown, badge count, and table row derives from this function.
 */
export function deriveFilteredView(
  allApprovedRecords: NormalizedMandiRecord[],
  filters: MarketFilterState,
  allStatesSummary?: StateCountSummary[]
): FilteredMarketView {
  const normState =
    !filters.state || filters.state.toLowerCase() === 'all'
      ? 'all'
      : normalizeStateName(filters.state);

  const stateScopeRecords =
    normState === 'all'
      ? allApprovedRecords
      : allApprovedRecords.filter((r) => normalizeStateName(r.state) === normState);

  const normRegion = filters.region && filters.region !== 'all' ? filters.region : 'all';
  const regionScopeRecords =
    normRegion === 'all'
      ? stateScopeRecords
      : stateScopeRecords.filter(
          (r) => (r.region || getGujaratRegionForDistrict(r.district)) === normRegion
        );

  const gujaratApproved = allApprovedRecords.filter(
    (r) => normalizeStateName(r.state) === 'Gujarat'
  ).length;

  const matchCommodity = (r: NormalizedMandiRecord) =>
    recordMatchesCommodityFilter(r, filters.commodity);
  const matchDistrict = (r: NormalizedMandiRecord) =>
    !filters.district ||
    filters.district === 'all' ||
    r.district.toLowerCase() === filters.district.toLowerCase();
  const matchMarket = (r: NormalizedMandiRecord) =>
    !filters.market ||
    filters.market === 'all' ||
    r.market.toLowerCase() === filters.market.toLowerCase();
  const matchVariety = (r: NormalizedMandiRecord) =>
    !filters.variety ||
    filters.variety === 'all' ||
    r.variety.toLowerCase() === filters.variety.toLowerCase();
  const matchGrade = (r: NormalizedMandiRecord) =>
    !filters.grade ||
    filters.grade === 'all' ||
    r.grade.toLowerCase() === filters.grade.toLowerCase();
  const matchDate = (r: NormalizedMandiRecord) =>
    !filters.date || filters.date === 'all' || r.arrivalDate === filters.date;

  const searchQ = (filters.search || '').trim().toLowerCase();
  const matchSearch = (r: NormalizedMandiRecord) => {
    if (!searchQ) return true;
    return `${r.commodity} ${r.officialCommodity} ${r.variety} ${r.grade} ${r.market} ${r.district} ${r.state}`
      .toLowerCase()
      .includes(searchQ);
  };

  // Dependent option sets:
  // - Commodity options: all approved commodities in the selected state
  // - District options: available for selected state + commodity
  // - Market options: available for selected state + commodity + district
  // - Variety options: available for selected state + commodity + district + market
  // - Grade options: available for selected state + commodity + district + market + variety
  // - Report Date options: available for selected state + commodity + district + market
  const buildCounts = (
    recs: NormalizedMandiRecord[],
    picker: (r: NormalizedMandiRecord) => string,
    sortFn?: (a: OptionWithCount, b: OptionWithCount) => number
  ): OptionWithCount[] => {
    const map = new Map<string, number>();
    for (const r of recs) {
      const val = picker(r);
      if (!val) continue;
      map.set(val, (map.get(val) || 0) + 1);
    }
    const list = Array.from(map.entries()).map(([value, count]) => ({ value, count }));
    if (sortFn) list.sort(sortFn);
    else list.sort((a, b) => a.value.localeCompare(b.value));
    return list;
  };

  const commodityCounts = buildCounts(regionScopeRecords, (r) => r.commodity);
  const commodities = commodityCounts.map((o) => o.value);

  const forDistricts = regionScopeRecords.filter(matchCommodity);
  const districtCounts = buildCounts(forDistricts, (r) => r.district);
  const districts = districtCounts.map((o) => o.value);

  const forMarkets = forDistricts.filter(matchDistrict);
  const marketCounts = buildCounts(forMarkets, (r) => r.market);
  const markets = marketCounts.map((o) => o.value);

  const forVarieties = forMarkets.filter(matchMarket);
  const varietyCounts = buildCounts(forVarieties, (r) => r.variety);
  const varieties = varietyCounts.map((o) => o.value);

  const forGrades = forVarieties.filter(matchVariety);
  const gradeCounts = buildCounts(forGrades, (r) => r.grade);
  const grades = gradeCounts.map((o) => o.value);

  const reportDateCounts = buildCounts(
    forVarieties,
    (r) => r.arrivalDate,
    (a, b) => parseReportDateSortKey(b.value) - parseReportDateSortKey(a.value)
  );
  const reportDates = reportDateCounts.map((o) => o.value);

  const filteredRecords = regionScopeRecords.filter(
    (r) =>
      matchCommodity(r) &&
      matchDistrict(r) &&
      matchMarket(r) &&
      matchVariety(r) &&
      matchGrade(r) &&
      matchDate(r) &&
      matchSearch(r)
  );

  // Build state summary if not supplied from backend raw scan
  let states: StateCountSummary[];
  if (allStatesSummary && allStatesSummary.length > 0) {
    states = allStatesSummary;
  } else {
    const map = new Map<string, StateCountSummary>();
    for (const r of allApprovedRecords) {
      const s = normalizeStateName(r.state);
      const curr = map.get(s) || { state: s, rawCount: 0, approvedCount: 0 };
      curr.approvedCount += 1;
      map.set(s, curr);
    }
    states = Array.from(map.values()).sort((a, b) => {
      if (a.state === 'Gujarat') return -1;
      if (b.state === 'Gujarat') return 1;
      if (b.approvedCount !== a.approvedCount) return b.approvedCount - a.approvedCount;
      return a.state.localeCompare(b.state);
    });
  }

  return {
    stateScopeRecords,
    filteredRecords,
    counts: {
      allIndiaApproved: allApprovedRecords.length,
      gujaratApproved,
      stateScopeApproved: stateScopeRecords.length,
      matchingFilters: filteredRecords.length,
    },
    options: {
      states,
      commodities,
      districts,
      markets,
      varieties,
      grades,
      reportDates,
      commodityCounts,
      districtCounts,
      marketCounts,
      varietyCounts,
      gradeCounts,
      reportDateCounts,
    },
  };
}

/**
 * Reset ONLY invalid dependent filter selections while preserving valid choices.
 */
export function sanitizeDependentFilters(
  allApprovedRecords: NormalizedMandiRecord[],
  filters: MarketFilterState
): MarketFilterState {
  const next = { ...filters };
  const view1 = deriveFilteredView(allApprovedRecords, next);
  if (next.commodity !== 'all' && !view1.options.commodities.includes(next.commodity)) {
    next.commodity = 'all';
  }
  const view2 = deriveFilteredView(allApprovedRecords, next);
  if (next.district !== 'all' && !view2.options.districts.includes(next.district)) {
    next.district = 'all';
  }
  const view3 = deriveFilteredView(allApprovedRecords, next);
  if (next.market !== 'all' && !view3.options.markets.includes(next.market)) {
    next.market = 'all';
  }
  const view4 = deriveFilteredView(allApprovedRecords, next);
  if (next.variety !== 'all' && !view4.options.varieties.includes(next.variety)) {
    next.variety = 'all';
  }
  const view5 = deriveFilteredView(allApprovedRecords, next);
  if (next.grade !== 'all' && !view5.options.grades.includes(next.grade)) {
    next.grade = 'all';
  }
  if (next.date !== 'all' && !view5.options.reportDates.includes(next.date)) {
    next.date = 'all';
  }
  return next;
}
