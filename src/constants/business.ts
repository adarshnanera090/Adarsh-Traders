export const BUSINESS = {
  name: 'Adarsh Traders',
  gujaratiName: 'આદર્શ ટ્રેડર્સ',
  slogan: 'EVERY SEED WILL BE AVAILABLE.',
  tagline: 'Your Trusted Partner in Agricultural Commodity Trading.',
  businessType: 'Agricultural Commodity Wholesale Trading',
  commoditiesLine: 'Traders Of Gram, Cumin, Groundnut, Pulses',
  locationShort: 'Jam Rozivada, Ta. Bhanvad, Di. Devbhumi Dwarka',
  locationFull: 'Jam Rozivada, Taluka Bhanvad, District Devbhumi Dwarka, Gujarat, India',
  adminEmail: 'adarshdn94@gmail.com',
  contacts: [
    {
      name: 'Jeevabhai Sagar',
      phone: '9979022640',
      displayPhone: '+91 99790 22640',
      waNumber: '919979022640',
    },
    {
      name: 'Dineshbhai Sagar',
      phone: '9979291892',
      displayPhone: '+91 99792 91892',
      waNumber: '919979291892',
    },
  ],
  mapsSearchUrl:
    'https://www.google.com/maps/search/?api=1&query=Jam+Rozivada+Bhanvad+Devbhumi+Dwarka+Gujarat+India',
  assets: {
    logo: '/assets/aistudio/WhatsApp_Image_2026-12-20_at_7.46.48_PM_454ea764.jpeg',
    businessCard: '/assets/aistudio/WhatsApp_Image_2026-12-20_at_7.46.48_PM__1__dd30f0a4.jpeg',
    heroHarvest: '/src/assets/images/hero_saurashtra_harvest_1797776638963.jpg',
    chana: '/src/assets/images/commodity_chana_1797776636851.jpg',
    cumin: '/src/assets/images/commodity_cumin_1797776637903.jpg',
    groundnut: '/src/assets/images/commodity_groundnut_1797776638860.jpg',
    pulses: '/src/assets/images/commodity_pulses_1797776638608.jpg',
    optionalIntroVideo: '/videos/adarsh-intro.mp4',
  },
} as const;

export function buildWhatsAppUrl(phoneWithCountryCode: string, message: string): string {
  return `https://wa.me/${phoneWithCountryCode}?text=${encodeURIComponent(message)}`;
}

export function buildTelUrl(phone: string): string {
  return `tel:+91${phone}`;
}

export const COMMODITY_OPTIONS = [
  { value: 'Gram / Chana', label: 'Gram / Chana (Chickpeas)', category: 'gram' as const },
  { value: 'Cumin / Jeera', label: 'Cumin / Jeera', category: 'cumin' as const },
  { value: 'Groundnut / Peanuts', label: 'Groundnut / Peanuts', category: 'groundnut' as const },
  { value: 'Green Moong', label: 'Green Moong (Pulses)', category: 'pulses' as const },
  { value: 'Toor Dal / Pigeon Pea', label: 'Toor Dal / Pigeon Pea', category: 'pulses' as const },
  { value: 'Urad / Black Gram', label: 'Urad / Black Gram', category: 'pulses' as const },
  { value: 'Masoor / Red Lentil', label: 'Masoor / Red Lentil', category: 'pulses' as const },
  { value: 'Sesame / Til', label: 'Sesame / Til (Oilseed)', category: 'other' as const },
  { value: 'Coriander / Dhaniya', label: 'Coriander / Dhaniya', category: 'other' as const },
  { value: 'Wheat / Other Seed', label: 'Wheat / Other Seed', category: 'other' as const },
] as const;

export const QUANTITY_UNITS = [
  { value: 'kg', label: 'Kilogram (Kg)' },
  { value: 'quintal', label: 'Quintal (100 Kg)' },
  { value: 'metric_ton', label: 'Metric Ton (1000 Kg / 10 Qtl)' },
] as const;

export const QUALITY_GRADES = [
  'FAQ (Fair Average Quality)',
  'Bold / Export Grade',
  'Machine Clean Grade A',
  'Sortex Clean Premium',
  'Unprocessed Farm Lot',
  'Standard Commercial',
] as const;
