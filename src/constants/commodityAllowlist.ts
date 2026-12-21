import { CommodityCategory } from '../types/domain';

export interface CommodityMappingRule {
  /** Stable identifier used for API filtering and grouping */
  id: string;
  /** Canonical website display name */
  websiteCommodity: string;
  /** Matches Product/Catalog CommodityCategory */
  category: CommodityCategory;
  /** High-level business group */
  group: 'gram' | 'cumin' | 'groundnut' | 'pulses' | 'seeds_grains';
  /**
   * Normalized exact official Agmarknet / data.gov.in commodity names and approved aliases.
   * Matching runs on normalized strings (lowercase, punctuation removed, single-spaced)
   * ONLY after strict exclusion rules pass.
   */
  exactNormalizedNames: string[];
  /**
   * Additional safety tokens that MUST NOT appear in the normalized raw name
   * for this rule (prevents Dal/Oil/Flour/Vegetable Pod confusion).
   */
  forbiddenTokens?: string[];
}

export interface AllowedCommodityMatch {
  ruleId: string;
  websiteCommodity: string;
  officialCommodity: string;
  normalizedCommodity: string;
  category: CommodityCategory;
  group: CommodityMappingRule['group'];
  reason: string;
}

export interface CommodityClassification {
  originalCommodity: string;
  normalizedCommodity: string;
  included: boolean;
  ruleId: string | null;
  websiteCommodity: string | null;
  category: CommodityCategory | null;
  group: CommodityMappingRule['group'] | null;
  reason: string;
}

/**
 * Normalize an official Agmarknet commodity name for strict comparison.
 * Handles inconsistent spacing/punctuation such as:
 *   "Black Gram(Urd Beans)(Whole)" -> "black gram urd beans whole"
 *   "Cummin Seed(Jeera)"           -> "cummin seed jeera"
 *   "Red gram/Arhar/Tur(whole)"    -> "red gram arhar tur whole"
 */
export function normalizeCommodityName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Global exact normalized names that are ALWAYS excluded (vegetables, fruits, leafy herbs,
 * vegetable pods, processed items).
 */
export const EXCLUDED_EXACT_COMMODITIES = new Set<string>([
  'potato',
  'tomato',
  'onion',
  'onion green',
  'bhindi ladies finger',
  'bhindi',
  'ladies finger',
  'brinjal',
  'eggplant',
  'cabbage',
  'cauliflower',
  'green chilli',
  'green chilly',
  'chilli',
  'pumpkin',
  'carrot',
  'raddish',
  'radish',
  'bottle gourd',
  'bitter gourd',
  'ridgeguard tori',
  'ridge gourd',
  'snakeguard',
  'snake gourd',
  'ashgourd',
  'ash gourd',
  'little gourd kundru',
  'pointed gourd parval',
  'cucumbar kheera',
  'cucumber',
  'coriander leaves',
  'ginger green',
  'ginger dry',
  'garlic',
  'lemon',
  'lime',
  'apple',
  'banana',
  'guava',
  'pomegranate',
  'papaya',
  'mango',
  'grapes',
  'chikoos sapota',
  'ber zizyphus borehannu',
  'seetapal',
  'sweet potato',
  'turnip',
  'capsicum',
  'beetroot',
  'guar',
  'gwar',
  'cluster beans',
  'green peas',
  'peas wet',
  'cowpea veg',
  'field bean anumulu',
  'indian beans seam',
  'french beans',
  'broad beans',
  'pegeon pea arhar fali',
  'pigeon pea arhar fali',
  'arhar fali',
  'gram raw chholia',
  'chholia',
  'moath dal',
  'masur dal',
  'bengal gram dal chana dal',
  'green gram dal moong dal',
  'black gram dal urd dal',
  'arhar dal tur dal',
]);

/**
 * Tokens that indicate processed goods, oils, flours, dals, or fresh produce.
 * Checked as whole-word tokens against the normalized commodity name.
 */
const GLOBAL_FORBIDDEN_TOKENS = new Set<string>([
  'oil',
  'cake',
  'meal',
  'flour',
  'atta',
  'ata',
  'maida',
  'besan',
  'powder',
  'paste',
  'dal',
  'daal',
  'dhall',
  'split',
  'leaves',
  'leaf',
  'veg',
  'vegetable',
  'wet',
  'fali',
  'chholia',
  'roasted',
  'fried',
  'butter',
  'milk',
  'juice',
  'fruit',
  'pickle',
  'bran',
  'suji',
  'rava',
  'dalia',
  'papad',
  'sprouts',
]);

/**
 * Configurable allowlist mapping official Agmarknet (data.gov.in) commodity names
 * to Adarsh Traders' canonical website commodities.
 *
 * Add/edit entries here when enabling additional whole agricultural commodities.
 */
export const COMMODITY_ALLOWLIST: CommodityMappingRule[] = [
  {
    id: 'chana-whole',
    websiteCommodity: 'Gram / Chana (Whole)',
    category: 'gram',
    group: 'gram',
    exactNormalizedNames: [
      'bengal gram gram whole',
      'bengal gram whole',
      'gram whole',
      'gram',
      'chana',
      'chana whole',
      'desi chana',
      'bengal gram',
      'chickpea',
      'chickpeas',
    ],
    forbiddenTokens: ['raw', 'green', 'kabuli', 'dal', 'split', 'besan', 'flour'],
  },
  {
    id: 'kabuli-chana',
    websiteCommodity: 'Kabuli Chana / Chickpeas',
    category: 'gram',
    group: 'gram',
    exactNormalizedNames: [
      'kabuli chana chickpeas white',
      'kabuli chana',
      'kabuli gram',
      'kabuli chickpeas',
      'white chickpeas',
    ],
    forbiddenTokens: ['raw', 'green', 'dal', 'split'],
  },
  {
    id: 'cumin-jeera',
    websiteCommodity: 'Cumin / Jeera',
    category: 'cumin',
    group: 'cumin',
    exactNormalizedNames: [
      // Agmarknet officially spells cumin as "Cummin Seed(Jeera)"
      'cummin seed jeera',
      'cumin seed jeera',
      'cumin seed',
      'cummin seed',
      'cumin seeds',
      'cummin seeds',
      'cumin',
      'jeera',
    ],
    forbiddenTokens: ['black', 'caraway', 'powder', 'oil', 'leaves'],
  },
  {
    id: 'groundnut',
    websiteCommodity: 'Groundnut / Peanuts',
    category: 'groundnut',
    group: 'groundnut',
    exactNormalizedNames: [
      'groundnut',
      'ground nut',
      'ground nut seed',
      'groundnut seed',
      'groundnut seeds',
      'groundnut pods',
      'groundnut pods raw',
      'groundnut with shell',
      'groundnut shell',
      'peanut',
      'peanuts',
    ],
    forbiddenTokens: ['oil', 'cake', 'meal', 'butter', 'split', 'flour', 'roasted'],
  },
  {
    id: 'moong-whole',
    websiteCommodity: 'Green Moong (Whole)',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: [
      'green gram moong whole',
      'green gram whole',
      'green moong',
      'green moong whole',
      'moong whole',
      'moong',
      'mung bean',
      'mung beans',
    ],
    forbiddenTokens: ['dal', 'split', 'flour', 'fali', 'veg'],
  },
  {
    id: 'urad-whole',
    websiteCommodity: 'Black Gram / Urad (Whole)',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: [
      'black gram urd beans whole',
      'black gram whole',
      'black gram',
      'urad whole',
      'urad',
      'urd beans whole',
      'urd whole',
    ],
    forbiddenTokens: ['dal', 'split', 'flour', 'papad'],
  },
  {
    id: 'arhar-tur-whole',
    websiteCommodity: 'Arhar / Tur (Whole)',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: [
      'red gram arhar tur whole',
      'arhar tur red gram whole',
      'arhar whole',
      'tur whole',
      'toor whole',
      'red gram whole',
      'pigeon pea whole',
      'arhar',
      'tur',
    ],
    forbiddenTokens: ['fali', 'dal', 'split', 'green', 'veg', 'wet'],
  },
  {
    id: 'masoor-whole',
    websiteCommodity: 'Masoor / Lentil (Whole)',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: [
      'lentil masur whole',
      'lentil masoor whole',
      'masur whole',
      'masoor whole',
      'lentil whole',
      'red lentil whole',
    ],
    forbiddenTokens: ['dal', 'split', 'flour'],
  },
  {
    id: 'moth-whole',
    websiteCommodity: 'Moth Bean (Whole)',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: [
      'moth whole',
      'moath whole',
      'moth bean',
      'moth beans',
      'moath',
      'matki',
    ],
    forbiddenTokens: ['dal', 'split', 'flour'],
  },
  {
    id: 'dry-field-pea',
    websiteCommodity: 'Dry Field Pea',
    category: 'pulses',
    group: 'pulses',
    exactNormalizedNames: ['field pea', 'dry peas', 'peas dry', 'white peas', 'yellow peas'],
    forbiddenTokens: ['green', 'wet', 'veg'],
  },
  {
    id: 'sesame-til',
    websiteCommodity: 'Sesame / Til',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: [
      'sesamum sesame gingelly til',
      'sesame seed',
      'sesame seeds',
      'sesame',
      'sesamum',
      'til',
      'gingelly',
    ],
    forbiddenTokens: ['oil', 'cake'],
  },
  {
    id: 'coriander-seed',
    websiteCommodity: 'Coriander Seed',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: [
      // Agmarknet frequently spells coriander as "Corriander seed"
      'corriander seed',
      'coriander seed',
      'coriander seeds',
      'dhaniya seed',
      'dry coriander',
    ],
    forbiddenTokens: ['leaves', 'leaf', 'green', 'powder', 'oil'],
  },
  {
    id: 'castor-seed',
    websiteCommodity: 'Castor Seed',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['castor seed', 'castor seeds'],
    forbiddenTokens: ['oil', 'cake'],
  },
  {
    id: 'mustard-seed',
    websiteCommodity: 'Mustard Seed',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['mustard', 'mustard seed', 'mustard seeds', 'rai', 'sarson'],
    forbiddenTokens: ['oil', 'cake', 'leaves', 'saag'],
  },
  {
    id: 'guar-seed',
    websiteCommodity: 'Guar Seed',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['guar seed cluster beans seed', 'guar seed', 'gwar seed'],
    forbiddenTokens: ['fali', 'veg', 'green'],
  },
  {
    id: 'soyabean',
    websiteCommodity: 'Soyabean',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['soyabean', 'soybean', 'soya bean'],
    forbiddenTokens: ['oil', 'cake', 'meal', 'flour', 'milk'],
  },
  {
    id: 'wheat',
    websiteCommodity: 'Wheat',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['wheat', 'wheat whole'],
    forbiddenTokens: ['flour', 'atta', 'ata', 'maida', 'bran', 'dalia', 'suji', 'rava'],
  },
  {
    id: 'bajra',
    websiteCommodity: 'Bajra (Pearl Millet)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['bajra pearl millet cumbu', 'bajra', 'pearl millet'],
    forbiddenTokens: ['flour', 'atta', 'ata'],
  },
  {
    id: 'jowar',
    websiteCommodity: 'Jowar (Sorghum)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['jowar sorghum', 'jowar', 'sorghum'],
    forbiddenTokens: ['flour', 'atta', 'ata'],
  },
  {
    id: 'barley',
    websiteCommodity: 'Barley (Jau)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['barley jau', 'barley', 'jau'],
    forbiddenTokens: ['flour', 'atta', 'malt'],
  },
  {
    id: 'maize',
    websiteCommodity: 'Maize (Corn)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['maize'],
    forbiddenTokens: ['sweet', 'baby', 'flour', 'starch', 'oil', 'green'],
  },
  {
    id: 'linseed',
    websiteCommodity: 'Linseed (Flaxseed)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['linseed', 'flaxseed'],
    forbiddenTokens: ['oil', 'cake'],
  },
  {
    id: 'niger-seed',
    websiteCommodity: 'Niger Seed (Ramtil)',
    category: 'other',
    group: 'seeds_grains',
    exactNormalizedNames: ['niger seed ramtil', 'niger seed', 'ramtil'],
    forbiddenTokens: ['oil', 'cake'],
  },
];

// Build an O(1) lookup index from exact normalized name -> mapping rule.
const EXACT_NAME_INDEX = new Map<string, CommodityMappingRule>();
for (const rule of COMMODITY_ALLOWLIST) {
  for (const name of rule.exactNormalizedNames) {
    EXACT_NAME_INDEX.set(normalizeCommodityName(name), rule);
  }
}

/**
 * Fresh/raw green produce names that share a word with dry whole commodities
 * (e.g., "Gram Raw(Chholia)" is fresh green immature chickpea sold in vegetable yards,
 * NOT dry whole Bengal Gram).
 */
const FRESH_RAW_EXACT_NAMES = new Set<string>([
  'gram raw chholia',
  'chholia',
  'green peas',
  'peas wet',
  'pegeon pea arhar fali',
  'pigeon pea arhar fali',
  'arhar fali',
  'guar',
  'gwar',
  'cluster beans',
  'cowpea veg',
  'sweet corn',
  'baby corn',
  'coriander leaves',
  'methi leaves',
  'onion green',
  'ginger green',
  'green chilli',
  'green chilly',
]);

/**
 * Core target commodity names requested for Adarsh Traders' Gujarat mandi feed.
 * Kept in this single constants file so backend and tests share the same allow-list.
 */
export const TARGET_GUJARAT_GOV_COMMODITIES = [
  'Groundnut',
  'Bengal Gram(Gram)(Whole)',
  'Corriander seed',
  'Cummin Seed(Jeera)',
  'Green Gram(Moong)(Whole)',
  'Black Gram(Urd Beans)(Whole)',
  'Red gram/Arhar/Tur(whole)',
  'Lentil(Masur)(Whole)',
  'Sesamum(Sesame,Gingelly,Til)',
  'Castor Seed',
  'Mustard',
] as const;

/**
 * Full transparent commodity classification returning inclusion status and human-readable reason.
 * IMPORTANT: Evaluates the EXPLICIT ALLOW-LIST FIRST (with strict safety guards against
 * leaves/dal/oil/split/raw variants), and only then applies vegetable/fruit/herb reject rules.
 */
export function classifyCommodity(rawCommodity: string): CommodityClassification {
  const originalCommodity = rawCommodity.trim();
  if (!originalCommodity) {
    return {
      originalCommodity: '',
      normalizedCommodity: '',
      included: false,
      ruleId: null,
      websiteCommodity: null,
      category: null,
      group: null,
      reason: 'Excluded: missing commodity name',
    };
  }

  const normalized = normalizeCommodityName(originalCommodity);
  if (!normalized) {
    return {
      originalCommodity,
      normalizedCommodity: '',
      included: false,
      ruleId: null,
      websiteCommodity: null,
      category: null,
      group: null,
      reason: 'Excluded: invalid commodity name after normalization',
    };
  }

  const tokens = normalized.split(' ');

  // 1. Explicit ALLOW-LIST check FIRST (case-insensitive normalized spelling variants).
  //    Guards ensure e.g. "Corriander seed" is ACCEPTED while "Coriander(Leaves)" falls through
  //    to reject rules, and "Bengal Gram(Gram)(Whole)" is ACCEPTED while "Gram Dal" / "Gram Raw(Chholia)"
  //    are rejected.
  const rule = EXACT_NAME_INDEX.get(normalized);
  if (rule) {
    const blockedByGlobalToken = tokens.find((t) => GLOBAL_FORBIDDEN_TOKENS.has(t));
    if (blockedByGlobalToken) {
      return {
        originalCommodity,
        normalizedCommodity: normalized,
        included: false,
        ruleId: null,
        websiteCommodity: null,
        category: null,
        group: null,
        reason: `Excluded: processed/non-whole indicator token "${blockedByGlobalToken}"`,
      };
    }

    if (rule.forbiddenTokens) {
      const blockedByRule = tokens.find((t) => rule.forbiddenTokens!.includes(t));
      if (blockedByRule) {
        return {
          originalCommodity,
          normalizedCommodity: normalized,
          included: false,
          ruleId: null,
          websiteCommodity: null,
          category: null,
          group: null,
          reason: `Excluded: disallowed modifier "${blockedByRule}" for ${rule.websiteCommodity}`,
        };
      }
    }

    return {
      originalCommodity,
      normalizedCommodity: normalized,
      included: true,
      ruleId: rule.id,
      websiteCommodity: rule.websiteCommodity,
      category: rule.category,
      group: rule.group,
      reason: `Included: matched approved whole commodity "${rule.websiteCommodity}"`,
    };
  }

  // 2. Reject rules for fresh/raw green produce that share words with dry whole commodities
  if (FRESH_RAW_EXACT_NAMES.has(normalized)) {
    return {
      originalCommodity,
      normalizedCommodity: normalized,
      included: false,
      ruleId: null,
      websiteCommodity: null,
      category: null,
      group: null,
      reason: 'Excluded: fresh green/raw vegetable or leafy produce (not dry whole trading commodity)',
    };
  }

  // 3. Explicit global exclusion list (vegetables, fruits, processed dals)
  if (EXCLUDED_EXACT_COMMODITIES.has(normalized)) {
    const isDal = normalized.includes('dal') || normalized.includes('split');
    return {
      originalCommodity,
      normalizedCommodity: normalized,
      included: false,
      ruleId: null,
      websiteCommodity: null,
      category: null,
      group: null,
      reason: isDal
        ? 'Excluded: processed split/dal (distinct from whole pulse/gram)'
        : 'Excluded: non-trading vegetable, fruit, or produce item',
    };
  }

  // 4. Processed/non-whole indicator tokens (oils, cakes, flours, dals, splits, leaves, veg, wet, fali)
  for (const token of tokens) {
    if (GLOBAL_FORBIDDEN_TOKENS.has(token)) {
      return {
        originalCommodity,
        normalizedCommodity: normalized,
        included: false,
        ruleId: null,
        websiteCommodity: null,
        category: null,
        group: null,
        reason: `Excluded: processed/non-whole indicator token "${token}"`,
      };
    }
  }

  // 5. Fallback: not present in allow-list
  return {
    originalCommodity,
    normalizedCommodity: normalized,
    included: false,
    ruleId: null,
    websiteCommodity: null,
    category: null,
    group: null,
    reason: 'Excluded: commodity not in Adarsh Traders approved whole-commodity allowlist',
  };
}

/**
 * Strictly match an official Agmarknet commodity string against Adarsh Traders' allowlist.
 * Delegates to classifyCommodity() so there is only one classification rule engine.
 */
export function matchAllowedCommodity(rawCommodity: string): AllowedCommodityMatch | null {
  const result = classifyCommodity(rawCommodity);
  if (!result.included || !result.ruleId || !result.websiteCommodity || !result.category || !result.group) {
    return null;
  }
  return {
    ruleId: result.ruleId,
    websiteCommodity: result.websiteCommodity,
    officialCommodity: result.originalCommodity,
    normalizedCommodity: result.normalizedCommodity,
    category: result.category,
    group: result.group,
    reason: result.reason,
  };
}

/**
 * Check whether an already-matched commodity satisfies an optional API filter
 * (matches by ruleId, category, group, or canonical websiteCommodity name).
 */
export function matchesRequestedCommodityFilter(
  match: AllowedCommodityMatch,
  requestedFilter: string
): boolean {
  const f = requestedFilter.trim().toLowerCase();
  if (!f || f === 'all') return true;
  if (match.ruleId === f) return true;
  if (match.category === f) return true;
  if (match.group === f) return true;
  if (normalizeCommodityName(match.websiteCommodity) === normalizeCommodityName(f)) return true;
  if (normalizeCommodityName(match.officialCommodity) === normalizeCommodityName(f)) return true;
  return false;
}

export const TRADING_COMMODITY_CATEGORIES: { id: string; label: string }[] = [
  { id: 'all', label: 'All Trading Commodities' },
  { id: 'gram', label: 'Gram / Chana (Whole)' },
  { id: 'cumin', label: 'Cumin / Jeera' },
  { id: 'groundnut', label: 'Groundnut / Peanuts' },
  { id: 'pulses', label: 'Whole Pulses' },
  { id: 'seeds_grains', label: 'Seeds & Grains' },
];
