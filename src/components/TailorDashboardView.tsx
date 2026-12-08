import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ClipboardList,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  Store,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  formatINR,
  ORDER_STEPS,
  type OrderStatus,
  type TailorBoutique,
  type TailoringOrder,
  type TailorFilter,
} from '../types/atelier';
import { ResilientImage } from './ResilientImage';
import {
  TailorStorefrontEditor,
  type TailorStorefrontPayload,
} from './TailorStorefrontEditor';

interface TailorDashboardViewProps {
  orders: TailoringOrder[];
  myStorefront: TailorBoutique | null;
  defaultOwnerName: string;
  isSignedIn: boolean;
  initialSection?: 'orders' | 'storefront';
  onSignIn: () => Promise<void>;
  onSaveStorefront: (payload: TailorStorefrontPayload) => Promise<void>;
  onQuoteOrder: (
    order: TailoringOrder,
    quote: { quotedPrice: number; estimatedCompletionDate: string; tailorNotes: string }
  ) => Promise<void>;
  onDeclineOrder: (order: TailoringOrder, reason: string) => Promise<void>;
  onAdvanceStatus: (order: TailoringOrder, nextStatus: OrderStatus) => Promise<void>;
  onOpenChat: (order: TailoringOrder) => void;
  onZoomImage: (src: string, caption: string) => void;
}

const MEASUREMENT_ROWS: Array<{ key: keyof TailoringOrder['measurements']; label: string }> = [
  { key: 'bust', label: 'Bust' },
  { key: 'waist', label: 'Waist' },
  { key: 'hip', label: 'Hip' },
  { key: 'shoulderWidth', label: 'Shoulder Width' },
  { key: 'sleeveLength', label: 'Sleeve Length' },
  { key: 'armhole', label: 'Armhole' },
  { key: 'neckDepthFront', label: 'Front Neck Depth' },
  { key: 'neckDepthBack', label: 'Back Neck Depth' },
  { key: 'garmentLength', label: 'Full Garment Length' },
];

function isDueSoon(order: TailoringOrder): boolean {
  if (order.status === 'Delivered' || order.status === 'Declined') return false;
  const target = order.estimatedCompletionDate || order.preferredDeliveryDate;
  if (!target) return false;
  const diffDays = Math.ceil((new Date(target).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diffDays <= 4;
}

function getNextStatus(status: OrderStatus): OrderStatus | null {
  const idx = ORDER_STEPS.indexOf(status);
  if (idx === -1 || idx >= ORDER_STEPS.length - 1) return null;
  return ORDER_STEPS[idx + 1];
}

export function TailorDashboardView({
  orders,
  myStorefront,
  defaultOwnerName,
  isSignedIn,
  initialSection = 'orders',
  onSignIn,
  onSaveStorefront,
  onQuoteOrder,
  onDeclineOrder,
  onAdvanceStatus,
  onOpenChat,
  onZoomImage,
}: TailorDashboardViewProps) {
  const [studioSection, setStudioSection] = useState<'orders' | 'storefront'>(initialSection);
  const [filter, setFilter] = useState<TailorFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(orders[0]?.id || '');
  const [printableOrder, setPrintableOrder] = useState<TailoringOrder | null>(null);

  useEffect(() => {
    setStudioSection(initialSection);
  }, [initialSection]);

  // Quote editor state keyed by selected order
  const [quotePrice, setQuotePrice] = useState<string>('');
  const [quoteDate, setQuoteDate] = useState<string>('');
  const [quoteNotes, setQuoteNotes] = useState<string>('');
  const [busyAction, setBusyAction] = useState<boolean>(false);

  const counts = useMemo(() => {
    return {
      incoming: orders.filter((o) => o.status === 'Order Submitted' || o.status === 'Accepted & Quoted').length,
      dueSoon: orders.filter(isDueSoon).length,
      inStitching: orders.filter((o) => o.status === 'Cutting & Stitching' || o.status === 'Quality Check').length,
      readyForDelivery: orders.filter((o) => o.status === 'Quality Check' || o.status === 'Out for Delivery').length,
      delivered: orders.filter((o) => o.status === 'Delivered').length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    switch (filter) {
      case 'incoming':
        return orders.filter((o) => o.status === 'Order Submitted' || o.status === 'Accepted & Quoted');
      case 'due-soon':
        return orders.filter(isDueSoon);
      case 'in-stitching':
        return orders.filter((o) => o.status === 'Cutting & Stitching' || o.status === 'Quality Check');
      case 'ready-for-delivery':
        return orders.filter((o) => o.status === 'Quality Check' || o.status === 'Out for Delivery');
      case 'delivered':
        return orders.filter((o) => o.status === 'Delivered');
      default:
        return orders;
    }
  }, [orders, filter]);

  const selectedOrder =
    filteredOrders.find((o) => o.id === selectedId) || filteredOrders[0] || null;

  function selectOrder(order: TailoringOrder) {
    setSelectedId(order.id);
    setQuotePrice(order.quotedPrice ? String(order.quotedPrice) : '');
    setQuoteDate(order.estimatedCompletionDate || order.preferredDeliveryDate);
    setQuoteNotes(order.tailorNotes || '');
  }

  async function handleSaveQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    const price = Number(quotePrice || selectedOrder.quotedPrice || 850);
    if (!Number.isFinite(price) || price < 100) return;
    setBusyAction(true);
    try {
      await onQuoteOrder(selectedOrder, {
        quotedPrice: price,
        estimatedCompletionDate: quoteDate || selectedOrder.preferredDeliveryDate,
        tailorNotes:
          quoteNotes.trim() || 'Stitching quote confirmed including lining and custom finishing.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleQuickStatus(nextStatus: OrderStatus) {
    if (!selectedOrder) return;
    setBusyAction(true);
    try {
      await onAdvanceStatus(selectedOrder, nextStatus);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDecline() {
    if (!selectedOrder) return;
    setBusyAction(true);
    try {
      await onDeclineOrder(
        selectedOrder,
        quoteNotes.trim() || 'Requested delivery date is currently fully booked.'
      );
    } finally {
      setBusyAction(false);
    }
  }

  const nextStep = selectedOrder ? getNextStatus(selectedOrder.status) : null;
  const selectedPhotos = selectedOrder
    ? [...selectedOrder.photoUrls, ...(selectedOrder.uploadedPhotos || []).map((a) => a.dataUrl)]
    : [];

  return (
    <div className="space-y-6">
      {/* Studio Heading + 2-Tab Workspace Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#7C2D3B] mb-1">
            Tailor &amp; Boutique Workshop
            {myStorefront ? ` · ${myStorefront.boutiqueName}` : ''}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F1C19]">
            {studioSection === 'storefront'
              ? 'My Boutique Account & Sample Products'
              : 'Master Tailor Queue & Delivery Desk'}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFE8] rounded-xl self-start md:self-auto">
          <button
            type="button"
            onClick={() => setStudioSection('orders')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              studioSection === 'orders'
                ? 'bg-white text-[#1F1C19] shadow-xs'
                : 'text-[#6B635B] hover:text-[#1F1C19]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Orders Queue ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setStudioSection('storefront')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              studioSection === 'storefront'
                ? 'bg-white text-[#7C2D3B] shadow-xs'
                : 'text-[#6B635B] hover:text-[#1F1C19]'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            {myStorefront ? 'My Boutique Profile' : 'Register Boutique'}
          </button>
        </div>
      </div>

      {studioSection === 'storefront' ? (
        <TailorStorefrontEditor
          existingStorefront={myStorefront}
          defaultOwnerName={defaultOwnerName}
          isSignedIn={isSignedIn}
          onSignIn={onSignIn}
          onSaveStorefront={onSaveStorefront}
        />
      ) : (
        <>
      {/* 4-Column KPI Strip (Clean Hairline Surfaces, Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Incoming & Quoted', value: counts.incoming, filterKey: 'incoming' as TailorFilter },
          { label: 'Due Soon (<= 4 days)', value: counts.dueSoon, filterKey: 'due-soon' as TailorFilter },
          { label: 'In Stitching', value: counts.inStitching, filterKey: 'in-stitching' as TailorFilter },
          { label: 'Ready for Delivery', value: counts.readyForDelivery, filterKey: 'ready-for-delivery' as TailorFilter },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => setFilter(kpi.filterKey)}
            className={`text-left p-5 rounded-2xl border bg-white transition-colors cursor-pointer ${
              filter === kpi.filterKey
                ? 'border-[#7C2D3B]'
                : 'border-[#E7E2D8] hover:border-[#C9BFB1]'
            }`}
          >
            <p className="text-xs text-[#6B635B]">{kpi.label}</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#1F1C19] mt-2">
              {kpi.value}
            </p>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 p-1 bg-[#F3EFE8] rounded-xl overflow-x-auto">
        {[
          { id: 'all' as TailorFilter, label: `All (${orders.length})` },
          { id: 'incoming' as TailorFilter, label: `Incoming (${counts.incoming})` },
          { id: 'due-soon' as TailorFilter, label: `Due Soon (${counts.dueSoon})` },
          { id: 'in-stitching' as TailorFilter, label: `In Stitching (${counts.inStitching})` },
          { id: 'ready-for-delivery' as TailorFilter, label: `Ready for Delivery (${counts.readyForDelivery})` },
          { id: 'delivered' as TailorFilter, label: `Delivered (${counts.delivered})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] px-3.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-white text-[#1F1C19] shadow-xs'
                : 'text-[#6B635B] hover:text-[#1F1C19]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Split Queue & Order Detail Workbench */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-10 text-center">
          <p className="font-display text-xl text-[#1F1C19]">No orders in this filter</p>
          <p className="text-xs text-[#6B635B] mt-1">
            Switch to All Orders to inspect every active customer commission.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredOrders.map((order) => {
              const active = selectedOrder?.id === order.id;
              const thumb = order.photoUrls[0] || order.uploadedPhotos?.[0]?.dataUrl;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => selectOrder(order)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                    active
                      ? 'bg-white border-[#7C2D3B]'
                      : 'bg-white border-[#E7E2D8] hover:border-[#C9BFB1]'
                  }`}
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E7E2D8] shrink-0 bg-[#F3EFE8]">
                    <ResilientImage src={thumb} alt={order.garmentCategory} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#6B635B]">
                      <span className="font-mono font-medium text-[#1F1C19]">{order.orderNumber}</span>
                      <span className="font-mono tabular-nums">
                        {order.quotedPrice ? formatINR(order.quotedPrice) : 'Needs Quote'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1F1C19] mt-0.5 truncate">
                      {order.customerName} · {order.garmentCategory}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B635B] mt-1">
                      <span className="font-medium text-[#7C2D3B]">{order.status}</span>
                      <span aria-hidden="true">·</span>
                      <span>{order.paymentStatus}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Due {order.estimatedCompletionDate || order.preferredDeliveryDate}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detailed Inspection & Action Desk */}
          {selectedOrder && (
            <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-6">
              {/* Top Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E7E2D8]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B635B]">
                    <span className="font-mono font-medium text-[#1F1C19]">{selectedOrder.orderNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedOrder.garmentCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedOrder.fitPreference}</span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1C19] mt-1">
                    {selectedOrder.customerName}
                  </h2>
                  <p className="text-xs text-[#7C2D3B] font-medium mt-1">
                    Current Stage: {selectedOrder.status} · Payment: {selectedOrder.paymentStatus}
                    {selectedOrder.amountPaid > 0 ? ` (${formatINR(selectedOrder.amountPaid)} received)` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenChat(selectedOrder)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#1F1C19] inline-flex items-center gap-1.5 hover:border-[#7C2D3B] hover:text-[#7C2D3B] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Order Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintableOrder(selectedOrder)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#1F1C19] inline-flex items-center gap-1.5 hover:bg-[#F3EFE8] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    Print Card
                  </button>
                </div>
              </div>

              {/* Zoomable Sample Design Photos */}
              <div>
                <p className="text-xs font-medium text-[#6B635B] mb-2.5">
                  Customer Sample Photos (Click to Zoom)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {selectedPhotos.map((src, idx) => (
                    <button
                      key={`${selectedOrder.id}-img-${idx}`}
                      type="button"
                      onClick={() =>
                        onZoomImage(src, `${selectedOrder.orderNumber} — Reference ${idx + 1}`)
                      }
                      className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-[#E7E2D8] bg-[#F3EFE8] cursor-pointer"
                    >
                      <ResilientImage src={src} alt={`Reference ${idx + 1}`} />
                      <span className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-[#1F1C19]/75 text-white flex items-center justify-center opacity-85 group-hover:opacity-100">
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Design Notes & Garment Specs */}
              <div className="bg-[#FAF9F6] border border-[#E7E2D8] rounded-xl p-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[#6B635B] block">Neck Style</span>
                    <span className="font-medium text-[#1F1C19]">{selectedOrder.neckStyle}</span>
                  </div>
                  <div>
                    <span className="text-[#6B635B] block">Sleeves</span>
                    <span className="font-medium text-[#1F1C19]">{selectedOrder.sleeveStyle}</span>
                  </div>
                  <div>
                    <span className="text-[#6B635B] block">Lining</span>
                    <span className="font-medium text-[#1F1C19]">{selectedOrder.liningPreference}</span>
                  </div>
                  <div>
                    <span className="text-[#6B635B] block">Fabric</span>
                    <span className="font-medium text-[#1F1C19]">{selectedOrder.fabricType}</span>
                  </div>
                </div>
                <div className="pt-3 border-t border-[#E7E2D8]">
                  <span className="text-xs font-medium text-[#1F1C19] block mb-1">
                    Customer Stitching Instructions
                  </span>
                  <p className="text-xs text-[#6B635B] leading-relaxed">
                    {selectedOrder.customInstructions}
                  </p>
                </div>
              </div>

              {/* Inline Measurement Card Preview */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#1F1C19]">
                    Body Measurements ({selectedOrder.measurementUnit === 'in' ? 'Inches' : 'Centimeters'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrintableOrder(selectedOrder)}
                    className="text-xs text-[#7C2D3B] hover:underline cursor-pointer"
                  >
                    Open Printable Sheet
                  </button>
                </div>
                <dl className="grid grid-cols-3 gap-2.5">
                  {MEASUREMENT_ROWS.map((row) => (
                    <div
                      key={row.key}
                      className="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E7E2D8]"
                    >
                      <dt className="text-[11px] text-[#6B635B]">{row.label}</dt>
                      <dd className="font-mono text-sm font-semibold tabular-nums text-[#1F1C19] mt-0.5">
                        {selectedOrder.measurements[row.key]} {selectedOrder.measurementUnit}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Quote & Pricing Form (For Incoming / Editable Quotes) */}
              <form
                onSubmit={(e) => void handleSaveQuote(e)}
                className="pt-4 border-t border-[#E7E2D8] space-y-4"
              >
                <h3 className="font-display text-xl font-semibold text-[#1F1C19]">
                  Price Quotation &amp; Workshop Control
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                      Stitching Price (INR ₹)
                    </label>
                    <input
                      type="number"
                      min="100"
                      max="500000"
                      step="10"
                      required
                      value={quotePrice !== '' ? quotePrice : selectedOrder.quotedPrice ?? ''}
                      onChange={(e) => setQuotePrice(e.target.value)}
                      placeholder="e.g., 850"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                      Estimated Completion Date
                    </label>
                    <input
                      type="date"
                      required
                      value={
                        quoteDate ||
                        selectedOrder.estimatedCompletionDate ||
                        selectedOrder.preferredDeliveryDate
                      }
                      onChange={(e) => setQuoteDate(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
                    Tailor Note to Customer
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={quoteNotes !== '' ? quoteNotes : selectedOrder.tailorNotes || ''}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    placeholder="e.g., Includes cotton mulmul lining and hand-finished hem."
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
                  />
                </div>

                {/* One-Click Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {selectedOrder.status === 'Order Submitted' ? (
                    <>
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        Accept &amp; Send Quote
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleDecline()}
                        className="min-h-[44px] px-4 rounded-xl border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Decline Order
                      </button>
                    </>
                  ) : (
                    <>
                      {nextStep && selectedOrder.status !== 'Declined' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleQuickStatus(nextStep)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-4 h-4" />
                          Move to {nextStep}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] text-[#1F1C19] text-xs font-medium hover:bg-[#F3EFE8] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Update Quote / Note
                      </button>
                    </>
                  )}
                </div>
              </form>

              {/* Delivery Coordination Footer */}
              <div className="pt-4 border-t border-[#E7E2D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 text-[#1F1C19] font-medium">
                    <MapPin className="w-3.5 h-3.5 text-[#7C2D3B] shrink-0" />
                    <span>{selectedOrder.deliveryAddress}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#6B635B]">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <a href={`tel:${selectedOrder.customerPhone}`} className="hover:text-[#7C2D3B]">
                      {selectedOrder.customerPhone}
                    </a>
                    <span aria-hidden="true">·</span>
                    <span>Preferred: {selectedOrder.preferredDeliveryDate}</span>
                  </div>
                </div>

                {selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Declined' && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleQuickStatus('Delivered')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-medium hover:bg-[#7C2D3B]/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Mark as Delivered
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Printable Measurement Card Modal */}
      {printableOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Printable Measurement Card"
        >
          <div className="bg-white border border-[#E7E2D8] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-[#E7E2D8]">
              <h3 className="font-display text-xl font-semibold text-[#1F1C19]">
                Workshop Cutting &amp; Measurement Card
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#63222E] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setPrintableOrder(null)}
                  aria-label="Close printable card"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6B635B] hover:bg-[#F3EFE8] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div id="printable-measurement-card" className="p-6 space-y-6">
              <div className="flex items-start justify-between border-b border-[#1F1C19]/15 pb-4">
                <div>
                  <p className="font-display text-2xl font-bold text-[#1F1C19]">Ragini Boutique</p>
                  <p className="text-xs text-[#6B635B]">Master Cutting Slip · Custom Women&apos;s Tailoring</p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <p className="font-semibold text-sm text-[#1F1C19]">{printableOrder.orderNumber}</p>
                  <p className="text-[#6B635B]">
                    Due: {printableOrder.estimatedCompletionDate || printableOrder.preferredDeliveryDate}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[#6B635B]">Client</p>
                  <p className="font-semibold text-[#1F1C19] text-sm">{printableOrder.customerName}</p>
                  <p className="text-[#6B635B]">{printableOrder.customerPhone}</p>
                  <p className="text-[#6B635B] mt-0.5">{printableOrder.deliveryAddress}</p>
                </div>
                <div>
                  <p className="text-[#6B635B]">Garment Specification</p>
                  <p className="font-semibold text-[#1F1C19] text-sm">
                    {printableOrder.garmentCategory} ({printableOrder.fitPreference})
                  </p>
                  <p className="text-[#6B635B]">
                    Neck: {printableOrder.neckStyle} · Sleeves: {printableOrder.sleeveStyle}
                  </p>
                  <p className="text-[#6B635B]">
                    Fabric: {printableOrder.fabricType} · Lining: {printableOrder.liningPreference}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#1F1C19] mb-2">
                  Measurements ({printableOrder.measurementUnit === 'in' ? 'Inches' : 'Centimeters'})
                </p>
                <table className="w-full border-collapse text-sm">
                  <tbody>
                    {MEASUREMENT_ROWS.map((row) => (
                      <tr key={row.key} className="border-b border-[#E7E2D8]">
                        <td className="py-2 text-[#6B635B]">{row.label}</td>
                        <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#1F1C19]">
                          {printableOrder.measurements[row.key]} {printableOrder.measurementUnit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E2D8]">
                <p className="text-xs font-semibold text-[#1F1C19] mb-1">Stitching &amp; Finishing Notes</p>
                <p className="text-xs text-[#6B635B] leading-relaxed">{printableOrder.customInstructions}</p>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
