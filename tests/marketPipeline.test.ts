import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyCommodity,
  matchAllowedCommodity,
  normalizeCommodityName,
} from '../src/constants/commodityAllowlist';
import {
  buildRecordIdentityKey,
  deriveFilteredView,
  getGujaratPriorityRank,
  isGujaratState,
  normalizeStateName,
  parseDDMMYYYY,
  processRawAgmarknetRows,
  sanitizeDependentFilters,
  selectLatestPerCommodityMarket,
} from '../src/utils/marketPipeline';
import { formatSourceLabel, ratePerKgFromQuintal } from '../src/utils/calculations';

describe('Commodity normalization and classification', () => {
  it('normalizes official Agmarknet spellings cleanly', () => {
    assert.equal(normalizeCommodityName('Black Gram(Urd Beans)(Whole)'), 'black gram urd beans whole');
    assert.equal(normalizeCommodityName('Cummin Seed(Jeera)'), 'cummin seed jeera');
    assert.equal(normalizeCommodityName('Red gram/Arhar/Tur(whole)'), 'red gram arhar tur whole');
    assert.equal(normalizeCommodityName('Peas(Dry)'), 'peas dry');
  });

  it('includes whole agricultural trading commodities with transparent reasons', () => {
    const allowed: [string, string][] = [
      ['Bengal Gram(Gram)(Whole)', 'Gram / Chana (Whole)'],
      ['Kabuli Chana(Chickpeas-White)', 'Kabuli Chana / Chickpeas'],
      ['Cummin Seed(Jeera)', 'Cumin / Jeera'],
      ['Groundnut', 'Groundnut / Peanuts'],
      ['Ground Nut Seed', 'Groundnut / Peanuts'],
      ['Groundnut pods(raw)', 'Groundnut / Peanuts'],
      ['Green Gram(Moong)(Whole)', 'Green Moong (Whole)'],
      ['Black Gram(Urd Beans)(Whole)', 'Black Gram / Urad (Whole)'],
      ['Red gram/Arhar/Tur(whole)', 'Arhar / Tur (Whole)'],
      ['Lentil(Masur)(Whole)', 'Masoor / Lentil (Whole)'],
      ['Peas(Dry)', 'Dry Field Pea'],
      ['Field Pea', 'Dry Field Pea'],
      ['Sesamum(Sesame,Gingelly,Til)', 'Sesame / Til'],
      ['Corriander seed', 'Coriander Seed'],
      ['Mustard', 'Mustard Seed'],
      ['Castor Seed', 'Castor Seed'],
      ['Guar Seed(Cluster Beans Seed)', 'Guar Seed'],
      ['Soyabean', 'Soyabean'],
      ['Wheat', 'Wheat'],
      ['Bajra(Pearl Millet/Cumbu)', 'Bajra (Pearl Millet)'],
      ['Jowar(Sorghum)', 'Jowar (Sorghum)'],
    ];

    for (const [raw, expected] of allowed) {
      const cls = classifyCommodity(raw);
      assert.equal(cls.included, true, `Expected "${raw}" to be included`);
      assert.equal(cls.websiteCommodity, expected);
      assert.match(cls.reason, /^Included:/);
      assert.ok(matchAllowedCommodity(raw));
    }
  });

  it('excludes vegetables, fruits, raw green chholia, processed dals, oils, and flours', () => {
    const rejected = [
      'Gram Raw(Chholia)',
      'Bengal Gram Dal (Chana Dal)',
      'Green Gram Dal(Moong Dal)',
      'Red gram split/Arhar dal/Tur dal',
      'Black Gram Dal(Urd Dal)',
      'Masur Dal',
      'Moath Dal',
      'Groundnut Oil',
      'Mustard Oil',
      'Coriander(Leaves)',
      'Guar',
      'Cluster beans',
      'Green Peas',
      'Peas Wet',
      'Pegeon Pea(Arhar Fali)',
      'Sweet Corn ',
      'Baby Corn',
      'Potato',
      'Tomato',
      'Onion',
      'Bhindi(Ladies Finger)',
      'Brinjal',
      'Cabbage',
      'Cauliflower',
      'Green Chilli',
      'Wheat Flour',
      'Apple',
      'Banana',
    ];

    for (const raw of rejected) {
      const cls = classifyCommodity(raw);
      assert.equal(cls.included, false, `Expected "${raw}" to be excluded`);
      assert.match(cls.reason, /^Excluded:/);
      assert.equal(matchAllowedCommodity(raw), null);
    }

    const chholia = classifyCommodity('Gram Raw(Chholia)');
    assert.match(chholia.reason, /fresh green\/raw/i);
    const dal = classifyCommodity('Bengal Gram Dal (Chana Dal)');
    assert.match(dal.reason, /dal|split/i);
    const oil = classifyCommodity('Groundnut Oil');
    assert.match(oil.reason, /oil/i);
  });
});

describe('State normalization and Gujarat priority sorting', () => {
  it('normalizes Gujarat state casing, whitespace, and typo aliases', () => {
    assert.equal(normalizeStateName('Gujarat'), 'Gujarat');
    assert.equal(normalizeStateName('GUJARAT'), 'Gujarat');
    assert.equal(normalizeStateName('  gujarat  '), 'Gujarat');
    assert.equal(normalizeStateName('Gujrat'), 'Gujarat');
    assert.equal(isGujaratState('  GUJARAT '), true);
    assert.equal(isGujaratState('Tamil Nadu'), false);
  });

  it('orders Bhanvad > Devbhumi Dwarka > Saurashtra > Gujarat > Other states', () => {
    const rBhanvad = getGujaratPriorityRank({ state: 'Gujarat', district: 'Devbhumi Dwarka', market: 'Bhanvad APMC' });
    const rDwarka = getGujaratPriorityRank({ state: 'Gujarat', district: 'Devbhumi Dwarka', market: 'Khambhalia APMC' });
    const rRajkot = getGujaratPriorityRank({ state: 'Gujarat', district: 'Rajkot', market: 'Gondal APMC' });
    const rAhmedabad = getGujaratPriorityRank({ state: 'Gujarat', district: 'Ahmedabad', market: 'Mandal APMC' });
    const rOther = getGujaratPriorityRank({ state: 'Telangana', district: 'Nagarkurnool', market: 'Achampet APMC' });
    assert.ok(rBhanvad < rDwarka);
    assert.ok(rDwarka < rRajkot);
    assert.ok(rRajkot < rAhmedabad);
    assert.ok(rAhmedabad < rOther);
  });
});

describe('Pipeline deduplication, validation, and empty datasets', () => {
  it('handles malformed rows, missing prices, and duplicate records', () => {
    const baseRow = {
      state: 'Gujarat',
      district: 'Jamnagar',
      market: 'Jamnagar APMC',
      commodity: 'Groundnut',
      variety: 'Bold',
      grade: 'FAQ',
      arrival_date: '21/12/2026',
      min_price: '5800',
      max_price: '6500',
      modal_price: '6200',
    };
    const processed = processRawAgmarknetRows([
      null,
      { state: 'Gujarat', market: 'Jamnagar APMC' }, // missing commodity
      { ...baseRow, min_price: '', max_price: '', modal_price: '' }, // missing prices
      baseRow,
      { ...baseRow, state: '  GUJARAT  ' }, // duplicate after normalization
    ]);

    assert.equal(processed.rawCount, 5);
    assert.equal(processed.malformedCount, 2);
    assert.equal(processed.duplicateCount, 1);
    assert.equal(processed.approvedRecords.length, 1);
    assert.equal(processed.gujaratApprovedCount, 1);
    assert.equal(processed.approvedRecords[0].state, 'Gujarat');
    assert.ok(buildRecordIdentityKey(processed.approvedRecords[0]).includes('gujarat|jamnagar'));
  });

  it('handles an empty dataset safely', () => {
    const processed = processRawAgmarknetRows([]);
    const view = deriveFilteredView(processed.approvedRecords, {
      state: 'Gujarat',
      commodity: 'all',
      district: 'all',
      market: 'all',
      variety: 'all',
      grade: 'all',
      date: 'all',
    });
    assert.equal(processed.approvedRecords.length, 0);
    assert.equal(view.counts.allIndiaApproved, 0);
    assert.equal(view.counts.gujaratApproved, 0);
    assert.equal(view.options.commodities.length, 0);
  });
});

describe('100 All India + 15 Gujarat raw scenarios & dependent dropdowns', () => {
  it('populates Gujarat dropdowns and table when approved Gujarat records exist alongside 100 All India', () => {
    const rows: Record<string, unknown>[] = [];

    // 100 All-India approved records across other states (wait: 97 other + 3 Gujarat = 100 approved)
    for (let i = 0; i < 97; i += 1) {
      rows.push({
        state: i % 2 === 0 ? 'Telangana' : 'Tamil Nadu',
        district: `Dist-${i % 10}`,
        market: `Market-${i} APMC`,
        commodity: i % 3 === 0 ? 'Groundnut' : i % 3 === 1 ? 'Red gram/Arhar/Tur(whole)' : 'Wheat',
        variety: 'FAQ Variety',
        grade: 'FAQ',
        arrival_date: '21/12/2026',
        min_price: 5500,
        max_price: 6500,
        modal_price: 6000,
      });
    }

    // 15 raw Gujarat rows: 3 approved trading commodities + 12 excluded vegetables
    rows.push(
      {
        state: 'GUJARAT',
        district: 'Devbhumi Dwarka',
        market: 'Bhanvad APMC',
        commodity: 'Groundnut',
        variety: 'G-20',
        grade: 'FAQ',
        arrival_date: '21/12/2026',
        min_price: 6000,
        max_price: 6600,
        modal_price: 6350,
      },
      {
        state: '  gujarat ',
        district: 'Jamnagar',
        market: 'Jamnagar APMC',
        commodity: 'Bengal Gram(Gram)(Whole)',
        variety: 'Desi',
        grade: 'Grade A',
        arrival_date: '21/12/2026',
        min_price: 5600,
        max_price: 6100,
        modal_price: 5850,
      },
      {
        state: 'Gujarat',
        district: 'Ahmedabad',
        market: 'Mandal APMC',
        commodity: 'Cummin Seed(Jeera)',
        variety: 'GC-4',
        grade: 'Local',
        arrival_date: '20/12/2026',
        min_price: 22500,
        max_price: 24605,
        modal_price: 23500,
      }
    );
    for (let v = 0; v < 12; v += 1) {
      rows.push({
        state: 'Gujarat',
        district: 'Amreli',
        market: 'Damnagar APMC',
        commodity: v === 0 ? 'Gram Raw(Chholia)' : 'Tomato',
        variety: 'Local',
        grade: 'Local',
        arrival_date: '21/12/2026',
        min_price: 1500,
        max_price: 2500,
        modal_price: 2000,
      });
    }

    const processed = processRawAgmarknetRows(rows);
    assert.equal(processed.approvedRecords.length, 100);
    assert.equal(processed.gujaratRawCount, 15);
    assert.equal(processed.gujaratApprovedCount, 3);
    assert.equal(processed.gujaratRowDetails.length, 15);

    // Gujarat view
    const gjView = deriveFilteredView(
      processed.approvedRecords,
      {
        state: 'Gujarat',
        commodity: 'all',
        district: 'all',
        market: 'all',
        variety: 'all',
        grade: 'all',
        date: 'all',
      },
      processed.statesSummary
    );
    assert.equal(gjView.counts.allIndiaApproved, 100);
    assert.equal(gjView.counts.gujaratApproved, 3);
    assert.equal(gjView.counts.matchingFilters, 3);
    assert.deepEqual(gjView.options.commodities, [
      'Cumin / Jeera',
      'Gram / Chana (Whole)',
      'Groundnut / Peanuts',
    ]);
    assert.deepEqual(gjView.options.districts, ['Ahmedabad', 'Devbhumi Dwarka', 'Jamnagar']);
    assert.equal(gjView.filteredRecords[0].market, 'Bhanvad APMC');

    // Dependent filtering: select Jamnagar -> Market becomes Jamnagar APMC only, Date becomes 21/12/2026
    const sanitized = sanitizeDependentFilters(processed.approvedRecords, {
      state: 'Gujarat',
      commodity: 'all',
      district: 'Jamnagar',
      market: 'Mandal APMC', // invalid under Jamnagar -> must reset
      variety: 'G-20', // invalid under Jamnagar -> must reset
      grade: 'Grade A', // valid under Jamnagar -> must stay
      date: '20/12/2026', // invalid under Jamnagar -> must reset
    });
    assert.equal(sanitized.district, 'Jamnagar');
    assert.equal(sanitized.market, 'all');
    assert.equal(sanitized.variety, 'all');
    assert.equal(sanitized.grade, 'Grade A');
    assert.equal(sanitized.date, 'all');
  });

  it('reports accurate zero Gujarat approved when all 15 Gujarat rows are vegetables/chholia while keeping 100 All India', () => {
    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < 100; i += 1) {
      rows.push({
        state: 'Telangana',
        district: 'Nagarkurnool',
        market: `APMC-${i}`,
        commodity: 'Groundnut',
        variety: 'FAQ',
        grade: 'FAQ',
        arrival_date: '21/12/2026',
        min_price: 5500,
        max_price: 6500,
        modal_price: 6000,
      });
    }
    for (let j = 0; j < 15; j += 1) {
      rows.push({
        state: 'Gujarat',
        district: j < 11 ? 'Amreli' : 'Gandhinagar',
        market: j < 11 ? 'Damnagar APMC' : 'Mansa(Manas Veg Yard) APMC',
        commodity: j === 14 ? 'Gram Raw(Chholia)' : 'Brinjal',
        variety: 'Local',
        grade: 'Local',
        arrival_date: '21/12/2026',
        min_price: 2000,
        max_price: 4000,
        modal_price: 3000,
      });
    }

    const processed = processRawAgmarknetRows(rows);
    const gjView = deriveFilteredView(
      processed.approvedRecords,
      {
        state: 'Gujarat',
        commodity: 'all',
        district: 'all',
        market: 'all',
        variety: 'all',
        grade: 'all',
        date: 'all',
      },
      processed.statesSummary
    );
    assert.equal(gjView.counts.allIndiaApproved, 100);
    assert.equal(gjView.counts.gujaratApproved, 0);
    assert.equal(gjView.counts.matchingFilters, 0);
    assert.equal(processed.gujaratRawCount, 15);
    assert.equal(processed.gujaratRowDetails.length, 15);
    assert.ok(processed.gujaratRowDetails.every((r) => !r.included));

    const chholiaRow = processed.gujaratRowDetails.find(
      (r) => r.originalCommodity === 'Gram Raw(Chholia)'
    );
    assert.ok(chholiaRow);
    assert.match(chholiaRow.reason, /fresh green\/raw/i);
  });
});

describe('Price conversion and source separation labels', () => {
  it('converts modal price per quintal to per kg accurately', () => {
    assert.equal(ratePerKgFromQuintal(6350), 63.5);
    assert.equal(ratePerKgFromQuintal(23500), 235);
    assert.equal(ratePerKgFromQuintal(0), 0);
  });

  it('keeps Government, Admin Entered, and Sample labels strictly distinct', () => {
    assert.equal(formatSourceLabel('api_feed'), 'Government Mandi (Agmarknet)');
    assert.equal(formatSourceLabel('manual_entry'), 'Admin Entered');
    assert.equal(formatSourceLabel('demo_sample'), 'Sample / Demo Reference');
  });
});

describe('35985678 Variety-wise schema, DD/MM/YYYY parsing, and latest-per-market selection', () => {
  it('parses capitalized Variety-wise API fields and string prices accurately', () => {
    const processed = processRawAgmarknetRows([
      {
        State: 'Gujarat',
        District: 'Devbhumi Dwarka',
        Market: 'Jam Khambalia APMC',
        Commodity: 'Groundnut',
        Variety: 'G-20',
        Grade: 'FAQ',
        Arrival_Date: '17/12/2026',
        Min_Price: '5800',
        Max_Price: '6300',
        Modal_Price: '6000',
      },
      {
        State: 'Gujarat',
        District: 'Amreli',
        Market: 'Amreli APMC',
        Commodity: 'Corriander seed',
        Variety: 'Other',
        Grade: 'FAQ',
        Arrival_Date: '19/12/2026',
        Min_Price: '6500',
        Max_Price: '7200',
        Modal_Price: '6900',
      },
      {
        State: 'Gujarat',
        District: 'Amreli',
        Market: 'Damnagar APMC',
        Commodity: 'Coriander(Leaves)',
        Variety: 'Coriander',
        Grade: 'Local',
        Arrival_Date: '19/12/2026',
        Min_Price: '3000',
        Max_Price: '3000',
        Modal_Price: '3000',
      },
    ]);

    assert.equal(processed.approvedRecords.length, 2);
    assert.equal(processed.gujaratApprovedCount, 2);
    assert.equal(processed.approvedRecords[0].modalPrice, 6000);
    assert.equal(processed.approvedRecords[1].commodity, 'Coriander Seed');
    assert.ok(
      processed.rejectedByReason.some((r) => r.commodities.includes('Coriander(Leaves)'))
    );
  });

  it('parses DD/MM/YYYY strictly as day/month/year and keeps latest report per series', () => {
    const d1 = parseDDMMYYYY('05/12/2026');
    const d2 = parseDDMMYYYY('12/05/2026');
    assert.ok(d1 && d2);
    assert.equal(d1.day, 5);
    assert.equal(d1.month, 12);
    assert.ok(d1.sortKey > d2.sortKey);

    const processed = processRawAgmarknetRows([
      {
        State: 'Gujarat',
        District: 'Jamnagar',
        Market: 'Jamnagar APMC',
        Commodity: 'Groundnut',
        Variety: 'Bold',
        Grade: 'FAQ',
        Arrival_Date: '18/12/2026',
        Min_Price: '7100',
        Max_Price: '7900',
        Modal_Price: '7850',
      },
      {
        State: 'Gujarat',
        District: 'Jamnagar',
        Market: 'Jamnagar APMC',
        Commodity: 'Groundnut',
        Variety: 'Bold',
        Grade: 'FAQ',
        Arrival_Date: '19/12/2026',
        Min_Price: '7200',
        Max_Price: '8000',
        Modal_Price: '7920',
      },
    ]);

    const latest = selectLatestPerCommodityMarket(processed.approvedRecords);
    assert.equal(latest.length, 1);
    assert.equal(latest[0].arrivalDate, '19/12/2026');
    assert.equal(latest[0].modalPrice, 7920);
  });

  it('produces per-option counts matching displayed records', () => {
    const processed = processRawAgmarknetRows([
      {
        State: 'Gujarat',
        District: 'Rajkot',
        Market: 'Jetpur(Dist.Rajkot) APMC',
        Commodity: 'Bengal Gram(Gram)(Whole)',
        Variety: 'Desi',
        Grade: 'FAQ',
        Arrival_Date: '19/12/2026',
        Min_Price: '6500',
        Max_Price: '7100',
        Modal_Price: '6955',
      },
      {
        State: 'Gujarat',
        District: 'Rajkot',
        Market: 'Rajkot APMC',
        Commodity: 'Groundnut',
        Variety: 'Bold',
        Grade: 'FAQ',
        Arrival_Date: '19/12/2026',
        Min_Price: '6200',
        Max_Price: '6800',
        Modal_Price: '6500',
      },
    ]);
    const view = deriveFilteredView(processed.approvedRecords, {
      state: 'Gujarat',
      commodity: 'all',
      district: 'all',
      market: 'all',
      variety: 'all',
      grade: 'all',
      date: 'all',
    });
    assert.deepEqual(view.options.commodityCounts, [
      { value: 'Gram / Chana (Whole)', count: 1 },
      { value: 'Groundnut / Peanuts', count: 1 },
    ]);
    assert.deepEqual(view.options.districtCounts, [{ value: 'Rajkot', count: 2 }]);
  });
});
