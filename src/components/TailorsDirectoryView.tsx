import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Scissors,
  Search,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  formatINR,
  GARMENT_CATEGORIES,
  type GarmentCategory,
  type TailorBoutique,
  type TailorSampleProduct,
} from '../types/atelier';
import { ResilientImage } from './ResilientImage';

interface TailorsDirectoryViewProps {
  tailors: TailorBoutique[];
  currentUserId: string;
  onSelectTailorForOrder: (tailor: TailorBoutique, sample?: TailorSampleProduct) => void;
  onAddReview: (
    tailor: TailorBoutique,
    review: { rating: number; garmentType: GarmentCategory; comment: string }
  ) => Promise<void>;
  onOpenTailorOnboarding: () => void;
  onZoomImage: (src: string, caption: string) => void;
}

export function getTailorRatingStats(tailor: TailorBoutique): { avg: number; count: number } {
  const count = tailor.reviews.length;
  if (count === 0) return { avg: 0, count: 0 };
  const sum = tailor.reviews.reduce((acc, r) => acc + r.rating, 0);
  return { avg: Number((sum / count).toFixed(1)), count };
}

export function TailorsDirectoryView({
  tailors,
  currentUserId,
  onSelectTailorForOrder,
  onAddReview,
  onOpenTailorOnboarding,
  onZoomImage,
}: TailorsDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<GarmentCategory | 'All'>('All');
  const [sortBy, setSortBy] = useState<'rating' | 'price' | 'experience'>('rating');
  const [activeTailorId, setActiveTailorId] = useState<string | null>(null);

  // Review composer inside modal
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewGarment, setReviewGarment] = useState<GarmentCategory>('Blouse');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const visibleTailors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tailors.filter((t) => {
      if (!t.isPublished) return false;
      if (selectedCategory !== 'All' && !t.specialties.includes(selectedCategory)) {
        return false;
      }
      if (q) {
        const hay = `${t.boutiqueName} ${t.masterTailorName} ${t.city} ${t.locality} ${t.bio}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'price') return a.startingPrice - b.startingPrice;
      if (sortBy === 'experience') return b.experienceYears - a.experienceYears;
      const ra = getTailorRatingStats(a);
      const rb = getTailorRatingStats(b);
      if (rb.avg !== ra.avg) return rb.avg - ra.avg;
      return rb.count - ra.count;
    });
  }, [tailors, searchQuery, selectedCategory, sortBy]);

  const activeTailor = useMemo(
    () => tailors.find((t) => t.id === activeTailorId) || null,
    [tailors, activeTailorId]
  );

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTailor) return;
    setReviewError(null);
    if (reviewComment.trim().length < 5) {
      setReviewError('Please share a short note (at least 5 characters) about the stitching quality.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onAddReview(activeTailor, {
        rating: reviewRating,
        garmentType: reviewGarment,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setReviewRating(5);
    } catch {
      setReviewError('Could not post review right now. Please sign in or try again.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header & Tailor Onboarding Invitation */}
      <section className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#7C2D3B] mb-2">
            Verified Indian Ladies Tailors &amp; Boutiques
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1C19] leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Compare local master tailors, inspect finished work, and choose your boutique
          </h1>
          <p className="text-sm text-[#6B635B] mt-3 leading-relaxed">
            Browse real sample stitched garments, transparent INR stitching rates, and verified customer ratings before placing your custom order.
          </p>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenTailorOnboarding}
            className="min-h-[48px] px-5 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#7C2D3B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Store className="w-4 h-4" />
            Register Your Tailor Account
          </button>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 bg-[#F3EFE8] rounded-xl overflow-x-auto">
          {(['All', ...GARMENT_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-3.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-white text-[#1F1C19] shadow-xs'
                  : 'text-[#6B635B] hover:text-[#1F1C19]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative flex-1 md:w-56">
            <Search className="w-4 h-4 text-[#6B635B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="City, locality, or boutique..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E7E2D8] bg-white text-xs text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>

          <select
            aria-label="Sort tailors"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'rating' | 'price' | 'experience')}
            className="h-10 px-3 rounded-xl border border-[#E7E2D8] bg-white text-xs font-medium text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
          >
            <option value="rating">Top Rated</option>
            <option value="price">Lowest Rate</option>
            <option value="experience">Most Experienced</option>
          </select>
        </div>
      </div>

      {/* Tailors Directory Grid */}
      {visibleTailors.length === 0 ? (
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-10 text-center">
          <Scissors className="w-7 h-7 text-[#A6834B] mx-auto mb-2" />
          <p className="font-display text-xl text-[#1F1C19]">No boutiques match this filter</p>
          <p className="text-xs text-[#6B635B] mt-1">Try clearing your city search or selecting All categories.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleTailors.map((tailor) => {
            const stats = getTailorRatingStats(tailor);
            const latestReview = tailor.reviews[0];
            return (
              <article
                key={tailor.id}
                className="bg-white border border-[#E7E2D8] rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Boutique Title & Rating */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B635B]">
                        <MapPin className="w-3.5 h-3.5 text-[#7C2D3B] shrink-0" />
                        <span>
                          {tailor.locality}, {tailor.city}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tailor.experienceYears} yrs exp</span>
                      </div>
                      <h2 className="font-display text-2xl font-semibold text-[#1F1C19] mt-1 truncate">
                        {tailor.boutiqueName}
                      </h2>
                      <p className="text-xs text-[#6B635B] mt-0.5">
                        Master Tailor: <span className="font-medium text-[#1F1C19]">{tailor.masterTailorName}</span>
                        <span aria-hidden="true"> · </span>
                        {tailor.specialties.join(' / ')}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="inline-flex items-center gap-1 text-sm font-semibold text-[#1F1C19] font-mono tabular-nums">
                        <Star className="w-4 h-4 fill-[#A6834B] text-[#A6834B]" />
                        <span>{stats.count > 0 ? stats.avg.toFixed(1) : 'New'}</span>
                      </div>
                      <p className="text-[11px] text-[#6B635B] font-mono tabular-nums">
                        {stats.count > 0 ? `${stats.count} ${stats.count === 1 ? 'review' : 'reviews'}` : 'Just joined'}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#6B635B] leading-relaxed">{tailor.bio}</p>

                  {/* Pricing & Turnaround Strip */}
                  <div className="flex flex-wrap items-center gap-4 text-xs py-2.5 border-y border-[#E7E2D8]">
                    <div>
                      <span className="text-[#6B635B]">Starting stitching: </span>
                      <span className="font-mono font-semibold tabular-nums text-[#7C2D3B]">
                        {formatINR(tailor.startingPrice)}
                      </span>
                    </div>
                    <span className="text-[#E7E2D8]" aria-hidden="true">|</span>
                    <div className="inline-flex items-center gap-1 text-[#6B635B]">
                      <Clock className="w-3.5 h-3.5 text-[#A6834B]" />
                      <span>Typical delivery in {tailor.turnaroundDays} days</span>
                    </div>
                  </div>

                  {/* Sample Stitched Products Showcase */}
                  <div>
                    <p className="text-xs font-medium text-[#1F1C19] mb-2.5">
                      Sample Stitched Work ({tailor.sampleProducts.length})
                    </p>
                    {tailor.sampleProducts.length === 0 ? (
                      <p className="text-xs text-[#6B635B] italic">Portfolio photos coming soon.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {tailor.sampleProducts.slice(0, 2).map((sample) => (
                          <div
                            key={sample.id}
                            className="rounded-xl border border-[#E7E2D8] overflow-hidden bg-[#FAF9F6] flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onZoomImage(
                                  sample.imageUrl,
                                  `${sample.title} — ${tailor.boutiqueName} (${formatINR(sample.price)})`
                                )
                              }
                              className="aspect-[4/3] w-full overflow-hidden bg-[#F3EFE8] cursor-pointer"
                            >
                              <ResilientImage src={sample.imageUrl} alt={sample.title} />
                            </button>
                            <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-[11px] text-[#6B635B]">{sample.category}</span>
                                  <span className="font-mono text-xs font-semibold tabular-nums text-[#7C2D3B]">
                                    {formatINR(sample.price)}
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-[#1F1C19] mt-0.5 line-clamp-1">
                                  {sample.title}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onSelectTailorForOrder(tailor, sample)}
                                className="text-[11px] font-medium text-[#7C2D3B] hover:underline text-left cursor-pointer"
                              >
                                Order this style →
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Latest Verified Customer Review Excerpt */}
                  {latestReview && (
                    <div className="bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-medium text-[#1F1C19]">
                          {latestReview.customerName} · {latestReview.garmentType}
                        </span>
                        <span className="font-mono text-[11px] text-[#A6834B]">
                          {'★'.repeat(latestReview.rating)}
                        </span>
                      </div>
                      <p className="text-[#6B635B] leading-relaxed line-clamp-2">
                        &ldquo;{latestReview.comment}&rdquo;
                      </p>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E7E2D8]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTailorId(tailor.id);
                      setReviewGarment(tailor.specialties[0] || 'Blouse');
                      setReviewError(null);
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Portfolio &amp; Reviews ({stats.count})
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectTailorForOrder(tailor)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Choose Tailor &amp; Order
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detailed Tailor Portfolio & Customer Ratings Modal */}
      {activeTailor && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activeTailor.boutiqueName}
        >
          <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl border border-[#E7E2D8] max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white z-10 flex items-start justify-between gap-4 p-6 pb-4 border-b border-[#E7E2D8]">
              <div>
                <p className="text-xs text-[#6B635B]">
                  {activeTailor.locality}, {activeTailor.city} · Master Tailor {activeTailor.masterTailorName}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1C19] mt-0.5">
                  {activeTailor.boutiqueName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTailorId(null)}
                aria-label="Close boutique details"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B635B] hover:bg-[#F3EFE8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <p className="text-sm text-[#6B635B] leading-relaxed">{activeTailor.bio}</p>

              {/* All Sample Products */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-display text-xl font-semibold text-[#1F1C19]">
                    Sample Products &amp; Stitching Rates
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = activeTailor;
                      setActiveTailorId(null);
                      onSelectTailorForOrder(chosen);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] cursor-pointer"
                  >
                    Book Custom Order
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeTailor.sampleProducts.map((sp) => (
                    <div
                      key={sp.id}
                      className="rounded-xl border border-[#E7E2D8] overflow-hidden bg-[#FAF9F6]"
                    >
                      <button
                        type="button"
                        onClick={() => onZoomImage(sp.imageUrl, `${sp.title} — ${formatINR(sp.price)}`)}
                        className="aspect-[4/3] w-full block cursor-pointer"
                      >
                        <ResilientImage src={sp.imageUrl} alt={sp.title} />
                      </button>
                      <div className="p-4 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-[#6B635B]">{sp.category}</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#7C2D3B]">
                            {formatINR(sp.price)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#1F1C19]">{sp.title}</p>
                        {sp.notes && <p className="text-xs text-[#6B635B] leading-relaxed">{sp.notes}</p>}
                        <button
                          type="button"
                          onClick={() => {
                            const chosen = activeTailor;
                            setActiveTailorId(null);
                            onSelectTailorForOrder(chosen, sp);
                          }}
                          className="pt-1 text-xs font-medium text-[#7C2D3B] hover:underline cursor-pointer"
                        >
                          Stitch this sample with {activeTailor.masterTailorName} →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customer Ratings & Reviews */}
              <div className="pt-5 border-t border-[#E7E2D8] space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="font-display text-xl font-semibold text-[#1F1C19]">
                    Customer Work Ratings &amp; Reviews
                  </h4>
                  <span className="font-mono text-xs tabular-nums text-[#6B635B]">
                    {getTailorRatingStats(activeTailor).count > 0
                      ? `${getTailorRatingStats(activeTailor).avg.toFixed(1)} ★ (${getTailorRatingStats(activeTailor).count})`
                      : 'No ratings yet'}
                  </span>
                </div>

                {/* Write a Rating Form (blocked if tailor owns this storefront) */}
                {activeTailor.ownerId !== currentUserId && (
                  <form
                    onSubmit={(e) => void handleReviewSubmit(e)}
                    className="bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#1F1C19]">Rate this tailor&apos;s work</p>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            aria-label={`Rate ${star} stars`}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                star <= reviewRating
                                  ? 'fill-[#A6834B] text-[#A6834B]'
                                  : 'text-[#C9BFB1]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>

                      <select
                        value={reviewGarment}
                        onChange={(e) => setReviewGarment(e.target.value as GarmentCategory)}
                        className="h-9 px-3 rounded-lg border border-[#E7E2D8] bg-white text-xs text-[#1F1C19]"
                      >
                        {GARMENT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      required
                      maxLength={500}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="How was the fitting, finishing, lining quality, and delivery time?"
                      className="w-full p-3 rounded-xl border border-[#E7E2D8] bg-white text-xs text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
                    />

                    {reviewError && <p className="text-xs text-red-700">{reviewError}</p>}

                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="min-h-[40px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] disabled:opacity-60 cursor-pointer"
                    >
                      {submittingReview ? 'Posting Rating...' : 'Submit Customer Review'}
                    </button>
                  </form>
                )}

                <div className="space-y-3">
                  {activeTailor.reviews.length === 0 ? (
                    <p className="text-xs text-[#6B635B]">Be the first customer to review this boutique.</p>
                  ) : (
                    activeTailor.reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="p-4 rounded-xl border border-[#E7E2D8] bg-white space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#1F1C19]">
                            {rev.customerName} · {rev.garmentType}
                          </span>
                          <span className="font-mono text-[#A6834B]">
                            {'★'.repeat(rev.rating)}
                            {'☆'.repeat(5 - rev.rating)}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B635B] leading-relaxed">{rev.comment}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
