export type UserRole = 'farmer' | 'mill_owner' | 'buyer' | 'staff' | 'admin';

export type CustomerRole = 'farmer' | 'mill_owner' | 'buyer';

export type QuantityUnit = 'kg' | 'quintal' | 'metric_ton';

export type RateSourceType = 'demo_sample' | 'manual_entry' | 'api_feed';

export type CommodityCategory = 'gram' | 'cumin' | 'groundnut' | 'pulses' | 'other';

export type ProductAvailability = 'in_stock' | 'seasonal' | 'limited' | 'on_request';

export type InquiryType = 'farmer_sell' | 'mill_bulk' | 'buyer_quote';

export type InquiryStatus =
  | 'pending'
  | 'reviewing'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'completed'
  | 'cancelled';

export type VisitStatus =
  | 'pending'
  | 'confirmed'
  | 'assigned'
  | 'completed'
  | 'cancelled'
  | 'requested'
  | 'scheduled'
  | 'inspected'
  | 'rejected';

export type VisitEmailStatus = 'pending' | 'sent' | 'failed' | 'unconfigured';

export type QuotationStatus = 'sent' | 'accepted' | 'rejected' | 'expired';

export type OrderStatus =
  | 'confirmed'
  | 'pickup_scheduled'
  | 'weighed'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'partial' | 'paid';

export type PageRoute =
  | 'home'
  | 'products'
  | 'live-market'
  | 'sell'
  | 'visit'
  | 'intelligence'
  | 'about'
  | 'contact'
  | 'portal'
  | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  fullName?: string;
  phone?: string;
  mobile?: string;
  role: UserRole;
  village?: string;
  district?: string;
  address?: string;
  companyName?: string;
  gstNumber?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffMember {
  uid: string;
  email: string;
  name: string;
  designation?: string;
  phone?: string;
  permissions?: string[];
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  gujaratiName?: string;
  category: CommodityCategory;
  variety: string;
  grade: string;
  qualityDetails?: string;
  availability: ProductAvailability;
  indicativeRatePerQuintal: number;
  rateSource?: RateSourceType;
  minBulkQuintals?: number;
  moistureSpec?: string;
  origin?: string;
  imageUrl?: string;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketRate {
  id: string;
  commodity: string;
  officialCommodity?: string;
  commodityCategory?: CommodityCategory;
  variety?: string;
  grade?: string;
  market: string;
  district: string;
  state: string;
  minRate: number;
  maxRate: number;
  modalRate: number;
  previousRate?: number;
  arrivalTonnes?: number;
  arrivalDate?: string;
  sourceType: RateSourceType;
  sourceName: string;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InquiryItem {
  commodity: string;
  variety: string;
  grade: string;
  quantity: number;
  unit: QuantityUnit;
  quantityInQuintals: number;
  pricingMode: 'auto_market' | 'manual';
  ratePerQuintal: number;
  rateSource: string;
  estimatedValue: number;
}

export interface Inquiry {
  id: string;
  ownerId: string;
  inquiryType: InquiryType;
  status: InquiryStatus;
  contactName: string;
  phone: string;
  companyName?: string;
  gstNumber?: string;
  village?: string;
  district?: string;
  address?: string;
  items: InquiryItem[];
  totalEstimatedValue: number;
  harvestDate?: string;
  preferredDate?: string;
  packagingDetails?: string;
  notes?: string;
  assignedStaffId?: string;
  adminNotes?: string;
  photoNames?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VisitRequest {
  id: string;
  ownerId: string;
  sellerCategory: 'farmer' | 'mill_owner';
  sellerName: string;
  phone: string;
  email?: string;
  village?: string;
  district?: string;
  address?: string;
  mapsUrl?: string;
  commoditiesSummary: string;
  quantity?: number;
  unit?: QuantityUnit;
  productDetails?: string;
  estimatedTotalQuintals: number;
  preferredDate?: string;
  preferredTime?: string;
  instructions?: string;
  status: VisitStatus;
  scheduledDate?: string;
  assignedStaffId?: string;
  adminNotes?: string;
  inspectionNotes?: string;
  actualWeightQuintals?: number;
  qualityGrade?: string;
  finalNegotiatedPrice?: number;
  emailStatus?: VisitEmailStatus;
  emailSentAt?: string;
  emailError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Quotation {
  id: string;
  inquiryId?: string;
  customerId: string;
  customerName?: string;
  quoteType: 'purchase' | 'sale';
  commoditySummary: string;
  quantityQuintals: number;
  ratePerQuintal: number;
  totalAmount: number;
  validUntil?: string;
  terms?: string;
  status: QuotationStatus;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  quotationId?: string;
  customerId: string;
  customerName?: string;
  orderType: 'purchase' | 'sale';
  commoditySummary: string;
  finalQuantityQuintals: number;
  finalRatePerQuintal: number;
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  notes?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  category: 'inquiry' | 'visit' | 'quotation' | 'order' | 'price_alert' | 'system';
  read: boolean;
  createdAt?: unknown;
}

export interface PriceAlert {
  id: string;
  ownerId: string;
  commodity: string;
  market?: string;
  targetRatePerQuintal: number;
  direction: 'above' | 'below';
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteSettings {
  id: string;
  headline: string;
  subheadline: string;
  announcementBanner?: string;
  businessHours?: string;
  updatedAt?: unknown;
}
