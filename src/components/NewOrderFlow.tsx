import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CreditCard,
  ImagePlus,
  Ruler,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import { ATELIER_ASSETS, CURATED_REFERENCE_GALLERY } from '../data/sampleData';
import { compressImageToDataUrl, convertMeasurementValue } from '../lib/media';
import {
  BASE_ESTIMATE_BY_CATEGORY,
  FIT_PREFERENCES,
  formatINR,
  GARMENT_CATEGORIES,
  type BodyMeasurements,
  type FitPreference,
  type GarmentCategory,
  type MeasurementProfile,
  type MeasurementUnit,
  type OrderAttachment,
  type TailorBoutique,
  type TailorSampleProduct,
  type UserProfile,
} from '../types/atelier';
import {
  MeasurementGuideDiagram,
  type MeasurementFieldKey,
} from './MeasurementGuideDiagram';
import { ResilientImage } from './ResilientImage';
import { getTailorRatingStats } from './TailorsDirectoryView';

export interface NewOrderDraftPayload {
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
  uploadedPhotos: Array<{ fileName: string; mimeType: 'image/jpeg'; dataUrl: string }>;
  measurementUnit: MeasurementUnit;
  measurements: BodyMeasurements;
  preferredDeliveryDate: string;
  saveMeasurementProfile: boolean;
  measurementProfileLabel: string;
  checkoutPaymentChoice: 'quote-first' | 'deposit' | 'full';
  estimatedAmount: number;
}

interface NewOrderFlowProps {
  tailors: TailorBoutique[];
  selectedTailor?: TailorBoutique | null;
  preselectedSample?: TailorSampleProduct | null;
  onChangeSelectedTailor: (tailor: TailorBoutique) => void;
  savedProfiles: MeasurementProfile[];
  userProfile: UserProfile;
  preselectedProfile?: MeasurementProfile | null;
  onSubmitOrder: (payload: NewOrderDraftPayload) => Promise<void>;
  onZoomImage: (src: string, caption: string) => void;
}

const DEFAULT_MEASUREMENTS_IN: BodyMeasurements = {
  bust: 35.5,
  waist: 29.0,
  hip: 38.5,
  shoulderWidth: 14.5,
  sleeveLength: 17.0,
  armhole: 16.0,
  neckDepthFront: 7.0,
  neckDepthBack: 4.5,
  garmentLength: 44.0,
};

const MEASUREMENT_FIELDS: Array<{ key: MeasurementFieldKey; label: string; min: number; max: number }> = [
  { key: 'bust', label: 'Bust', min: 10, max: 200 },
  { key: 'waist', label: 'Waist', min: 10, max: 200 },
  { key: 'hip', label: 'Hip', min: 10, max: 200 },
  { key: 'shoulderWidth', label: 'Shoulder Width', min: 5, max: 100 },
  { key: 'sleeveLength', label: 'Sleeve Length', min: 1, max: 120 },
  { key: 'armhole', label: 'Armhole', min: 5, max: 80 },
  { key: 'neckDepthFront', label: 'Neck Depth (Front)', min: 1, max: 60 },
  { key: 'neckDepthBack', label: 'Neck Depth (Back)', min: 1, max: 60 },
  { key: 'garmentLength', label: 'Full Garment Length', min: 10, max: 220 },
];

function defaultDeliveryDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 10);
  return d.toISOString().slice(0, 10);
}

export function NewOrderFlow({
  tailors,
  selectedTailor,
  preselectedSample,
  onChangeSelectedTailor,
  savedProfiles,
  userProfile,
  preselectedProfile,
  onSubmitOrder,
  onZoomImage,
}: NewOrderFlowProps) {
  const publishedTailors = tailors.filter((t) => t.isPublished);
  const activeTailor = selectedTailor || publishedTailors[0] || null;
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Design & Garment
  const [garmentCategory, setGarmentCategory] = useState<GarmentCategory>('Kurti/Suit');
  const [selectedGalleryUrls, setSelectedGalleryUrls] = useState<string[]>([ATELIER_ASSETS.kurti]);
  const [uploadedPhotos, setUploadedPhotos] = useState<
    Array<{ id: string; fileName: string; mimeType: 'image/jpeg'; dataUrl: string }>
  >([]);
  const [neckStyle, setNeckStyle] = useState('Mandarin Split-V');
  const [sleeveStyle, setSleeveStyle] = useState('Three-Quarter');
  const [liningPreference, setLiningPreference] = useState('Pure Cotton Mulmul');
  const [fabricType, setFabricType] = useState('Chanderi Silk');
  const [fitPreference, setFitPreference] = useState<FitPreference>('Regular Comfort');
  const [customInstructions, setCustomInstructions] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Step 2: Guided Measurements
  const [unit, setUnit] = useState<MeasurementUnit>(userProfile.preferredUnit || 'in');
  const [measurements, setMeasurements] = useState<BodyMeasurements>(() => {
    const base = preselectedProfile || savedProfiles.find((p) => p.isDefault) || savedProfiles[0];
    if (base) {
      return {
        bust: base.bust,
        waist: base.waist,
        hip: base.hip,
        shoulderWidth: base.shoulderWidth,
        sleeveLength: base.sleeveLength,
        armhole: base.armhole,
        neckDepthFront: base.neckDepthFront,
        neckDepthBack: base.neckDepthBack,
        garmentLength: base.garmentLength,
      };
    }
    return DEFAULT_MEASUREMENTS_IN;
  });
  const [activeField, setActiveField] = useState<MeasurementFieldKey>('bust');
  const [saveProfileChecked, setSaveProfileChecked] = useState(false);
  const [profileLabel, setProfileLabel] = useState('My Custom Fit');

  // Step 3: Delivery & Checkout
  const [customerName, setCustomerName] = useState(userProfile.displayName || 'Ananya Verma');
  const [customerPhone, setCustomerPhone] = useState(userProfile.phone || '+91 98450 23140');
  const [deliveryAddress, setDeliveryAddress] = useState(
    userProfile.defaultAddress ||
      'Flat 402, Palm Grove Residency, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038'
  );
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState(defaultDeliveryDate());
  const [checkoutPaymentChoice, setCheckoutPaymentChoice] = useState<
    'quote-first' | 'deposit' | 'full'
  >('quote-first');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preselectedProfile) {
      setUnit(preselectedProfile.unit);
      setMeasurements({
        bust: preselectedProfile.bust,
        waist: preselectedProfile.waist,
        hip: preselectedProfile.hip,
        shoulderWidth: preselectedProfile.shoulderWidth,
        sleeveLength: preselectedProfile.sleeveLength,
        armhole: preselectedProfile.armhole,
        neckDepthFront: preselectedProfile.neckDepthFront,
        neckDepthBack: preselectedProfile.neckDepthBack,
        garmentLength: preselectedProfile.garmentLength,
      });
    }
  }, [preselectedProfile]);

  useEffect(() => {
    if (preselectedSample) {
      setGarmentCategory(preselectedSample.category);
      if (preselectedSample.imageUrl.startsWith('data:')) {
        setUploadedPhotos([
          {
            id: `sample_${preselectedSample.id}`,
            fileName: `${preselectedSample.title.slice(0, 40)}.jpg`,
            mimeType: 'image/jpeg',
            dataUrl: preselectedSample.imageUrl,
          },
        ]);
        setSelectedGalleryUrls([]);
      } else {
        setSelectedGalleryUrls([preselectedSample.imageUrl]);
      }
      setCustomInstructions(
        `Styled after "${preselectedSample.title}"${preselectedSample.notes ? ` — ${preselectedSample.notes}` : ''}.`
      );
    }
  }, [preselectedSample]);

  useEffect(() => {
    if (userProfile.displayName) setCustomerName(userProfile.displayName);
    if (userProfile.phone) setCustomerPhone(userProfile.phone);
    if (userProfile.defaultAddress) setDeliveryAddress(userProfile.defaultAddress);
  }, [userProfile.displayName, userProfile.phone, userProfile.defaultAddress]);

  const totalPhotosCount = selectedGalleryUrls.length + uploadedPhotos.length;
  const estimatedPrice =
    preselectedSample && preselectedSample.category === garmentCategory
      ? preselectedSample.price
      : BASE_ESTIMATE_BY_CATEGORY[garmentCategory];
  const upfrontDeposit = Math.round(estimatedPrice * 0.4);

  function handleUnitToggle(nextUnit: MeasurementUnit) {
    if (nextUnit === unit) return;
    setMeasurements((prev) => ({
      bust: convertMeasurementValue(prev.bust, unit, nextUnit),
      waist: convertMeasurementValue(prev.waist, unit, nextUnit),
      hip: convertMeasurementValue(prev.hip, unit, nextUnit),
      shoulderWidth: convertMeasurementValue(prev.shoulderWidth, unit, nextUnit),
      sleeveLength: convertMeasurementValue(prev.sleeveLength, unit, nextUnit),
      armhole: convertMeasurementValue(prev.armhole, unit, nextUnit),
      neckDepthFront: convertMeasurementValue(prev.neckDepthFront, unit, nextUnit),
      neckDepthBack: convertMeasurementValue(prev.neckDepthBack, unit, nextUnit),
      garmentLength: convertMeasurementValue(prev.garmentLength, unit, nextUnit),
    }));
    setUnit(nextUnit);
  }

  function applySavedProfile(profile: MeasurementProfile) {
    setUnit(profile.unit);
    setMeasurements({
      bust: profile.bust,
      waist: profile.waist,
      hip: profile.hip,
      shoulderWidth: profile.shoulderWidth,
      sleeveLength: profile.sleeveLength,
      armhole: profile.armhole,
      neckDepthFront: profile.neckDepthFront,
      neckDepthBack: profile.neckDepthBack,
      garmentLength: profile.garmentLength,
    });
  }

  async function handleFilesPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setUploadError(null);
    if (files.length === 0) return;

    const remainingSlots = 3 - totalPhotosCount;
    if (remainingSlots <= 0) {
      setUploadError('Maximum 3 sample design photos allowed per order. Remove one to add another.');
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    const added: Array<{ id: string; fileName: string; mimeType: 'image/jpeg'; dataUrl: string }> = [];
    for (const file of toProcess) {
      try {
        const compressed = await compressImageToDataUrl(file, 600, 0.72);
        added.push({
          id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ...compressed,
        });
      } catch {
        setUploadError('One of the selected files could not be processed as an image.');
      }
    }
    if (added.length > 0) {
      setUploadedPhotos((prev) => [...prev, ...added]);
    }
  }

  function toggleGallerySample(url: string, category: GarmentCategory) {
    setUploadError(null);
    if (selectedGalleryUrls.includes(url)) {
      setSelectedGalleryUrls((prev) => prev.filter((u) => u !== url));
      return;
    }
    if (totalPhotosCount >= 3) {
      setUploadError('You can attach up to 3 reference photos. Remove one first.');
      return;
    }
    setSelectedGalleryUrls((prev) => [...prev, url]);
    setGarmentCategory(category);
  }

  function validateStep1(): boolean {
    setFormError(null);
    if (totalPhotosCount < 1) {
      setFormError('Please upload or choose at least 1 sample design photo (up to 3).');
      return false;
    }
    return true;
  }

  function validateStep2(): boolean {
    setFormError(null);
    for (const field of MEASUREMENT_FIELDS) {
      const val = Number(measurements[field.key]);
      if (!Number.isFinite(val) || val < field.min || val > field.max) {
        setFormError(`Please enter a valid ${field.label} between ${field.min} and ${field.max}.`);
        return false;
      }
    }
    if (saveProfileChecked && profileLabel.trim().length < 2) {
      setFormError('Enter a short label for your saved measurement profile.');
      return false;
    }
    return true;
  }

  async function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validateStep1() || !validateStep2()) return;
    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (customerPhone.trim().length < 6) {
      setFormError('Please enter a reachable phone number for delivery coordination.');
      return;
    }
    if (deliveryAddress.trim().length < 8) {
      setFormError('Please enter your complete delivery address.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitOrder({
        tailorId: activeTailor?.id,
        tailorName: activeTailor?.boutiqueName,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        garmentCategory,
        customInstructions:
          customInstructions.trim() ||
          `${garmentCategory} tailored in ${fabricType || 'customer fabric'} with ${neckStyle} neckline and ${sleeveStyle} sleeves.`,
        neckStyle: neckStyle.trim() || 'Standard',
        sleeveStyle: sleeveStyle.trim() || 'Standard',
        liningPreference: liningPreference.trim() || 'Cotton Mulmul',
        fabricType: fabricType.trim() || 'Silk Blend',
        fitPreference,
        photoUrls: selectedGalleryUrls,
        uploadedPhotos: uploadedPhotos.map(({ fileName, mimeType, dataUrl }) => ({
          fileName,
          mimeType,
          dataUrl,
        })),
        measurementUnit: unit,
        measurements,
        preferredDeliveryDate,
        saveMeasurementProfile: saveProfileChecked,
        measurementProfileLabel: profileLabel.trim() || 'My Saved Fit',
        checkoutPaymentChoice,
        estimatedAmount: estimatedPrice,
      });
    } catch {
      setFormError('Unable to submit order. Please review your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const combinedPreviews: Array<{ key: string; src: string; label: string; isUpload: boolean }> = [
    ...selectedGalleryUrls.map((url, idx) => ({
      key: `gal-${url}`,
      src: url,
      label: `Reference ${idx + 1}`,
      isUpload: false,
    })),
    ...uploadedPhotos.map((p: OrderAttachment | { id: string; fileName: string; dataUrl: string }) => ({
      key: p.id,
      src: p.dataUrl,
      label: p.fileName,
      isUpload: true,
    })),
  ];

  return (
    <div className="space-y-8">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-[#E7E2D8] rounded-2xl overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#7C2D3B] mb-2">
              Indian Bespoke Women&apos;s Tailoring · Doorstep Pickup &amp; Delivery
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1C19] leading-[1.12] tracking-tight max-w-xl"
              style={{ textWrap: 'balance' }}
            >
              Commission a custom garment stitched to your exact measurements
            </h1>
            <p className="text-sm text-[#6B635B] mt-3 max-w-lg leading-relaxed">
              From designer saree blouses and chanderi kurtis to bridal lehengas—share 1 to 3 design photos, confirm your guided measurements, and chat directly with your master tailor.
            </p>
          </div>

          {/* Interactive 3-Step Stepper */}
          <div className="mt-6 pt-5 border-t border-[#E7E2D8] grid grid-cols-3 gap-2">
            {[
              { id: 1 as const, label: '01. Design & Fabric' },
              { id: 2 as const, label: '02. Measurements' },
              { id: 3 as const, label: '03. Delivery & Pay' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id === 1 || (s.id === 2 && validateStep1()) || (s.id === 3 && validateStep1() && validateStep2())) {
                    setStep(s.id);
                  }
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-left text-xs font-medium transition-colors cursor-pointer truncate ${
                  step === s.id
                    ? 'bg-[#7C2D3B] text-white'
                    : step > s.id
                      ? 'bg-[#F3EFE8] text-[#1F1C19]'
                      : 'bg-[#FAF9F6] text-[#6B635B] hover:text-[#1F1C19]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[200px] lg:min-h-full relative">
          <ResilientImage
            src={ATELIER_ASSETS.hero}
            alt="Ragini Boutique sunlit tailoring table with raw silk, brass shears, and measuring tape"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {formError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {formError}
        </div>
      )}

      {/* ── STEP 1: DESIGN & CATEGORY ─────────────────────────────────────── */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6 bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-7">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F1C19]">
                Choose Tailor, Category &amp; Design References
              </h2>
              <p className="text-xs text-[#6B635B] mt-1">
                Pick your preferred boutique tailor, select your silhouette, and attach 1 to 3 reference photos.
              </p>
            </div>

            {/* Choose Your Tailor / Boutique */}
            {publishedTailors.length > 0 && (
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <label className="text-xs font-medium text-[#1F1C19] inline-flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#7C2D3B]" />
                    Select Tailor / Boutique
                  </label>
                  <span className="text-xs text-[#6B635B]">
                    {publishedTailors.length} verified boutiques
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {publishedTailors.map((tailor) => {
                    const isPicked = activeTailor?.id === tailor.id;
                    const rating = getTailorRatingStats(tailor);
                    return (
                      <button
                        key={tailor.id}
                        type="button"
                        onClick={() => onChangeSelectedTailor(tailor)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isPicked
                            ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                            : 'border-[#E7E2D8] bg-[#FAF9F6] hover:border-[#C9BFB1]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-[#1F1C19] truncate">
                            {tailor.boutiqueName}
                          </p>
                          <span className="inline-flex items-center gap-0.5 text-xs font-mono font-semibold tabular-nums text-[#A6834B] shrink-0">
                            <Star className="w-3 h-3 fill-[#A6834B] text-[#A6834B]" />
                            {rating.count > 0 ? rating.avg.toFixed(1) : 'New'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B635B] mt-0.5 truncate">
                          {tailor.locality}, {tailor.city} · From {formatINR(tailor.startingPrice)} ·{' '}
                          {tailor.turnaroundDays}d
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Garment Category Grid */}
            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-2">
                Garment Category
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {GARMENT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGarmentCategory(cat)}
                    className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      garmentCategory === cat
                        ? 'border-[#7C2D3B] bg-[#7C2D3B]/5 text-[#7C2D3B] font-semibold'
                        : 'border-[#E7E2D8] bg-[#FAF9F6] text-[#1F1C19] hover:border-[#C9BFB1]'
                    }`}
                  >
                    <div className="text-sm whitespace-nowrap truncate">{cat}</div>
                    <div className="text-[11px] font-mono tabular-nums text-[#6B635B] mt-0.5">
                      From {formatINR(BASE_ESTIMATE_BY_CATEGORY[cat])}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Photo Upload Controls (Gallery + Camera) */}
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <label className="text-xs font-medium text-[#1F1C19]">
                  Sample Design Photos ({totalPhotosCount} / 3)
                </label>
                <span className="text-xs text-[#6B635B]">Front, back, or neckline detail</span>
              </div>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handleFilesPicked(e)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleFilesPicked(e)}
                className="hidden"
              />

              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  type="button"
                  disabled={totalPhotosCount >= 3}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl border border-dashed border-[#C9BFB1] bg-[#FAF9F6] hover:border-[#7C2D3B] text-sm font-medium text-[#1F1C19] flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-[#7C2D3B]" />
                  <span className="whitespace-nowrap">Upload Gallery</span>
                </button>
                <button
                  type="button"
                  disabled={totalPhotosCount >= 3}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl border border-dashed border-[#C9BFB1] bg-[#FAF9F6] hover:border-[#7C2D3B] text-sm font-medium text-[#1F1C19] flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#7C2D3B]" />
                  <span className="whitespace-nowrap">Take Photo</span>
                </button>
              </div>

              {uploadError && (
                <p className="text-xs text-red-700 mb-3">{uploadError}</p>
              )}

              {/* Selected Previews */}
              {combinedPreviews.length > 0 && (
                <div className="grid grid-cols-3 gap-3">
                  {combinedPreviews.map((item) => (
                    <div
                      key={item.key}
                      className="relative group rounded-xl overflow-hidden border border-[#E7E2D8] aspect-[4/3] bg-[#F3EFE8]"
                    >
                      <button
                        type="button"
                        onClick={() => onZoomImage(item.src, item.label)}
                        className="w-full h-full block cursor-pointer"
                      >
                        <ResilientImage src={item.src} alt={item.label} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label}`}
                        onClick={() => {
                          if (item.isUpload) {
                            setUploadedPhotos((prev) => prev.filter((p) => p.id !== item.key));
                          } else {
                            setSelectedGalleryUrls((prev) => prev.filter((u) => u !== item.src));
                          }
                        }}
                        className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-[#1F1C19]/80 text-white flex items-center justify-center hover:bg-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Styling Specifications */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E7E2D8]">
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Neck Style</label>
                <input
                  type="text"
                  maxLength={80}
                  value={neckStyle}
                  onChange={(e) => setNeckStyle(e.target.value)}
                  placeholder="e.g., Sweetheart, Boat, Mandarin V"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Sleeve Length / Style</label>
                <input
                  type="text"
                  maxLength={80}
                  value={sleeveStyle}
                  onChange={(e) => setSleeveStyle(e.target.value)}
                  placeholder="e.g., Elbow, 3/4 Cuffed, Sleeveless"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Lining / Astar Preference</label>
                <input
                  type="text"
                  maxLength={80}
                  value={liningPreference}
                  onChange={(e) => setLiningPreference(e.target.value)}
                  placeholder="e.g., Pure Cotton Mulmul, Shantoon, Unlined"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Fabric Type</label>
                <input
                  type="text"
                  maxLength={80}
                  value={fabricType}
                  onChange={(e) => setFabricType(e.target.value)}
                  placeholder="e.g., Chanderi Silk, Raw Silk, Linen"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
            </div>

            {/* Fit Preference */}
            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-2">Fit Preference</label>
              <div className="grid grid-cols-3 gap-2">
                {FIT_PREFERENCES.map((fit) => (
                  <button
                    key={fit}
                    type="button"
                    onClick={() => setFitPreference(fit)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      fitPreference === fit
                        ? 'border-[#7C2D3B] bg-[#7C2D3B] text-white'
                        : 'border-[#E7E2D8] bg-[#FAF9F6] text-[#1F1C19] hover:border-[#C9BFB1]'
                    }`}
                  >
                    {fit}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Instructions */}
            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                Custom Tailoring Notes
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="Describe piping, potli buttons, side zip placement, padding, slit height, or embroidery margins..."
                className="w-full p-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm leading-relaxed focus:outline-none focus:border-[#7C2D3B]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer"
              >
                Continue to Measurements
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Column: Boutique Reference Inspiration Picker */}
          <aside className="lg:col-span-5 bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#1F1C19]">
                Atelier Inspiration Archive
              </h3>
              <p className="text-xs text-[#6B635B] mt-1">
                Tap any house silhouette below to attach it directly as a reference photo for your order.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {CURATED_REFERENCE_GALLERY.map((sample) => {
                const selected = selectedGalleryUrls.includes(sample.url);
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => toggleGallerySample(sample.url, sample.category)}
                    className={`w-full text-left rounded-xl border overflow-hidden transition-all cursor-pointer flex items-stretch ${
                      selected
                        ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                        : 'border-[#E7E2D8] hover:border-[#C9BFB1] bg-[#FAF9F6]/60'
                    }`}
                  >
                    <div className="w-28 shrink-0 aspect-[4/3] bg-[#F3EFE8]">
                      <ResilientImage src={sample.url} alt={sample.label} />
                    </div>
                    <div className="p-3.5 flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7C2D3B]">{sample.category}</span>
                          {selected && <Check className="w-4 h-4 text-[#7C2D3B] shrink-0" />}
                        </div>
                        <p className="text-sm font-semibold text-[#1F1C19] mt-0.5 truncate">{sample.label}</p>
                      </div>
                      <p className="text-xs text-[#6B635B] line-clamp-2 mt-1">{sample.details}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* ── STEP 2: GUIDED MEASUREMENTS ───────────────────────────────────── */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F1C19]">
                  Guided Body Measurements
                </h2>
                <p className="text-xs text-[#6B635B] mt-1">
                  Tap any field to highlight the exact tape placement on the tailor&apos;s form.
                </p>
              </div>

              {/* Inches / Centimeters Toggle */}
              <div className="flex items-center p-1 bg-[#F3EFE8] rounded-xl">
                {(['in', 'cm'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => handleUnitToggle(u)}
                    className={`min-h-[40px] px-3.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      unit === u
                        ? 'bg-white text-[#1F1C19] shadow-xs'
                        : 'text-[#6B635B] hover:text-[#1F1C19]'
                    }`}
                  >
                    {u === 'in' ? 'Inches (in)' : 'Centimeters (cm)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Load Saved Measurement Profile */}
            {savedProfiles.length > 0 && (
              <div className="bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1F1C19] mb-2.5">
                  <Ruler className="w-3.5 h-3.5 text-[#7C2D3B]" />
                  <span>Quick-fill from Saved Measurements</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {savedProfiles.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => applySavedProfile(prof)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#E7E2D8] bg-white hover:border-[#7C2D3B] text-xs font-medium text-[#1F1C19] transition-colors cursor-pointer"
                    >
                      {prof.label} · {prof.bust}/{prof.waist}/{prof.hip} {prof.unit}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 9 Measurement Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {MEASUREMENT_FIELDS.map((field) => {
                const isFocused = activeField === field.key;
                return (
                  <div
                    key={field.key}
                    onClick={() => setActiveField(field.key)}
                    className={`rounded-xl p-3 border transition-colors ${
                      isFocused
                        ? 'border-[#7C2D3B] bg-[#7C2D3B]/[0.03]'
                        : 'border-[#E7E2D8] bg-[#FAF9F6]'
                    }`}
                  >
                    <label
                      htmlFor={`measure-${field.key}`}
                      className="block text-xs font-medium text-[#1F1C19] mb-1.5"
                    >
                      {field.label}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id={`measure-${field.key}`}
                        type="number"
                        step="0.1"
                        min={field.min}
                        max={field.max}
                        value={measurements[field.key]}
                        onFocus={() => setActiveField(field.key)}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setMeasurements((prev) => ({
                            ...prev,
                            [field.key]: Number.isFinite(val) ? val : 0,
                          }));
                        }}
                        className="w-full h-10 pl-3 pr-9 rounded-lg border border-[#E7E2D8] bg-white font-mono text-sm tabular-nums text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                      />
                      <span className="absolute right-3 text-xs font-mono text-[#6B635B]">{unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Save My Measurements Option */}
            <div className="pt-4 border-t border-[#E7E2D8] space-y-3">
              <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={saveProfileChecked}
                  onChange={(e) => setSaveProfileChecked(e.target.checked)}
                  className="w-4 h-4 accent-[#7C2D3B] rounded cursor-pointer"
                />
                <span className="text-sm font-medium text-[#1F1C19]">
                  Save My Measurements to profile for future orders
                </span>
              </label>

              {saveProfileChecked && (
                <input
                  type="text"
                  maxLength={80}
                  value={profileLabel}
                  onChange={(e) => setProfileLabel(e.target.value)}
                  placeholder="Profile name (e.g., Festive Anarkali Fit)"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              )}
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E7E2D8] text-sm font-medium text-[#1F1C19] inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
                className="min-h-[48px] px-6 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer"
              >
                Continue to Delivery &amp; Checkout
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <MeasurementGuideDiagram
              activeField={activeField}
              onSelectField={setActiveField}
              values={measurements}
              unit={unit}
            />
          </div>
        </div>
      )}

      {/* ── STEP 3: DELIVERY & CHECKOUT ───────────────────────────────────── */}
      {step === 3 && (
        <form onSubmit={(e) => void handleFinalSubmit(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-7 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F1C19]">
                Doorstep Delivery &amp; Payment Preference
              </h2>
              <p className="text-xs text-[#6B635B] mt-1">
                Confirm where we should deliver your finished garment and choose whether to pay upfront or await a custom tailor quote.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  required
                  maxLength={30}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                Delivery Address
              </label>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                Preferred Delivery Date
              </label>
              <input
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={preferredDeliveryDate}
                onChange={(e) => setPreferredDeliveryDate(e.target.value)}
                className="w-full sm:w-64 h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
              />
            </div>

            {/* Stripe Upfront vs Quote-First Selector */}
            <div className="pt-4 border-t border-[#E7E2D8] space-y-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#7C2D3B]" />
                <span className="text-sm font-semibold text-[#1F1C19]">Checkout Payment Timing</span>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: 'quote-first' as const,
                    title: 'Await Tailor Quote First',
                    priceLabel: '₹0 due now',
                    desc: 'Submit your design and measurements; pay a 40% deposit or full total via Stripe once our tailor sends your exact stitching quote.',
                  },
                  {
                    id: 'deposit' as const,
                    title: 'Pay 40% Upfront Deposit (Stripe)',
                    priceLabel: `${formatINR(upfrontDeposit)} today`,
                    desc: `Reserve immediate cutting priority based on standard ${garmentCategory} rate (${formatINR(estimatedPrice)}). Balance settled after final quote.`,
                  },
                  {
                    id: 'full' as const,
                    title: 'Pay Full Estimated Stitching Upfront (Stripe)',
                    priceLabel: `${formatINR(estimatedPrice)} today`,
                    desc: `Complete standard ${garmentCategory} stitching payment upfront with instant digital receipt.`,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCheckoutPaymentChoice(opt.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      checkoutPaymentChoice === opt.id
                        ? 'border-[#7C2D3B] bg-[#7C2D3B]/5'
                        : 'border-[#E7E2D8] bg-[#FAF9F6] hover:border-[#C9BFB1]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[#1F1C19]">{opt.title}</span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#7C2D3B] whitespace-nowrap">
                        {opt.priceLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B635B] mt-1 leading-relaxed">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E7E2D8] text-sm font-medium text-[#1F1C19] inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] px-6 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#63222E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Submitting Order...'
                  : checkoutPaymentChoice === 'quote-first'
                    ? 'Submit Custom Order'
                    : 'Submit & Proceed to Stripe Checkout'}
              </button>
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-5 bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-5">
            <h3 className="font-display text-xl font-semibold text-[#1F1C19]">Order Brief Summary</h3>

            <div className="grid grid-cols-3 gap-2">
              {combinedPreviews.map((p) => (
                <div key={p.key} className="aspect-[4/3] rounded-lg overflow-hidden border border-[#E7E2D8]">
                  <ResilientImage src={p.src} alt={p.label} />
                </div>
              ))}
            </div>

            <div className="space-y-2.5 text-sm border-t border-[#E7E2D8] pt-4">
              {activeTailor && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#6B635B]">Selected Tailor</span>
                  <span className="font-medium text-[#7C2D3B] text-right">
                    {activeTailor.boutiqueName}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#6B635B]">Garment</span>
                <span className="font-medium text-[#1F1C19]">{garmentCategory}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B635B]">Neck &amp; Sleeves</span>
                <span className="text-[#1F1C19] text-right">{neckStyle} · {sleeveStyle}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B635B]">Fabric &amp; Lining</span>
                <span className="text-[#1F1C19] text-right">{fabricType} · {liningPreference}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B635B]">Fit</span>
                <span className="text-[#1F1C19]">{fitPreference}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B635B]">Key Specs ({unit})</span>
                <span className="font-mono text-xs tabular-nums text-[#1F1C19]">
                  B {measurements.bust} · W {measurements.waist} · H {measurements.hip} · L {measurements.garmentLength}
                </span>
              </div>
              <div className="flex justify-between gap-4 pt-3 border-t border-[#E7E2D8]">
                <span className="text-[#6B635B]">Estimated Stitching</span>
                <span className="font-mono font-semibold tabular-nums text-[#7C2D3B]">
                  {formatINR(estimatedPrice)}
                </span>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
