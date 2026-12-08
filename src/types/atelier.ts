export type MeasurementUnit = 'in' | 'cm';

export type GarmentCategory =
  | 'Kurti/Suit'
  | 'Blouse'
  | 'Lehenga'
  | 'Dress'
  | 'Trousers'
  | 'Custom';

export type FitPreference = 'Tailored Slim' | 'Regular Comfort' | 'Relaxed Flow';

export type OrderStatus =
  | 'Order Submitted'
  | 'Accepted & Quoted'
  | 'Cutting & Stitching'
  | 'Quality Check'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Declined';

export type PaymentPlan = 'unpaid' | 'deposit' | 'full';

export type PaymentStatus = 'Unpaid' | 'Deposit Paid' | 'Paid in Full';

export type UserRole = 'customer' | 'tailor';

export type CustomerTab = 'tailors' | 'new-order' | 'my-orders' | 'measurements' | 'profile';

export type TailorFilter = 'all' | 'incoming' | 'due-soon' | 'in-stitching' | 'ready-for-delivery' | 'delivered';

export interface TailorSampleProduct {
  id: string;
  title: string;
  category: GarmentCategory;
  price: number;
  imageUrl: string;
  notes?: string;
}

export interface TailorReview {
  id: string;
  tailorId: string;
  customerId: string;
  customerName: string;
  garmentType: GarmentCategory;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface TailorBoutique {
  id: string;
  ownerId: string;
  boutiqueName: string;
  masterTailorName: string;
  city: string;
  locality: string;
  experienceYears: number;
  turnaroundDays: number;
  startingPrice: number;
  bio: string;
  specialties: GarmentCategory[];
  sampleProducts: TailorSampleProduct[];
  reviews: TailorReview[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface BodyMeasurements {
  bust: number;
  waist: number;
  hip: number;
  shoulderWidth: number;
  sleeveLength: number;
  armhole: number;
  neckDepthFront: number;
  neckDepthBack: number;
  garmentLength: number;
}

export interface MeasurementProfile extends BodyMeasurements {
  id: string;
  userId: string;
  label: string;
  unit: MeasurementUnit;
  notes?: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  defaultAddress?: string;
  preferredUnit: MeasurementUnit;
}

export interface OrderAttachment {
  id: string;
  orderId: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  dataUrl: string;
}

export interface TailoringOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  tailorId?: string;
  tailorName?: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  garmentCategory: GarmentCategory;
  customInstructions: string;
  neckStyle: string;
  sleeveStyle: string;
  liningPreference: string;
  fabricType: string;
  fitPreference: FitPreference;
  photoUrls: string[];
  attachmentCount: number;
  uploadedPhotos?: OrderAttachment[];
  measurementUnit: MeasurementUnit;
  measurements: BodyMeasurements;
  preferredDeliveryDate: string;
  estimatedCompletionDate?: string;
  quotedPrice?: number;
  quoteConfirmed: boolean;
  paymentPlan: PaymentPlan;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  depositAmount?: number;
  paymentReceiptId?: string;
  tailorNotes?: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface OrderChatMessage {
  id: string;
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  photoUrl?: string;
  photoDataUrl?: string;
  createdAt: string;
}

export const ORDER_STEPS: OrderStatus[] = [
  'Order Submitted',
  'Accepted & Quoted',
  'Cutting & Stitching',
  'Quality Check',
  'Out for Delivery',
  'Delivered',
];

export const GARMENT_CATEGORIES: GarmentCategory[] = [
  'Kurti/Suit',
  'Blouse',
  'Lehenga',
  'Dress',
  'Trousers',
  'Custom',
];

export const FIT_PREFERENCES: FitPreference[] = [
  'Tailored Slim',
  'Regular Comfort',
  'Relaxed Flow',
];

export const BASE_ESTIMATE_BY_CATEGORY: Record<GarmentCategory, number> = {
  'Kurti/Suit': 650,
  Blouse: 850,
  Lehenga: 2400,
  Dress: 1100,
  Trousers: 550,
  Custom: 1200,
};

export function formatINR(amount: number): string {
  const hasFraction = Math.abs(amount - Math.round(amount)) > 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(amount);
}

