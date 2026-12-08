import { useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Plus, Store, Trash2 } from 'lucide-react';
import { ATELIER_ASSETS } from '../data/sampleData';
import { compressImageToDataUrl } from '../lib/media';
import {
  formatINR,
  GARMENT_CATEGORIES,
  type GarmentCategory,
  type TailorBoutique,
  type TailorSampleProduct,
} from '../types/atelier';
import { ResilientImage } from './ResilientImage';

export interface TailorStorefrontPayload {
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
  isPublished: boolean;
}

interface TailorStorefrontEditorProps {
  existingStorefront?: TailorBoutique | null;
  defaultOwnerName: string;
  isSignedIn: boolean;
  onSignIn: () => Promise<void>;
  onSaveStorefront: (payload: TailorStorefrontPayload) => Promise<void>;
}

const PRESET_SAMPLE_IMAGES: Array<{ label: string; url: string; category: GarmentCategory }> = [
  { label: 'Chanderi Kurti', url: ATELIER_ASSETS.kurti, category: 'Kurti/Suit' },
  { label: 'Velvet Blouse', url: ATELIER_ASSETS.blouse, category: 'Blouse' },
  { label: 'Raw Silk Lehenga', url: ATELIER_ASSETS.lehenga, category: 'Lehenga' },
  { label: 'Handloom Dress', url: ATELIER_ASSETS.dress, category: 'Dress' },
];

export function TailorStorefrontEditor({
  existingStorefront,
  defaultOwnerName,
  isSignedIn,
  onSignIn,
  onSaveStorefront,
}: TailorStorefrontEditorProps) {
  const [boutiqueName, setBoutiqueName] = useState(
    existingStorefront?.boutiqueName || `${defaultOwnerName.split(' ')[0] || 'Shree'} Ladies Boutique`
  );
  const [masterTailorName, setMasterTailorName] = useState(
    existingStorefront?.masterTailorName || defaultOwnerName
  );
  const [city, setCity] = useState(existingStorefront?.city || 'Pune');
  const [locality, setLocality] = useState(existingStorefront?.locality || 'Koregaon Park');
  const [experienceYears, setExperienceYears] = useState(existingStorefront?.experienceYears ?? 8);
  const [turnaroundDays, setTurnaroundDays] = useState(existingStorefront?.turnaroundDays ?? 5);
  const [startingPrice, setStartingPrice] = useState(existingStorefront?.startingPrice ?? 600);
  const [bio, setBio] = useState(
    existingStorefront?.bio ||
      'Custom ladies stitching for designer saree blouses, cotton & silk suits, bridal lehengas, and neat astar finishing with doorstep delivery.'
  );
  const [specialties, setSpecialties] = useState<GarmentCategory[]>(
    existingStorefront?.specialties || ['Blouse', 'Kurti/Suit', 'Lehenga']
  );
  const [sampleProducts, setSampleProducts] = useState<TailorSampleProduct[]>(
    existingStorefront?.sampleProducts || [
      {
        id: 'sp-init-1',
        title: 'Padded Princess-Cut Saree Blouse',
        category: 'Blouse',
        price: 850,
        imageUrl: ATELIER_ASSETS.blouse,
        notes: 'Cotton astar lining · Matching silk dori & latkan',
      },
    ]
  );
  const [isPublished, setIsPublished] = useState(existingStorefront?.isPublished ?? true);

  // Add Sample Product mini-form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<GarmentCategory>('Kurti/Suit');
  const [newPrice, setNewPrice] = useState('700');
  const [newNotes, setNewNotes] = useState('');
  const [newImageUrl, setNewImageUrl] = useState<string>(ATELIER_ASSETS.kurti);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  function toggleSpecialty(cat: GarmentCategory) {
    setSpecialties((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((c) => c !== cat) : prev;
      }
      return [...prev, cat];
    });
  }

  async function handleSamplePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 560, 0.7);
      setNewImageUrl(compressed.dataUrl);
    } catch {
      setError('Could not process that image file.');
    }
  }

  function handleAddSampleProduct() {
    setError(null);
    if (sampleProducts.length >= 6) {
      setError('You can showcase up to 6 sample products on your boutique page.');
      return;
    }
    const price = Number(newPrice);
    if (newTitle.trim().length < 2) {
      setError('Enter a name for your sample garment (e.g., Bridal Silk Blouse).');
      return;
    }
    if (!Number.isFinite(price) || price < 100 || price > 500000) {
      setError('Enter a valid stitching price in ₹ (minimum ₹100).');
      return;
    }
    const created: TailorSampleProduct = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: newTitle.trim().slice(0, 80),
      category: newCategory,
      price: Math.round(price),
      imageUrl: newImageUrl,
      ...(newNotes.trim() ? { notes: newNotes.trim().slice(0, 160) } : {}),
    };
    setSampleProducts((prev) => [...prev, created]);
    setNewTitle('');
    setNewNotes('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedBanner(false);
    if (boutiqueName.trim().length < 2 || masterTailorName.trim().length < 2) {
      setError('Please enter your boutique name and master tailor name.');
      return;
    }
    if (city.trim().length < 2 || locality.trim().length < 2) {
      setError('Please enter your city and locality so nearby buyers can find you.');
      return;
    }
    setSaving(true);
    try {
      await onSaveStorefront({
        boutiqueName: boutiqueName.trim().slice(0, 100),
        masterTailorName: masterTailorName.trim().slice(0, 80),
        city: city.trim().slice(0, 60),
        locality: locality.trim().slice(0, 100),
        experienceYears: Math.max(0, Math.min(70, Number(experienceYears) || 1)),
        turnaroundDays: Math.max(1, Math.min(60, Number(turnaroundDays) || 5)),
        startingPrice: Math.max(100, Math.min(100000, Math.round(Number(startingPrice) || 600))),
        bio: bio.trim().slice(0, 600),
        specialties,
        sampleProducts: sampleProducts.slice(0, 6),
        isPublished,
      });
      setSavedBanner(true);
    } catch {
      setError('Unable to publish boutique profile right now.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E7E2D8]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C2D3B] mb-1">
              <Store className="w-3.5 h-3.5" />
              <span>Tailor Account &amp; Public Storefront</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1C19]">
              {existingStorefront ? 'Manage Your Boutique Profile' : 'Create Your Tailor Account'}
            </h2>
            <p className="text-xs text-[#6B635B] mt-1">
              Publish your boutique to the public Tailors Directory with your best sample stitched garments so buyers across India can discover and book you.
            </p>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="min-h-[40px] px-4 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-medium hover:bg-[#7C2D3B]/5 cursor-pointer whitespace-nowrap"
            >
              Sign in with Google to save permanently
            </button>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}
        {savedBanner && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            Your boutique profile is live in the Tailors Directory! Customers can now inspect your sample work and choose you for custom orders.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Boutique / Shop Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={boutiqueName}
              onChange={(e) => setBoutiqueName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Master Tailor Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={masterTailorName}
              onChange={(e) => setMasterTailorName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">City</label>
            <input
              type="text"
              required
              maxLength={60}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Bengaluru, Mumbai, Jaipur, Pune"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Locality / Area</label>
            <input
              type="text"
              required
              maxLength={100}
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g., Indiranagar, Lajpat Nagar, Bandra West"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Starting Stitching Rate (₹)</label>
            <input
              type="number"
              min="100"
              max="100000"
              step="10"
              required
              value={startingPrice}
              onChange={(e) => setStartingPrice(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Years of Experience</label>
            <input
              type="number"
              min="0"
              max="70"
              required
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Typical Delivery (Days)</label>
            <input
              type="number"
              min="1"
              max="60"
              required
              value={turnaroundDays}
              onChange={(e) => setTurnaroundDays(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#1F1C19] mb-2">Garment Specialties</label>
          <div className="flex flex-wrap gap-2">
            {GARMENT_CATEGORIES.map((cat) => {
              const selected = specialties.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleSpecialty(cat)}
                  className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#7C2D3B] bg-[#7C2D3B] text-white'
                      : 'border-[#E7E2D8] bg-[#FAF9F6] text-[#1F1C19] hover:border-[#C9BFB1]'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
            About Your Boutique &amp; Craftsmanship
          </label>
          <textarea
            rows={3}
            maxLength={600}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm leading-relaxed focus:outline-none focus:border-[#7C2D3B]"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#1F1C19] cursor-pointer">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="w-4 h-4 accent-[#7C2D3B]"
          />
          List my boutique publicly in the Tailors Directory for new customer orders
        </label>
      </div>

      {/* Sample Products Showcase Manager */}
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="font-display text-2xl font-semibold text-[#1F1C19]">
            Sample Stitched Products ({sampleProducts.length} / 6)
          </h3>
          <p className="text-xs text-[#6B635B] mt-0.5">
            Upload photos of blouses, kurtis, lehengas, or dresses you have stitched with starting INR prices to attract buyers.
          </p>
        </div>

        {/* Existing Sample Products */}
        {sampleProducts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sampleProducts.map((sp) => (
              <div
                key={sp.id}
                className="rounded-xl border border-[#E7E2D8] overflow-hidden bg-[#FAF9F6] flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-[#F3EFE8]">
                  <ResilientImage src={sp.imageUrl} alt={sp.title} />
                  <button
                    type="button"
                    aria-label={`Remove ${sp.title}`}
                    onClick={() => setSampleProducts((prev) => prev.filter((item) => item.id !== sp.id))}
                    className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-[#1F1C19]/80 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-[#6B635B]">{sp.category}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#7C2D3B]">
                      {formatINR(sp.price)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#1F1C19] truncate">{sp.title}</p>
                  {sp.notes && <p className="text-xs text-[#6B635B] line-clamp-2">{sp.notes}</p>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add New Sample Garment Box */}
        {sampleProducts.length < 6 && (
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E2D8] space-y-4">
            <p className="text-xs font-semibold text-[#1F1C19]">Add a Sample Product to Your Portfolio</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#6B635B] mb-1">Garment Title</label>
                <input
                  type="text"
                  maxLength={80}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Silk Anarkali Suit"
                  className="w-full h-10 px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B635B] mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as GarmentCategory)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs"
                >
                  {GARMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#6B635B] mb-1">Stitching Price (₹)</label>
                <input
                  type="number"
                  min="100"
                  max="500000"
                  step="10"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E7E2D8] bg-white font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#6B635B] mb-1">Short Finishing Details (Optional)</label>
              <input
                type="text"
                maxLength={160}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g., Cotton mulmul astar, potli buttons, 4-day stitching"
                className="w-full h-10 px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E7E2D8] bg-[#F3EFE8] shrink-0">
                <ResilientImage src={newImageUrl} alt="Selected sample preview" />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleSamplePhotoUpload(e)}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleSamplePhotoUpload(e)}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs font-medium text-[#1F1C19] inline-flex items-center gap-1.5 hover:border-[#7C2D3B] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#7C2D3B]" />
                Upload Photo
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[40px] px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs font-medium text-[#1F1C19] inline-flex items-center gap-1.5 hover:border-[#7C2D3B] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#7C2D3B]" />
                Camera
              </button>

              <div className="flex items-center gap-1.5">
                {PRESET_SAMPLE_IMAGES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setNewImageUrl(preset.url);
                      setNewCategory(preset.category);
                    }}
                    className={`w-10 h-10 rounded-lg overflow-hidden border-2 cursor-pointer ${
                      newImageUrl === preset.url ? 'border-[#7C2D3B]' : 'border-transparent'
                    }`}
                    title={preset.label}
                  >
                    <ResilientImage src={preset.url} alt={preset.label} />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddSampleProduct}
                className="ml-auto min-h-[40px] px-4 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#7C2D3B] hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Sample
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] px-6 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium hover:bg-[#63222E] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {saving
            ? 'Publishing Boutique...'
            : existingStorefront
              ? 'Save & Update Boutique Storefront'
              : 'Create Tailor Account & Publish'}
        </button>
      </div>
    </form>
  );
}
