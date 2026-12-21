export type GujaratRegion =
  | 'Saurashtra'
  | 'North Gujarat'
  | 'Central Gujarat'
  | 'South Gujarat'
  | 'Kutch';

export const GUJARAT_REGIONS: GujaratRegion[] = [
  'Saurashtra',
  'North Gujarat',
  'Central Gujarat',
  'South Gujarat',
  'Kutch',
];

export interface GujaratDistrictDef {
  canonical: string;
  region: GujaratRegion;
  aliases: string[];
}

/**
 * Complete reference list of all 33 districts of Gujarat with real Agmarknet spelling variants.
 */
export const GUJARAT_DISTRICTS: GujaratDistrictDef[] = [
  // Saurashtra (11)
  { canonical: 'Amreli', region: 'Saurashtra', aliases: ['amreli'] },
  { canonical: 'Bhavnagar', region: 'Saurashtra', aliases: ['bhavnagar', 'bhavanagar'] },
  { canonical: 'Botad', region: 'Saurashtra', aliases: ['botad'] },
  {
    canonical: 'Devbhumi Dwarka',
    region: 'Saurashtra',
    aliases: ['devbhumi dwarka', 'devbhoomi dwarka', 'dwarka', 'jam khambhalia', 'khambhalia'],
  },
  {
    canonical: 'Gir Somnath',
    region: 'Saurashtra',
    aliases: ['gir somnath', 'somnath', 'veraval'],
  },
  { canonical: 'Jamnagar', region: 'Saurashtra', aliases: ['jamnagar'] },
  { canonical: 'Junagadh', region: 'Saurashtra', aliases: ['junagadh', 'junagarh'] },
  { canonical: 'Morbi', region: 'Saurashtra', aliases: ['morbi', 'morvi'] },
  { canonical: 'Porbandar', region: 'Saurashtra', aliases: ['porbandar', 'porbander'] },
  { canonical: 'Rajkot', region: 'Saurashtra', aliases: ['rajkot'] },
  {
    canonical: 'Surendranagar',
    region: 'Saurashtra',
    aliases: ['surendranagar', 'surendra nagar', 'surendarnagar'],
  },

  // North Gujarat (6)
  { canonical: 'Aravalli', region: 'North Gujarat', aliases: ['aravalli', 'arvalli'] },
  {
    canonical: 'Banaskantha',
    region: 'North Gujarat',
    aliases: ['banaskantha', 'banaskanth', 'banas kantha'],
  },
  { canonical: 'Gandhinagar', region: 'North Gujarat', aliases: ['gandhinagar', 'gandhi nagar'] },
  { canonical: 'Mehsana', region: 'North Gujarat', aliases: ['mehsana', 'mahesana', 'maheshana'] },
  { canonical: 'Patan', region: 'North Gujarat', aliases: ['patan'] },
  {
    canonical: 'Sabarkantha',
    region: 'North Gujarat',
    aliases: ['sabarkantha', 'sabarkath', 'sabar kantha'],
  },

  // Central Gujarat (8)
  { canonical: 'Ahmedabad', region: 'Central Gujarat', aliases: ['ahmedabad', 'ahmadabad'] },
  { canonical: 'Anand', region: 'Central Gujarat', aliases: ['anand'] },
  {
    canonical: 'Chhota Udaipur',
    region: 'Central Gujarat',
    aliases: ['chhota udaipur', 'chhotaudepur', 'chhota udepur'],
  },
  { canonical: 'Dahod', region: 'Central Gujarat', aliases: ['dahod', 'dohad'] },
  { canonical: 'Kheda', region: 'Central Gujarat', aliases: ['kheda', 'kaira'] },
  { canonical: 'Mahisagar', region: 'Central Gujarat', aliases: ['mahisagar', 'mahi sagar'] },
  {
    canonical: 'Panchmahal',
    region: 'Central Gujarat',
    aliases: ['panchmahal', 'panchmahals', 'panch mahals', 'panch mahal'],
  },
  { canonical: 'Vadodara', region: 'Central Gujarat', aliases: ['vadodara', 'baroda'] },

  // South Gujarat (7)
  { canonical: 'Bharuch', region: 'South Gujarat', aliases: ['bharuch', 'broach'] },
  { canonical: 'Dang', region: 'South Gujarat', aliases: ['dang', 'dangs', 'the dangs'] },
  { canonical: 'Narmada', region: 'South Gujarat', aliases: ['narmada'] },
  { canonical: 'Navsari', region: 'South Gujarat', aliases: ['navsari', 'navasari'] },
  { canonical: 'Surat', region: 'South Gujarat', aliases: ['surat'] },
  { canonical: 'Tapi', region: 'South Gujarat', aliases: ['tapi'] },
  { canonical: 'Valsad', region: 'South Gujarat', aliases: ['valsad', 'bulsar'] },

  // Kutch (1)
  { canonical: 'Kutch', region: 'Kutch', aliases: ['kutch', 'kachchh', 'kutchh', 'kachh'] },
];

export const ALL_GUJARAT_DISTRICT_NAMES = GUJARAT_DISTRICTS.map((d) => d.canonical).sort();

const DISTRICT_ALIAS_MAP = new Map<string, GujaratDistrictDef>();
for (const def of GUJARAT_DISTRICTS) {
  DISTRICT_ALIAS_MAP.set(def.canonical.toLowerCase(), def);
  for (const alias of def.aliases) {
    DISTRICT_ALIAS_MAP.set(alias.toLowerCase(), def);
  }
}

export function normalizeGujaratDistrict(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Unknown';
  const lower = cleaned.toLowerCase();
  const exact = DISTRICT_ALIAS_MAP.get(lower);
  if (exact) return exact.canonical;
  for (const def of GUJARAT_DISTRICTS) {
    if (def.aliases.some((alias) => lower.includes(alias))) {
      return def.canonical;
    }
  }
  return cleaned;
}

export function getGujaratRegionForDistrict(district: string): GujaratRegion | 'Other' {
  const canonical = normalizeGujaratDistrict(district).toLowerCase();
  const def = DISTRICT_ALIAS_MAP.get(canonical);
  return def ? def.region : 'Other';
}

/**
 * Priority Gujarat markets in display order (shown first, never excluding other markets).
 * Supports fuzzy spelling variants such as Bhanvad/Bhanwad, Khambhalia/Khambalia, etc.
 */
export const PRIORITY_MARKET_PATTERNS: { label: string; terms: string[] }[] = [
  { label: 'Bhanvad', terms: ['bhanvad', 'bhanwad'] },
  { label: 'Gondal', terms: ['gondal'] },
  { label: 'Jamnagar', terms: ['jamnagar'] },
  { label: 'Junagadh', terms: ['junagadh', 'junagarh'] },
  { label: 'Rajkot', terms: ['rajkot'] },
  { label: 'Porbandar', terms: ['porbandar', 'porbander'] },
  { label: 'Dhoraji', terms: ['dhoraji'] },
  { label: 'Jetpur', terms: ['jetpur'] },
  { label: 'Upleta', terms: ['upleta'] },
  { label: 'Keshod', terms: ['keshod'] },
  { label: 'Visavadar', terms: ['visavadar'] },
  { label: 'Amreli', terms: ['amreli'] },
  { label: 'Bhavnagar', terms: ['bhavnagar'] },
  { label: 'Mahuva', terms: ['mahuva'] },
  { label: 'Botad', terms: ['botad'] },
  { label: 'Surendranagar', terms: ['surendranagar'] },
  { label: 'Morbi', terms: ['morbi', 'morvi'] },
  { label: 'Dwarka / Khambhalia', terms: ['khambhalia', 'khambalia', 'dwarka'] },
  { label: 'Somnath / Veraval', terms: ['veraval', 'somnath'] },
  { label: 'Unjha', terms: ['unjha'] },
  { label: 'Mehsana', terms: ['mehsana', 'mahesana'] },
  { label: 'Palanpur', terms: ['palanpur'] },
  { label: 'Deesa', terms: ['deesa'] },
  { label: 'Patan', terms: ['patan'] },
  { label: 'Himatnagar', terms: ['himatnagar', 'himmatnagar'] },
  { label: 'Ahmedabad', terms: ['ahmedabad'] },
  { label: 'Vadodara', terms: ['vadodara', 'baroda'] },
  { label: 'Surat', terms: ['surat'] },
  { label: 'Bharuch', terms: ['bharuch'] },
  { label: 'Anand', terms: ['anand'] },
  { label: 'Nadiad', terms: ['nadiad', 'nadiyad'] },
  { label: 'Godhra', terms: ['godhra'] },
];

export function getPriorityMarketRank(market: string): number {
  const lower = market.toLowerCase();
  for (let i = 0; i < PRIORITY_MARKET_PATTERNS.length; i += 1) {
    if (PRIORITY_MARKET_PATTERNS[i].terms.some((t) => lower.includes(t))) {
      return i;
    }
  }
  return PRIORITY_MARKET_PATTERNS.length;
}

/**
 * The four priority trading commodities (shown first, never excluding other approved crops).
 */
export const PRIORITY_COMMODITIES = [
  { key: 'groundnut', label: 'Groundnut', canonical: 'Groundnut / Peanuts' },
  { key: 'chana', label: 'Chana', canonical: 'Gram / Chana (Whole)' },
  { key: 'dhaniya', label: 'Dhaniya', canonical: 'Coriander Seed' },
  { key: 'jeera', label: 'Jeera', canonical: 'Cumin / Jeera' },
] as const;

export function getPriorityCommodityRank(websiteCommodity: string): number {
  const idx = PRIORITY_COMMODITIES.findIndex((p) => p.canonical === websiteCommodity);
  return idx === -1 ? PRIORITY_COMMODITIES.length : idx;
}
