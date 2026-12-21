import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  sendVisitRequestNotificationEmail,
  type VisitEmailPayload,
} from './server/visitEmail';
import {
  buildGujaratDistrictMatrix,
  deriveFilteredView,
  formatDDMMYYYY,
  normalizeStateName,
  parsePriceNumber,
  parseReportDateSortKey,
  processRawAgmarknetRows,
  selectLatestPerCommodityMarket,
  type ClassifiedRawRowSummary,
  type DistrictCountSummary,
  type DistrictMatrixRow,
  type NormalizedMandiRecord,
  type RejectedReasonDetail,
} from './src/utils/marketPipeline';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Verified data.gov.in resource ID:
// "Variety-wise Daily Market Prices Data of Commodity" (83M+ rows, updated daily,
// supports exact server-side filters[State], filters[Commodity], filters[Arrival_Date]).
// NOTE: Resource 0e2f71a5-6f48-4c07-9593-1c2cc55655b1 is NOT mandi prices (it is a 7-row
// 2023-24 oilseed area/production/yield estimate table).
const DEFAULT_AGMARKNET_RESOURCE_ID = '35985678-0d79-46b4-9ed6-6f13308a1d24';
const RESOURCE_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MARKET_CACHE_TTL_MS = 45 * 60 * 1000; // 45 minutes (within 30-60 min target window)
const UPSTREAM_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 3;
const LOOKBACK_DAYS = 5; // Inspect today + previous 4 days to cover weekends/holidays/morning lag
const UPSTREAM_PAGE_SIZE = 1000;
const MAX_PAGES_PER_DATE = 5;
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 2000;

const HISTORY_DIR = path.resolve(__dirname, 'data');
const HISTORY_FILE = path.join(HISTORY_DIR, 'gujarat-mandi-history.json');
const DAILY_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours (builds daily history automatically)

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

interface GujaratHistoryStore {
  resourceId: string;
  updatedAt: string;
  byDate: Record<string, NormalizedMandiRecord[]>;
}

interface GujaratSnapshot {
  cachedAt: number;
  apiHttpStatus: number;
  resourceId: string;
  usedDefaultResourceId: boolean;
  usedHistoryFallback: boolean;
  datesScanned: DateFetchSummary[];
  totalUpstream: number;
  totalRawRecordsFetched: number;
  pagesFetched: number;
  paginationComplete: boolean;
  datasetUpdatedAt: string | null;
  fetchedAt: string;
  allDateApprovedRecords: NormalizedMandiRecord[];
  latestApprovedRecords: NormalizedMandiRecord[];
  validatedCount: number;
  malformedCount: number;
  duplicateCount: number;
  gujaratRawCount: number;
  gujaratRowDetails: ClassifiedRawRowSummary[];
  gujaratDistrictsFound: DistrictCountSummary[];
  rejectedByReason: RejectedReasonDetail[];
  rowsPerCommodity: CommodityRowSummary[];
  districtMatrix: DistrictMatrixRow[];
  historyDatesStored: string[];
  keyLimitedWarning: boolean;
}

const snapshotCache = new Map<string, GujaratSnapshot>();
let lastFetchErrorMessage: string | null = null;

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function resolveResourceId(raw?: string): { resourceId: string; usedDefault: boolean } {
  if (!raw) return { resourceId: DEFAULT_AGMARKNET_RESOURCE_ID, usedDefault: true };
  const cleaned = stripQuotes(raw);
  if (!RESOURCE_ID_REGEX.test(cleaned)) {
    return { resourceId: DEFAULT_AGMARKNET_RESOURCE_ID, usedDefault: true };
  }
  return {
    resourceId: cleaned,
    usedDefault: cleaned.toLowerCase() === DEFAULT_AGMARKNET_RESOURCE_ID,
  };
}

function resolveApiKey(raw?: string): string {
  if (!raw) return '';
  const cleaned = stripQuotes(raw);
  if (!cleaned || cleaned.startsWith('MY_')) return '';
  return cleaned;
}

function redactSecrets(text: string, apiKey: string): string {
  let sanitized = text;
  if (apiKey) {
    sanitized = sanitized.split(apiKey).join('[REDACTED]');
    const encoded = encodeURIComponent(apiKey);
    if (encoded !== apiKey) {
      sanitized = sanitized.split(encoded).join('[REDACTED]');
    }
  }
  sanitized = sanitized.replace(/([?&]api-key=)[^&\s]+/gi, '$1[REDACTED]');
  return sanitized;
}

function sanitizeFilter(value: unknown, maxLen = 80): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\r\n\0]/g, '').slice(0, maxLen);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRecentDateStrings(days: number): string[] {
  // Use IST (UTC+5:30) so calendar dates match Indian APMC reporting dates
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const dates: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(nowIst);
    d.setUTCDate(nowIst.getUTCDate() - i);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = String(d.getUTCFullYear());
    dates.push(`${dd}/${mm}/${yyyy}`);
  }
  return dates;
}

function loadHistoryStore(): GujaratHistoryStore {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')) as GujaratHistoryStore;
      if (parsed && typeof parsed === 'object' && parsed.byDate && typeof parsed.byDate === 'object') {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[agmarknet] Unable to read local history store:', err instanceof Error ? err.message : err);
  }
  return {
    resourceId: DEFAULT_AGMARKNET_RESOURCE_ID,
    updatedAt: '',
    byDate: {},
  };
}

function saveHistoryRecords(resourceId: string, records: NormalizedMandiRecord[]): string[] {
  const store = loadHistoryStore();
  store.resourceId = resourceId;
  store.updatedAt = new Date().toISOString();

  // Group newly fetched approved records by their official DD/MM/YYYY Arrival_Date
  const grouped = new Map<string, NormalizedMandiRecord[]>();
  for (const r of records) {
    if (!r.arrivalDate) continue;
    const list = grouped.get(r.arrivalDate) || [];
    list.push(r);
    grouped.set(r.arrivalDate, list);
  }

  for (const [dateKey, recs] of grouped.entries()) {
    if (recs.length > 0) {
      store.byDate[dateKey] = recs;
    }
  }

  // Keep latest 30 distinct reporting dates to keep the file compact
  const sortedDates = Object.keys(store.byDate).sort(
    (a, b) => parseReportDateSortKey(b) - parseReportDateSortKey(a)
  );
  const trimmed: Record<string, NormalizedMandiRecord[]> = {};
  for (const d of sortedDates.slice(0, 30)) {
    trimmed[d] = store.byDate[d];
  }
  store.byDate = trimmed;

  try {
    if (!fs.existsSync(HISTORY_DIR)) {
      fs.mkdirSync(HISTORY_DIR, { recursive: true });
    }
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(store), 'utf8');
  } catch (err) {
    console.warn('[agmarknet] Unable to persist Gujarat history store:', err instanceof Error ? err.message : err);
  }

  return Object.keys(store.byDate).sort(
    (a, b) => parseReportDateSortKey(b) - parseReportDateSortKey(a)
  );
}

class UpstreamHttpError extends Error {
  constructor(
    public statusCode: number,
    public errorCode: string,
    public userMessage: string
  ) {
    super(userMessage);
  }
}

async function fetchUpstreamPageWithRetry(
  resourceId: string,
  apiKey: string,
  params: Record<string, string | number>
): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const upstreamUrl = new URL(`https://api.data.gov.in/resource/${resourceId}`);
  upstreamUrl.searchParams.set('api-key', apiKey);
  upstreamUrl.searchParams.set('format', 'json');
  for (const [k, v] of Object.entries(params)) {
    upstreamUrl.searchParams.set(k, String(v));
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const response = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw new UpstreamHttpError(
          response.status,
          response.status === 403 ? 'ACCESS_DENIED' : 'UNAUTHORIZED',
          `Official market data is currently unavailable: Agmarknet returned HTTP ${response.status}. Verify DATA_GOV_API_KEY in server environment.`
        );
      }

      if (response.status === 429 || response.status >= 500) {
        lastError = new UpstreamHttpError(
          response.status === 429 ? 429 : 502,
          response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
          `Agmarknet responded with HTTP ${response.status}.`
        );
        if (attempt < MAX_RETRIES) {
          await sleep(500 * Math.pow(3, attempt - 1));
          continue;
        }
        throw lastError;
      }

      if (!response.ok) {
        throw new UpstreamHttpError(
          502,
          'UPSTREAM_ERROR',
          `Official market data is currently unavailable (HTTP ${response.status}).`
        );
      }

      const rawText = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new UpstreamHttpError(
          502,
          'MALFORMED_JSON',
          'Official market data is currently unavailable: received malformed JSON from Agmarknet.'
        );
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new UpstreamHttpError(
          502,
          'MALFORMED_JSON',
          'Official market data is currently unavailable: unexpected response format from Agmarknet.'
        );
      }

      const body = parsed as Record<string, unknown>;
      if (!Array.isArray(body.records)) {
        throw new UpstreamHttpError(
          502,
          'MALFORMED_JSON',
          'Official market data is currently unavailable: Agmarknet response missing records array.'
        );
      }

      return { httpStatus: response.status, body };
    } catch (error) {
      if (error instanceof UpstreamHttpError && (error.statusCode === 401 || error.statusCode === 403 || error.errorCode === 'MALFORMED_JSON')) {
        throw error;
      }
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await sleep(500 * Math.pow(3, attempt - 1));
        continue;
      }
    } finally {
      clearTimeout(timeoutHandle);
    }
  }

  if (lastError instanceof UpstreamHttpError) throw lastError;
  const isTimeout =
    lastError instanceof Error && (lastError.name === 'AbortError' || lastError.name === 'TimeoutError');
  const rawMsg = lastError instanceof Error ? lastError.message : 'Unknown network error';
  console.warn(`[agmarknet] Fetch failed for ${resourceId}: ${redactSecrets(rawMsg, apiKey)}`);
  throw new UpstreamHttpError(
    isTimeout ? 504 : 502,
    isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
    isTimeout
      ? 'Official market data request timed out after retries. Please try again shortly.'
      : 'Unable to reach Agmarknet API right now.'
  );
}

function summarizeRowsPerCommodity(records: NormalizedMandiRecord[]): CommodityRowSummary[] {
  const map = new Map<string, { count: number; latestDate: string; latestKey: number }>();
  for (const r of records) {
    const key = parseReportDateSortKey(r.arrivalDate);
    const existing = map.get(r.commodity);
    if (!existing) {
      map.set(r.commodity, { count: 1, latestDate: r.arrivalDate, latestKey: key });
    } else {
      existing.count += 1;
      if (key > existing.latestKey) {
        existing.latestKey = key;
        existing.latestDate = r.arrivalDate;
      }
    }
  }
  return Array.from(map.entries())
    .map(([commodity, v]) => ({ commodity, count: v.count, latestDate: v.latestDate }))
    .sort((a, b) => b.count - a.count || a.commodity.localeCompare(b.commodity));
}

async function fetchGujaratDateAllPages(
  resourceId: string,
  apiKey: string,
  dateStr: string,
  isVarietyWiseResource: boolean
): Promise<{
  httpStatus: number;
  totalUpstream: number;
  pagesFetched: number;
  datasetUpdatedAt: string | null;
  rows: unknown[];
  complete: boolean;
}> {
  const stateFilterKey = isVarietyWiseResource ? 'filters[State]' : 'filters[state.keyword]';
  const dateFilterKey = isVarietyWiseResource ? 'filters[Arrival_Date]' : 'filters[arrival_date]';

  const baseParams: Record<string, string | number> = {
    [stateFilterKey]: 'Gujarat',
  };
  if (isVarietyWiseResource) {
    baseParams[dateFilterKey] = dateStr;
  }

  const allRows: unknown[] = [];
  let offset = 0;
  let pagesFetched = 0;
  let totalUpstream = 0;
  let httpStatus = 200;
  let datasetUpdatedAt: string | null = null;

  while (pagesFetched < MAX_PAGES_PER_DATE) {
    const res = await fetchUpstreamPageWithRetry(resourceId, apiKey, {
      ...baseParams,
      limit: UPSTREAM_PAGE_SIZE,
      offset,
    });
    httpStatus = res.httpStatus;
    const recs = res.body.records as unknown[];
    const pageTotal = parsePriceNumber(res.body.total) ?? recs.length;
    totalUpstream = Math.max(totalUpstream, pageTotal);
    if (!datasetUpdatedAt && typeof res.body.updated_date === 'string' && res.body.updated_date.trim()) {
      datasetUpdatedAt = res.body.updated_date.trim();
    }
    pagesFetched += 1;
    allRows.push(...recs);
    offset += recs.length;

    if (recs.length === 0 || offset >= totalUpstream) {
      break;
    }
  }

  return {
    httpStatus,
    totalUpstream,
    pagesFetched,
    datasetUpdatedAt,
    rows: allRows,
    complete: allRows.length >= totalUpstream,
  };
}

async function loadGujaratSnapshot(
  resourceId: string,
  usedDefaultResourceId: boolean,
  apiKey: string,
  forceRefresh: boolean
): Promise<{ snapshot: GujaratSnapshot; cached: boolean }> {
  const existing = snapshotCache.get(resourceId);
  const now = Date.now();
  if (forceRefresh) {
    snapshotCache.delete(resourceId);
  } else if (
    existing &&
    existing.paginationComplete &&
    existing.latestApprovedRecords.length > 0 &&
    now - existing.cachedAt < MARKET_CACHE_TTL_MS
  ) {
    return { snapshot: existing, cached: true };
  }

  const isVarietyWiseResource = resourceId.toLowerCase() === DEFAULT_AGMARKNET_RESOURCE_ID;

  try {
    const datesToCheck = isVarietyWiseResource
      ? getRecentDateStrings(LOOKBACK_DAYS)
      : [formatDDMMYYYY(new Date())];

    const allRawRows: unknown[] = [];
    const datesScanned: DateFetchSummary[] = [];
    let totalUpstream = 0;
    let totalPagesFetched = 0;
    let allComplete = true;
    let lastHttpStatus = 200;
    let datasetUpdatedAt: string | null = null;

    // Fetch dates sequentially/gently (only 1-5 fast ~1s calls) to respect data.gov.in rate limits
    for (const dateStr of datesToCheck) {
      const result = await fetchGujaratDateAllPages(resourceId, apiKey, dateStr, isVarietyWiseResource);
      lastHttpStatus = result.httpStatus;
      totalUpstream += result.totalUpstream;
      totalPagesFetched += result.pagesFetched;
      if (!result.complete) allComplete = false;
      if (!datasetUpdatedAt && result.datasetUpdatedAt) {
        datasetUpdatedAt = result.datasetUpdatedAt;
      }

      const dayProcessed = processRawAgmarknetRows(result.rows);
      datesScanned.push({
        date: dateStr,
        totalUpstream: result.totalUpstream,
        fetchedCount: result.rows.length,
        pagesFetched: result.pagesFetched,
        rawGujaratCount: dayProcessed.gujaratRawCount,
        approvedGujaratCount: dayProcessed.gujaratApprovedCount,
      });

      allRawRows.push(...result.rows);
    }

    const processed = processRawAgmarknetRows(allRawRows);
    const gujaratAllDates = processed.approvedRecords.filter(
      (r) => normalizeStateName(r.state) === 'Gujarat'
    );

    // Persist today's & recent fetched Gujarat records into local JSON history store (30 days)
    const historyDatesStored = saveHistoryRecords(resourceId, gujaratAllDates);

    // Merge saved official history from the past 30 days so markets with no record today
    // fall back to their last known real official report, labelled with its report date.
    const historyStore = loadHistoryStore();
    const historyMerged = Object.keys(historyStore.byDate)
      .sort((a, b) => parseReportDateSortKey(b) - parseReportDateSortKey(a))
      .flatMap((d) => historyStore.byDate[d] || []);
    const combinedOfficialPool = [...gujaratAllDates, ...historyMerged];

    // Keep the most recent official report date per (commodity × market × variety × grade)
    const latestApprovedRecords = selectLatestPerCommodityMarket(combinedOfficialPool);
    const districtMatrix = buildGujaratDistrictMatrix(latestApprovedRecords);
    const keyLimitedWarning =
      !allComplete &&
      datesScanned.some((d) => d.totalUpstream > d.fetchedCount && d.fetchedCount <= 50);

    const snapshot: GujaratSnapshot = {
      cachedAt: Date.now(),
      apiHttpStatus: lastHttpStatus,
      resourceId,
      usedDefaultResourceId,
      usedHistoryFallback: false,
      datesScanned,
      totalUpstream,
      totalRawRecordsFetched: allRawRows.length,
      pagesFetched: totalPagesFetched,
      paginationComplete: allComplete,
      datasetUpdatedAt,
      fetchedAt: new Date().toISOString(),
      allDateApprovedRecords: gujaratAllDates,
      latestApprovedRecords,
      validatedCount: processed.validatedCount,
      malformedCount: processed.malformedCount,
      duplicateCount: processed.duplicateCount,
      gujaratRawCount: processed.gujaratRawCount,
      gujaratRowDetails: processed.gujaratRowDetails,
      gujaratDistrictsFound: processed.gujaratReportedDistricts,
      rejectedByReason: processed.rejectedByReason,
      rowsPerCommodity: summarizeRowsPerCommodity(latestApprovedRecords),
      districtMatrix,
      historyDatesStored,
      keyLimitedWarning,
    };

    // Cache ONLY complete, non-empty fetches (never cache partial or empty results).
    if (snapshot.paginationComplete && snapshot.latestApprovedRecords.length > 0) {
      snapshotCache.set(resourceId, snapshot);
    } else {
      snapshotCache.delete(resourceId);
      if (keyLimitedWarning) {
        console.warn(
          '[agmarknet] Fetch was incomplete (likely a rate/row-limited demo API key). Result NOT cached.'
        );
      }
    }
    lastFetchErrorMessage = null;
    return { snapshot, cached: false };
  } catch (err) {
    lastFetchErrorMessage = err instanceof Error ? err.message : 'Unknown error';
    // Fallback strictly to previously saved OFFICIAL Gujarat history (never fabricated data!)
    const history = loadHistoryStore();
    const historyDates = Object.keys(history.byDate).sort(
      (a, b) => parseReportDateSortKey(b) - parseReportDateSortKey(a)
    );
    if (historyDates.length > 0) {
      const merged = historyDates.flatMap((d) => history.byDate[d] || []);
      const latestApprovedRecords = selectLatestPerCommodityMarket(merged);
      const fallbackSnapshot: GujaratSnapshot = {
        cachedAt: Date.now() - MARKET_CACHE_TTL_MS + 60_000, // Retry live API again in 1 min
        apiHttpStatus: err instanceof UpstreamHttpError ? err.statusCode : 502,
        resourceId,
        usedDefaultResourceId,
        usedHistoryFallback: true,
        datesScanned: historyDates.map((date) => ({
          date,
          totalUpstream: history.byDate[date].length,
          fetchedCount: history.byDate[date].length,
          pagesFetched: 0,
          rawGujaratCount: history.byDate[date].length,
          approvedGujaratCount: history.byDate[date].length,
        })),
        totalUpstream: merged.length,
        totalRawRecordsFetched: merged.length,
        pagesFetched: 0,
        paginationComplete: true,
        datasetUpdatedAt: history.updatedAt || null,
        fetchedAt: history.updatedAt || new Date().toISOString(),
        allDateApprovedRecords: merged,
        latestApprovedRecords,
        validatedCount: merged.length,
        malformedCount: 0,
        duplicateCount: 0,
        gujaratRawCount: merged.length,
        gujaratRowDetails: [],
        gujaratDistrictsFound: [],
        rejectedByReason: [],
        rowsPerCommodity: summarizeRowsPerCommodity(latestApprovedRecords),
        districtMatrix: buildGujaratDistrictMatrix(latestApprovedRecords),
        historyDatesStored: historyDates,
        keyLimitedWarning: false,
      };
      return { snapshot: fallbackSnapshot, cached: false };
    }
    throw err;
  }
}

function buildGujaratDiagnostics(
  snapshot: GujaratSnapshot,
  cached: boolean,
  requestedDistrict = 'all',
  requestedMarket = 'all'
) {
  const afterMarket = snapshot.latestApprovedRecords.filter((r) => {
    if (requestedDistrict !== 'all' && r.district.toLowerCase() !== requestedDistrict.toLowerCase()) {
      return false;
    }
    if (requestedMarket !== 'all' && r.market.toLowerCase() !== requestedMarket.toLowerCase()) {
      return false;
    }
    return true;
  });

  const actualReportDates = Array.from(
    new Set(snapshot.allDateApprovedRecords.map((r) => r.arrivalDate).filter(Boolean))
  ).sort((a, b) => parseReportDateSortKey(b) - parseReportDateSortKey(a));

  const rejectedRecords = snapshot.gujaratRowDetails.filter((r) => !r.included);

  return {
    apiHttpStatus: snapshot.apiHttpStatus,
    configured: true,
    resourceId: snapshot.resourceId,
    usedDefaultResourceId: snapshot.usedDefaultResourceId,
    usedHistoryFallback: snapshot.usedHistoryFallback,
    totalUpstream: snapshot.totalUpstream,
    totalRawRecordsFetched: snapshot.totalRawRecordsFetched,
    pagesFetched: snapshot.pagesFetched,
    paginationComplete: snapshot.paginationComplete,
    totalRawGujaratRecords: snapshot.gujaratRawCount,
    gujaratAfterNormalization: snapshot.gujaratRowDetails.length,
    gujaratAfterCommodityFiltering: snapshot.latestApprovedRecords.length,
    gujaratAfterMarketFiltering: afterMarket.length,
    finalGujaratRecordsReturned: afterMarket.length,
    allDatesApprovedCount: snapshot.allDateApprovedRecords.length,
    datesFound: snapshot.datesScanned,
    actualReportDates,
    rowsPerCommodity: snapshot.rowsPerCommodity,
    districtMatrix: snapshot.districtMatrix,
    keyLimitedWarning: snapshot.keyLimitedWarning,
    rejectedByReason: snapshot.rejectedByReason,
    actualGujaratCommodityNames: Array.from(
      new Set(snapshot.latestApprovedRecords.map((r) => r.officialCommodity))
    ).sort(),
    actualGujaratDistricts: snapshot.gujaratDistrictsFound.map((d) => d.district),
    actualGujaratMarkets: Array.from(
      new Set(snapshot.latestApprovedRecords.map((r) => `${r.market} (${r.district})`))
    ).sort(),
    gujaratDistrictBreakdown: snapshot.gujaratDistrictsFound,
    rejectedRecords,
    historyDatesStored: snapshot.historyDatesStored,
    cacheStatus: cached ? 'hit' : 'miss',
    cacheAgeSeconds: Math.floor((Date.now() - snapshot.cachedAt) / 1000),
    cacheTtlSeconds: MARKET_CACHE_TTL_MS / 1000,
    datasetUpdatedAt: snapshot.datasetUpdatedAt,
    lastFetchedAt: snapshot.fetchedAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/market-prices/gujarat-diagnostics', async (req, res) => {
    const apiKey = resolveApiKey(process.env.DATA_GOV_API_KEY);
    const { resourceId, usedDefault } = resolveResourceId(process.env.AGMARKNET_RESOURCE_ID);
    const shouldRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const requestedDistrict = sanitizeFilter(req.query.district) || 'all';
    const requestedMarket = sanitizeFilter(req.query.market) || 'all';

    if (!apiKey) {
      res.status(200).json({
        apiHttpStatus: 0,
        configured: false,
        resourceId,
        usedDefaultResourceId: usedDefault,
        paginationComplete: false,
        datesFound: [],
        rowsPerCommodity: [],
        rejectedByReason: [],
        rejectedRecords: [],
        historyDatesStored: [],
        message: 'DATA_GOV_API_KEY is not configured in server environment.',
      });
      return;
    }

    try {
      const { snapshot, cached } = await loadGujaratSnapshot(
        resourceId,
        usedDefault,
        apiKey,
        shouldRefresh
      );
      res
        .status(200)
        .json(buildGujaratDiagnostics(snapshot, cached, requestedDistrict, requestedMarket));
    } catch (error) {
      if (error instanceof UpstreamHttpError) {
        res.status(error.statusCode).json({
          apiHttpStatus: error.statusCode,
          configured: true,
          resourceId,
          errorCode: error.errorCode,
          message: error.userMessage,
          paginationComplete: false,
        });
        return;
      }
      res.status(502).json({
        apiHttpStatus: 502,
        configured: true,
        resourceId,
        message: 'Unable to run Gujarat diagnostics right now.',
        paginationComplete: false,
      });
    }
  });

  app.get('/api/market-prices', async (req, res) => {
    const apiKey = resolveApiKey(process.env.DATA_GOV_API_KEY);
    const { resourceId, usedDefault: usedDefaultResourceId } = resolveResourceId(
      process.env.AGMARKNET_RESOURCE_ID
    );

    const requestedCommodity = sanitizeFilter(req.query.commodity) || 'all';
    const requestedDistrict = sanitizeFilter(req.query.district) || 'all';
    const requestedMarket = sanitizeFilter(req.query.market) || 'all';
    const requestedVariety = sanitizeFilter(req.query.variety) || 'all';
    const requestedGrade = sanitizeFilter(req.query.grade) || 'all';
    const requestedDate = sanitizeFilter(req.query.date) || 'all';
    const includeAllDates = req.query.mode === 'all-dates' || requestedDate !== 'all';

    const rawLimit = Number.parseInt(String(req.query.limit ?? DEFAULT_LIMIT), 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_LIMIT)
      : DEFAULT_LIMIT;
    const rawOffset = Number.parseInt(String(req.query.offset ?? '0'), 10);
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    if (!apiKey) {
      res.status(200).json({
        ok: false,
        configured: false,
        source: 'agmarknet',
        resourceId,
        usedDefaultResourceId,
        errorCode: 'MISSING_API_KEY',
        message:
          'Official Gujarat market data is currently unavailable because DATA_GOV_API_KEY is not configured in server environment (.env). Admin Entered and Sample/Demo prices remain separated.',
        records: [],
      });
      return;
    }

    try {
      const { snapshot, cached } = await loadGujaratSnapshot(
        resourceId,
        usedDefaultResourceId,
        apiKey,
        forceRefresh
      );

      // Strictly Gujarat-only dataset:
      // - Default mode: most recent official report date per (commodity × market × variety × grade)
      // - All-dates / explicit date mode: uses all fetched dates from the lookback window
      const sourcePool = includeAllDates
        ? snapshot.allDateApprovedRecords
        : snapshot.latestApprovedRecords;

      const view = deriveFilteredView(sourcePool, {
        state: 'Gujarat',
        commodity: requestedCommodity,
        district: requestedDistrict,
        market: requestedMarket,
        variety: requestedVariety,
        grade: requestedGrade,
        date: requestedDate,
      });

      const pagedRecords = view.filteredRecords.slice(offset, offset + limit);
      const diagnostics = buildGujaratDiagnostics(snapshot, cached, requestedDistrict, requestedMarket);

      res.status(200).json({
        ok: true,
        configured: true,
        source: 'agmarknet',
        resourceId,
        usedDefaultResourceId,
        usedHistoryFallback: snapshot.usedHistoryFallback,
        state: 'Gujarat',
        mode: includeAllDates ? 'all-dates' : 'latest-per-market',
        limit,
        offset,
        total: view.counts.matchingFilters,
        count: pagedRecords.length,
        gujaratApprovedCount: sourcePool.length,
        gujaratRawCount: snapshot.gujaratRawCount,
        totalUpstream: snapshot.totalUpstream,
        scannedRecords: snapshot.totalRawRecordsFetched,
        pagesFetched: snapshot.pagesFetched,
        isComplete: snapshot.paginationComplete,
        partial: !snapshot.paginationComplete,
        datasetUpdatedAt: snapshot.datasetUpdatedAt,
        reportDates: view.options.reportDates,
        updatedAt: snapshot.fetchedAt,
        cached,
        cacheAgeSeconds: diagnostics.cacheAgeSeconds,
        cacheTtlSeconds: MARKET_CACHE_TTL_MS / 1000,
        filterOptions: view.options,
        districtMatrix: snapshot.districtMatrix,
        keyLimitedWarning: snapshot.keyLimitedWarning,
        diagnostics,
        records: pagedRecords,
        ...(view.filteredRecords.length === 0
          ? {
              errorCode: 'NO_MATCHING_COMMODITIES',
              message:
                'No official Agmarknet records match your selected Gujarat filters. Check Gujarat Diagnostics or add manual rates under Admin Entered.',
            }
          : {}),
      });
    } catch (error) {
      if (error instanceof UpstreamHttpError) {
        res.status(error.statusCode).json({
          ok: false,
          configured: true,
          source: 'agmarknet',
          resourceId,
          errorCode: error.errorCode,
          message: error.userMessage,
          records: [],
        });
        return;
      }
      const rawMsg = error instanceof Error ? error.message : 'Unknown error';
      console.warn(`[agmarknet] Unexpected error for ${resourceId}: ${redactSecrets(rawMsg, apiKey)}`);
      res.status(502).json({
        ok: false,
        configured: true,
        source: 'agmarknet',
        resourceId,
        errorCode: 'NETWORK_ERROR',
        message: 'Official Gujarat market data is temporarily unavailable.',
        records: [],
      });
    }
  });

  // Visit Request transactional email notification endpoint (Resend, server-side only).
  // Features: strict backend validation, IP rate limiting, and idempotency by requestId.
  const VISIT_EMAIL_RATE_LIMIT_MAX = 5;
  const VISIT_EMAIL_RATE_WINDOW_MS = 10 * 60 * 1000;
  const visitEmailRateBuckets = new Map<string, number[]>();
  const sentVisitEmailIds = new Map<string, { sentAt: string; emailId?: string }>();

  app.post('/api/visit-notifications', async (req, res) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
        .split(',')[0]
        .trim()
        .slice(0, 64);

    // Sliding-window IP rate limit
    const now = Date.now();
    const recent = (visitEmailRateBuckets.get(clientIp) || []).filter(
      (ts) => now - ts < VISIT_EMAIL_RATE_WINDOW_MS
    );
    if (recent.length >= VISIT_EMAIL_RATE_LIMIT_MAX) {
      res.status(429).json({
        ok: false,
        emailSent: false,
        emailStatus: 'failed',
        message: 'Too many notification requests. Please wait a few minutes.',
      });
      return;
    }
    recent.push(now);
    visitEmailRateBuckets.set(clientIp, recent);

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;

    const requestId = sanitizeFilter(body.requestId, 64);
    const sellerName = sanitizeFilter(body.sellerName, 120);
    const rawPhone = sanitizeFilter(body.phone, 25);
    const phoneDigits = rawPhone.replace(/\D/g, '');
    const email = sanitizeFilter(body.email, 200);
    const sellerCategory =
      body.sellerCategory === 'mill_owner' ? 'mill_owner' : body.sellerCategory === 'farmer' ? 'farmer' : null;
    const village = sanitizeFilter(body.village, 120);
    const district = sanitizeFilter(body.district, 120);
    const address = sanitizeFilter(body.address, 400);
    const mapsUrl = sanitizeFilter(body.mapsUrl, 400);
    const preferredDate = sanitizeFilter(body.preferredDate, 40);
    const preferredTime = sanitizeFilter(body.preferredTime, 60);
    const commoditiesSummary = sanitizeFilter(body.commoditiesSummary, 500);
    const productDetails = sanitizeFilter(body.productDetails, 500);
    const instructions = sanitizeFilter(body.instructions, 800);
    const unit =
      body.unit === 'kg' || body.unit === 'metric_ton' || body.unit === 'quintal'
        ? body.unit
        : 'quintal';
    const quantity = parsePriceNumber(body.quantity) ?? 0;
    const estimatedTotalQuintals = parsePriceNumber(body.estimatedTotalQuintals) ?? 0;

    if (!requestId || !/^[a-zA-Z0-9_-]{4,64}$/.test(requestId)) {
      res.status(400).json({ ok: false, emailSent: false, emailStatus: 'failed', message: 'Invalid request ID.' });
      return;
    }
    if (!sellerName || !sellerCategory || !commoditiesSummary) {
      res.status(400).json({
        ok: false,
        emailSent: false,
        emailStatus: 'failed',
        message: 'Missing required visit request fields.',
      });
      return;
    }
    if (!/^\d{10}$/.test(phoneDigits)) {
      res.status(400).json({
        ok: false,
        emailSent: false,
        emailStatus: 'failed',
        message: 'Phone number must be 10 digits.',
      });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        ok: false,
        emailSent: false,
        emailStatus: 'failed',
        message: 'Invalid email address format.',
      });
      return;
    }

    // Prevent duplicate email notifications on retries for the same requestId
    const already = sentVisitEmailIds.get(requestId);
    if (already) {
      res.status(200).json({
        ok: true,
        requestId,
        duplicate: true,
        emailSent: true,
        emailStatus: 'sent',
        sentAt: already.sentAt,
        message: 'Email notification was already sent for this request ID.',
      });
      return;
    }

    const appUrl = stripQuotes(process.env.APP_URL || '');
    const adminPanelUrl =
      appUrl && !appUrl.startsWith('MY_') && /^https?:\/\//i.test(appUrl) ? appUrl : undefined;

    const emailPayload: VisitEmailPayload = {
      requestId,
      sellerName,
      phone: phoneDigits,
      email: email || undefined,
      sellerCategory,
      village,
      district,
      address,
      mapsUrl,
      preferredDate,
      preferredTime,
      commoditiesSummary,
      quantity,
      unit,
      estimatedTotalQuintals,
      productDetails,
      instructions,
      submittedAt: new Date().toISOString(),
      adminPanelUrl,
    };

    const result = await sendVisitRequestNotificationEmail(emailPayload);
    const sentAt = new Date().toISOString();
    if (result.sent) {
      sentVisitEmailIds.set(requestId, { sentAt, emailId: result.emailId });
    }

    // Always return HTTP 200 after validation so email delivery failure never breaks the saved request
    res.status(200).json({
      ok: true,
      requestId,
      emailSent: result.sent,
      emailStatus: result.status,
      emailMessage: result.message,
      emailError: result.error,
      sentAt: result.sent ? sentAt : undefined,
    });
  });

  app.get('/api/health', (_req, res) => {
    const apiKey = resolveApiKey(process.env.DATA_GOV_API_KEY);
    const { resourceId, usedDefault } = resolveResourceId(process.env.AGMARKNET_RESOURCE_ID);
    const history = loadHistoryStore();
    res.json({
      status: 'ok',
      agmarknetConfigured: Boolean(apiKey),
      agmarknetResourceId: resourceId,
      usedDefaultResourceId: usedDefault,
      cacheTtlSeconds: MARKET_CACHE_TTL_MS / 1000,
      historyDatesStored: Object.keys(history.byDate).length,
      lastFetchError: lastFetchErrorMessage ? 'Upstream error occurred' : null,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adarsh Traders server running on http://localhost:${PORT}`);
  });

  // Background daily history builder: gently refreshes Gujarat data on a schedule
  // so price history accumulates automatically without blocking startup.
  const apiKey = resolveApiKey(process.env.DATA_GOV_API_KEY);
  const { resourceId, usedDefault } = resolveResourceId(process.env.AGMARKNET_RESOURCE_ID);
  if (apiKey) {
    setInterval(() => {
      void loadGujaratSnapshot(resourceId, usedDefault, apiKey, true).catch((err) => {
        console.warn('[agmarknet] Scheduled daily refresh skipped:', err instanceof Error ? err.message : err);
      });
    }, DAILY_REFRESH_INTERVAL_MS).unref();
  }
}

void startServer();
